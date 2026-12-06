import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  limits,
  parsePresentation,
  renderPresentation,
} from '../rendering-engine/index.mjs';
import { stack, textBlock, wrapText } from '../rendering-engine/primitives.mjs';
import { transcript } from '../rendering-engine/transcript.mjs';

function presentation(root, data) {
  return {
    version: '1.0',
    title: 'Scale regression',
    slides: [{ id: 's1', root }],
    data,
  };
}

test('long table words with combining marks render within the CPU regression gate', (t) => {
  const cell = `A${'\u0301'.repeat(12_000)}${'W'.repeat(80)}`;
  const doc = presentation(
    {
      id: 'table',
      type: 'table',
      props: { columns: ['Value'], rows: [[cell]] },
    },
    {},
  );
  const start = performance.now();
  const { svg } = renderPresentation(doc, { width: 360 });
  const elapsed = performance.now() - start;

  const cellRows = Array.from(
    svg.matchAll(/>([A\u0301W]+)<\/text>/gu),
    ([, row]) => row,
  );
  assert.equal(cellRows.join(''), cell);
  t.diagnostic(
    `Rendered 12,000 combining marks in ${elapsed.toFixed(2)} ms (Node, this host)`,
  );
  assert(elapsed < 500, 'combining marks exhausted the render time budget');
});

test('wide glyphs in mono code wrap inside a mobile panel', () => {
  const code = '漢'.repeat(100);
  const doc = presentation(
    { id: 'code', type: 'code', props: { language: 'Text', code } },
    {},
  );
  const { svg } = renderPresentation(doc, { width: 360 });
  const rows = Array.from(
    svg.matchAll(
      /font-family="monospace" xml:space="preserve">(漢+)<\/text>/gu,
    ),
    ([, row]) => row,
  );
  assert.equal(rows.join(''), code);
  // An ideographic glyph may occupy its complete 12px em inside the 296px content area.
  assert(
    rows.every((row) => row.length * 12 <= 296),
    'wide glyphs exceed the code panel',
  );
});

test('wrapping preserves flag and joined emoji graphemes in prose and code', () => {
  for (const unit of ['🇵🇰', '👩🏽‍💻', 'e\u0301']) {
    for (const mono of [false, true]) {
      const source = unit.repeat(10);
      const rows = wrapText(source, 47, 15, mono);
      assert.ok(rows.length > 1);
      assert.equal(rows.join(''), source);
      assert.ok(rows.every(row => row === unit.repeat(row.length / unit.length)));
    }
  }
});

test('the object API caps property key length without rejecting long keys that fit in JSON', () => {
  const root = { id: 'text', type: 'text', props: { text: 'Content' } };
  const within = 'a'.repeat(80_000);
  const tooLong = 'a'.repeat(limits.bytes + 1);
  assert.equal(
    parsePresentation(JSON.stringify(presentation(root, { [within]: true })))
      .title,
    'Scale regression',
  );
  assert.throws(
    () => renderPresentation(presentation(root, { [tooLong]: true })),
    { name: 'InputError', path: '$/data', message: /key text budget exceeded/ },
  );
});

test('an excessively large object array hits the resource limit before array shape errors', () => {
  const root = { id: 'text', type: 'text', props: { text: 'Content' } };
  const doc = presentation(root, { values: new Array(limits.entries + 1) });
  assert.throws(() => renderPresentation(doc), {
    name: 'InputError',
    path: '$/data/values',
    message: /resource limit exceeded/,
  });
});

test('aggregate binding expansion is bounded before validating referenced chart data', () => {
  const points = Array.from({ length: 100 }, (_, i) => ({
    label: `${i}`.padEnd(120, 'x'),
    values: { unexpected: i },
  }));
  const charts = Array.from({ length: 8 }, (_, i) => ({
    id: `chart${i}`,
    type: 'chart',
    props: {
      kind: 'bar',
      series: [{ key: 'series', label: 'Series' }],
      data: [{ label: 'Default', values: { series: 0 } }],
    },
    bind: { data: '/points' },
  }));
  const doc = presentation(
    { id: 'stack', type: 'stack', props: {}, children: charts },
    { points },
  );
  assert.throws(() => renderPresentation(doc), {
    name: 'InputError',
    message: /text budget exceeded/,
  });
});

test('rows with only empty containers do not add gaps to the canvas', () => {
  const emptyStack = (id) => ({ id, type: 'stack', props: {}, children: [] });
  const blank = renderPresentation(presentation(emptyStack('blank'), {}), {
    width: 360,
  });
  const grid = {
    id: 'grid',
    type: 'grid',
    props: { columns: 3 },
    children: ['a', 'b', 'c', 'd'].map(emptyStack),
  };
  const result = renderPresentation(presentation(grid, {}), { width: 360 });
  assert.equal(result.height, blank.height);
});

