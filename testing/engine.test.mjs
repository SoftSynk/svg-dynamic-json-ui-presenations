import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import {
  renderJSON,
  parsePresentation,
  renderNormalized,
  renderPresentation,
} from '../rendering-engine/index.mjs';
import { transcript } from '../rendering-engine/transcript.mjs';
import { contracts, tokens } from '../rendering-engine/contract.generated.mjs';
import { contrast } from '../rendering-engine/validate.mjs';
import { performance } from 'node:perf_hooks';
const root = new URL('../', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');
const index = JSON.parse(await read('examples/fixture-index.json'));
for (const fixture of index)
  test(`fixture ${fixture.svg}`, async () => {
    const raw = await read(fixture.source),
      expected = await read(fixture.svg);
    const options = {
      width: fixture.width,
      theme: fixture.theme,
      slideIndex: fixture.slide - 1,
    };
    const result = renderJSON(raw, options);
    assert.equal(result.svg + '\n', expected);
    assert.equal(result.height, fixture.height);
    assert(!/<(?:script|foreignObject|image|use|iframe)\b/i.test(result.svg));
    assert(!/\b(?:NaN|Infinity)\b/.test(result.svg));
    assert.equal(result.svg, renderJSON(raw, options).svg);
  });
for (const file of await readdir(new URL('examples/invalid/', root)))
  test(`reject ${file}`, async () => {
    const raw = await read('examples/invalid/' + file);
    assert.throws(() => renderJSON(raw), Error);
  });
test('all component fixtures exist', async () => {
  const names = await readdir(new URL('examples/json/', root));
  for (const k of Object.keys(contracts))
    assert(names.includes(`component-${k}.json`));
});
test('escaped untrusted text and code', () => {
  const malicious =
    '<script>alert(1)</script><image href="https://evil.example"/> &';
  const doc = {
    version: '1.0',
    title: malicious,
    slides: [
      { id: 's', root: { id: 'n', type: 'text', props: { text: malicious } } },
    ],
  };
  const { svg } = renderPresentation(doc);
  assert(svg.includes('&lt;script&gt;'));
  assert(!svg.includes('<script>'));
  assert(!svg.includes('<image'));
  assert(svg.includes('&amp;'));
});
test('prototype keys, lone surrogate, oversized and deep JSON rejected', () => {
  assert.throws(() => parsePresentation('{"__proto__":{}}'), /reserved key/);
  assert.throws(() => parsePresentation('{"a":"\\ud800"}'), /XML-incompatible/);
  assert.throws(() => parsePresentation(' '.repeat(262145)), /large/);
  assert.throws(
    () => parsePresentation('['.repeat(60) + ']'.repeat(60)),
    /resource/,
  );
});
test('binding changes data not structure', async () => {
  const raw = await read('examples/json/bindings.json'),
    d = JSON.parse(raw),
    a = renderJSON(raw).svg;
  d.data.metrics.requests = 9999;
  const b = renderPresentation(d).svg;
  assert.notEqual(a, b);
  assert(b.includes('9999'));
  assert.equal(d.slides[0].root.children[1].children[0].props.value, 0);
});
test('theme palettes meet body contrast', () => {
  for (const c of [tokens.light, tokens.dark])
    for (const k of ['text', 'muted', 'success', 'warning', 'danger', 'info'])
      for (const bg of ['canvas', 'surface'])
        assert(contrast(c[k], c[bg]) >= 4.5);
});
test('slide dimensions, text transcript, and bounds', async () => {
  const d = parsePresentation(await read('examples/json/deck.json'));
  assert.equal(d.slides.length, 3);
  for (let i = 0; i < 3; i++) {
    const s = renderNormalized(d, { slideIndex: i, width: 360 });
    assert(s.height >= (360 * 9) / 16);
    assert(transcript(d, i).length > 40);
  }
  assert.throws(() => renderNormalized(d, { width: 10 }), /width/);
  assert.throws(() => renderNormalized(d, { slideIndex: 3 }), /slide/);
});
test('layout benchmark: representative warm renders', async (t) => {
  const raw = await read('examples/json/analytics.json');
  const samples = [];
  for (let i = 0; i < 60; i++) {
    const start = performance.now();
    renderJSON(raw, { width: i % 2 ? 360 : 840 });
    samples.push(performance.now() - start);
  }
  samples.sort((a, b) => a - b);
  t.diagnostic(
    `p50=${samples[30].toFixed(2)} ms; p95=${samples[56].toFixed(2)} ms (Node, this host)`,
  );
  assert(samples[56] < 500, 'warm p95 exceeds generous regression gate');
});

function presentation(root, data) {
  return {
    version: '1.0',
    title: 'Regression',
    slides: [{ id: 's1', root }],
    ...(data ? { data } : {}),
  };
}

test('the object API rejects accessors before reading their values', () => {
  const doc = presentation({
    id: 'n1',
    type: 'text',
    props: { text: 'Content' },
  });
  let reads = 0;
  Object.defineProperty(doc, 'title', {
    enumerable: true,
    get() {
      reads++;
      return 'Computed';
    },
  });
  assert.throws(() => renderPresentation(doc), {
    name: 'InputError',
    path: '$/title',
  });
  assert.equal(reads, 0);
});

test('the object API rejects sparse arrays before JSON schema validation', () => {
  const doc = presentation({
    id: 'n1',
    type: 'text',
    props: { text: 'Content' },
  });
  doc.slides.length = 2;
  assert.throws(() => renderPresentation(doc), {
    name: 'InputError',
    path: '$/slides',
  });
});

test('bindings accept array indices and cannot read array implementation properties', () => {
  const doc = presentation(
    {
      id: 'n1',
      type: 'metric',
      props: { label: 'Requests', value: 0 },
      bind: { value: '/requests/0' },
    },
    { requests: [17] },
  );
  assert.equal(
    parsePresentation(JSON.stringify(doc)).slides[0].root.props.value,
    17,
  );
  doc.slides[0].root.bind.value = '/requests/length';
  assert.throws(() => renderPresentation(doc), /binding not found/);
});

test('a grid reflows when a nested chart is wider than the default column', () => {
  const card = (n) => ({
    id: `card${n}`,
    type: 'card',
    props: { title: `Series ${n}` },
    children: [
      {
        id: `chart${n}`,
        type: 'chart',
        props: {
          kind: 'bar',
          series: [{ key: 'views', label: 'Views' }],
          data: [{ label: 'June', values: { views: n } }],
        },
      },
    ],
  });
  const doc = presentation({
    id: 'grid',
    type: 'grid',
    props: { columns: 3 },
    children: [card(1), card(2), card(3)],
  });
  const narrow = renderPresentation(doc, { width: 732 });
  const broad = renderPresentation(doc, { width: 840 });
  assert.equal(narrow.svg.match(/data-type="chart"/g)?.length, 3);
  assert(
    narrow.height > broad.height,
    'the three cards reflow to two rows at the narrower width',
  );
});

test('ordered list preserves two-digit numbering as a single text span', () => {
  const doc = presentation({
    id: 'list',
    type: 'list',
    props: { ordered: true, items: Array.from({ length: 12 }, () => 'Item') },
  });
  const { svg } = renderPresentation(doc, { width: 360 });
  assert.match(svg, />10\.<\/text>/);
  assert.match(svg, />12\.<\/text>/);
});

test('lists preserve structured and plain items in both artwork and transcript', () => {
  const props = { ordered: true, items: [
    'Collect results',
    { title: 'Blocked · Staging', description: 'Access required.\nEvidence · Job 17', tone: 'danger' },
    { title: 'Pending · Review' },
  ] };
  const card = presentation({ id: 'list', type: 'list', props });
  const doc = parsePresentation(JSON.stringify(card));
  const text = transcript(doc);
  assert.match(text, /1\. Collect results\n2\. Blocked · Staging — Access required\.\nEvidence · Job 17\n3\. Pending · Review/u);
  for (const theme of ['light', 'dark']) {
    const { svg } = renderNormalized(doc, { width: 360, theme });
    assert.match(svg, />Evidence · Job 17<\/text>/u);
    assert.match(svg, />Blocked · Staging<\/text>/u);
    assert.ok(svg.includes(`fill="${tokens[theme].danger}"`));
  }
  for (const item of [{ title: ' ' }, { title: 'A', tone: 'red' }, { label: 'Unknown' }]) {
    assert.throws(() => renderPresentation(presentation({ id: 'bad', type: 'list', props: { items: [item] } })));
  }
});

test('render options reject non-integer slide indices and unrecognized theme values', () => {
  const doc = presentation({
    id: 'n1',
    type: 'text',
    props: { text: 'Content' },
  });
  assert.throws(() => renderPresentation(doc, { slideIndex: '0' }), {
    name: 'InputError',
    path: '$slide',
  });
  assert.throws(() => renderPresentation(doc, { theme: '' }), {
    name: 'InputError',
    path: '$theme',
  });
});

test('chart axis labels distinguish quarter ticks for large values', () => {
  const doc = presentation({
    id: 'chart',
    type: 'chart',
    props: {
      kind: 'bar',
      series: [{ key: 'v', label: 'Views' }],
      data: [{ label: 'June', values: { v: 1_000_000 } }],
    },
  });
  const { svg } = renderPresentation(doc, { width: 360 });
  assert.match(svg, />2\.5e\+5<\/text>/);
  assert.match(svg, />7\.5e\+5<\/text>/);
});

test('maximum-density bars remain distinct at the minimum chart width', () => {
  const series = Array.from({ length: 6 }, (_, i) => ({
    key: `v${i}`,
    label: `Series ${i}`,
  }));
  const data = Array.from({ length: 100 }, (_, i) => ({
    label: `Month ${i}`,
    values: Object.fromEntries(series.map(({ key }) => [key, 1])),
  }));
  let root = {
    id: 'chart',
    type: 'chart',
    props: { kind: 'bar', series, data },
  };
  for (let i = 0; i < 3; i++)
    root = {
      id: `card${i}`,
      type: 'card',
      props: { title: 'Nested chart' },
      children: [root],
    };
  const { svg } = renderPresentation(presentation(root), { width: 328 });
  const bars = [
    ...svg.matchAll(
      /<rect x="([\d.]+)" y="14" width="(0\.[\d]+)" height="170"/g,
    ),
  ]
    .map(([, left, width]) => ({ left: Number(left), width: Number(width) }))
    .sort((a, b) => a.left - b.left);
  assert.equal(bars.length, 600);
  for (let i = 1; i < bars.length; i++) {
    assert(
      bars[i - 1].left + bars[i - 1].width <= bars[i].left + 0.011,
      `bars ${i - 1} and ${i} overlap beyond SVG rounding`,
    );
  }
});

test('a standalone glyph has a name in the slide transcript', () => {
  const doc = presentation({
    id: 'storage',
    type: 'icon',
    props: { name: 'database' },
  });
  const normalized = parsePresentation(JSON.stringify(doc));
  assert.match(transcript(normalized), /Icon: database/);
});

test('an unknown component identifies its type field in the validation error', () => {
  const doc = presentation({ id: 'n1', type: 'unregistered', props: {} });
  assert.throws(() => renderPresentation(doc), {
    name: 'InputError',
    path: '$/slides/0/root/type',
    message: /unknown component type/,
  });
});

test('layout benchmark: full component budget and long text', (t) => {
  const code = `function load() {\n    return "${'word'.repeat(55)}";\n}`;
  const doc = {
    version: '1.0',
    title: 'Stress deck',
    slides: Array.from({ length: 10 }, (_, s) => ({
      id: `s${s}`,
      root: {
        id: `r${s}`,
        type: 'stack',
        props: {},
        children: Array.from({ length: 19 }, (_, n) => ({
          id: `code${s}_${n}`,
          type: 'code',
          props: { language: 'javascript', code },
        })),
      },
    })),
  };
  const raw = JSON.stringify(doc);
  const samples = [];
  for (let pass = 0; pass < 3; pass++) {
    for (const width of [360, 840, 1280]) {
      for (const theme of ['light', 'dark']) {
        const start = performance.now();
        const result = renderJSON(raw, { width, theme, slideIndex: pass });
        samples.push(performance.now() - start);
        assert(Number.isFinite(result.height));
        assert.equal(result.svg.match(/data-type="code"/g)?.length, 19);
      }
    }
  }
  samples.sort((a, b) => a - b);
  const p95 = samples[Math.ceil(samples.length * 0.95) - 1];
  t.diagnostic(
    `p95=${p95.toFixed(2)} ms (200 nodes, 10 slides, Node, this host)`,
  );
  assert(p95 < 500, 'warm p95 exceeds the regression gate');
});