test('a text block rejects excessive lines before building the SVG', () => {
  const ctx = { nodeId: 'table', c: { text: '#171717' } };
  assert.throws(() => textBlock('\n'.repeat(12_000), 296, ctx, { size: 14 }), {
    name: 'InputError',
    path: 'table',
    message: /layout height exceeds limit/,
  });
});

test('an oversized stack stops before requesting later child blocks', () => {
  let requestedLaterBlock = false;
  function* blocks() {
    yield { height: 23_000, svg: '' };
    yield { height: 1_001, svg: '' };
    requestedLaterBlock = true;
    yield { height: 1, svg: '' };
  }
  assert.throws(() => stack(blocks(), 12, 'group'), {
    name: 'InputError',
    path: 'group',
    message: /layout height exceeds limit/,
  });
  assert.equal(requestedLaterBlock, false);
});

test('pie chart units are present in both the SVG and transcript', () => {
  const doc = presentation(
    {
      id: 'chart',
      type: 'chart',
      props: {
        kind: 'pie',
        unit: 'Units shipped',
        series: [{ key: 'count', label: 'Shipment count' }],
        data: [
          { label: 'Local', values: { count: 9 } },
          { label: 'Overseas', values: { count: 21 } },
        ],
      },
    },
    {},
  );
  assert.match(renderPresentation(doc).svg, />Units shipped<\/text>/);
  assert.match(
    transcript(parsePresentation(JSON.stringify(doc))),
    /Units shipped/,
  );
});

test('a nearly unanimous pie keeps its dominant ring in either category order', () => {
  const majority = { label: 'Succeeded', values: { count: 1_000_000 } };
  const minority = { label: 'Failed', values: { count: 1 } };
  for (const data of [[majority, minority], [minority, majority]]) {
    const doc = presentation({
      id: 'pie', type: 'chart',
      props: { kind: 'pie', series: [{ key: 'count', label: 'Requests' }], data },
    }, {});
    const { svg } = renderPresentation(doc, { width: 360 });
    const color = data[0] === majority ? '#2563eb' : '#0f766e';
    assert.match(svg, new RegExp(`<circle [^>]+r="95" fill="${color}"`));
    assert.match(svg, /Succeeded · 1000000 \(100\.0%\)/u);
    assert.match(transcript(parsePresentation(JSON.stringify(doc))), /Failed: Requests 1/u);
  }
});

test('the tree transcript keeps full ancestry for repeated labels', () => {
  const doc = presentation(
    {
      id: 'tree',
      type: 'tree',
      props: {
        items: [
          { id: 'leafA', parent: 'folderA', label: 'Notes' },
          { id: 'folderB', parent: 'rootB', label: 'Folder' },
          { id: 'rootA', parent: null, label: 'First root' },
          { id: 'rootB', parent: null, label: 'Second root' },
          { id: 'folderA', parent: 'rootA', label: 'Folder' },
          { id: 'leafB', parent: 'folderB', label: 'Notes' },
        ],
      },
    },
    {},
  );
  const text = transcript(parsePresentation(JSON.stringify(doc)));
  assert.match(text, /First root \/ Folder \/ Notes/);
  assert.match(text, /Second root \/ Folder \/ Notes/);
});

test('the object API accepts nested JSON objects and dense arrays across realms', () => {
  const doc = presentation(
    {
      id: 'table',
      type: 'table',
      props: {
        columns: ['Provider', 'Requests'],
        rows: [['Example', 42]],
      },
    },
    { payload: [{ name: 'Example' }] },
  );
  const foreign = runInNewContext(
    `
    Array.prototype.forEach = () => { throw new Error('foreign array method executed'); };
    JSON.parse(source);
  `,
    { source: JSON.stringify(doc) },
  );
  assert.equal(renderPresentation(foreign).svg, renderPresentation(doc).svg);
});

test('the object API rejects foreign instances and spoofed prototypes', () => {
  const root = { id: 'text', type: 'text', props: { text: 'Content' } };
  const invalidInputs = [
    runInNewContext('new (class Payload { field = true })()'),
    runInNewContext('Object.create({ constructor: Object })'),
    runInNewContext('new (class Payload extends Array {})(true)'),
  ];
  for (const value of invalidInputs) {
    assert.throws(() => renderPresentation(presentation(root, { value })), {
      name: 'InputError',
      path: '$/data/value',
      message: /non-JSON object/,
    });
  }
});
