import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderPresentation } from '../rendering-engine/index.mjs';
import { renderDraft } from '../playground/shared.mjs';
import { withDiagramFont } from '../playground/diagram-font.mjs';
import { normalize } from '../rendering-engine/validate.mjs';

function artboard(props = {}) {
  return {
    version: '1.0',
    title: 'An artboard',
    slides: [{ id: 'slide', root: {
      id: 'diagram', type: 'diagram', props: {
        width: 1740, height: 870, fullBleed: true,
        elements: [{ type: 'text', text: 'A & B', x: 20, y: 30, size: 24, font: 'inter' }],
        ...props,
      },
    } }],
  };
}

test('diagram preserves the authored size and scales without changing coordinates', () => {
  const source = artboard();
  const original = renderPresentation(source, { width: 'original' });
  const small = renderPresentation(source, { width: 360 });
  assert.deepEqual([original.width, original.height], [1740, 870]);
  assert.deepEqual([small.width, small.height], [360, 180]);
  assert.match(original.svg, /viewBox="0 0 1740 870"/);
  assert.match(small.svg, /viewBox="0 0 1740 870"/);
  assert.match(original.svg, /x="20" y="30"/);
  assert.match(original.svg, /A &amp; B/);
  assert.doesNotMatch(original.svg, /<style>/);
  assert.match(withDiagramFont(original.svg), /<style>@font-face.*data:font\/woff2;base64,/);
  assert.match(withDiagramFont(original.svg), /<metadata>Copyright 2020 The Inter Project Authors/);
});

test('inline diagrams clip their authored viewport and full bleed is limited to the slide root', () => {
  const source = artboard();
  const diagram = source.slides[0].root;
  source.slides[0].root = { id: 'layout', type: 'stack', props: {}, children: [diagram] };
  assert.throws(() => normalize(source), /full-bleed diagram must be the slide root/);
  diagram.props.fullBleed = false;
  assert.match(renderPresentation(source).svg, /<svg width="792" height="396" viewBox="0 0 1740 870" overflow="hidden">/);
  assert.throws(() => renderPresentation(artboard({ width: 1, height: 4096 }), { width: 360 }), /layout height exceeds limit/);
});

test('diagram paths reject markup, incomplete commands, invalid arcs and unbounded values', () => {
  for (const d of ['M0 0"><script>', 'M0 0L', 'M0 0 A10 10 0 2 0 10 10', 'M0 0L1e400 0', 'M0,0,']) {
    assert.throws(() => normalize(artboard({ elements: [{ type: 'path', d }] })), /\/elements\/0\/d/);
  }
  const legal = [{ type: 'path', d: 'M0 0 C1,2 3,4 5,6\nM1 1a2 3 0 0 1-2-3z M10 10A5 5 0 0130 20' }];
  assert.doesNotThrow(() => normalize(artboard({ elements: legal })));
});

test('diagram strokes support bounded opacity and explicit dark paint', () => {
  const edge = { type: 'line', x1: 10, y1: 10, x2: 40, y2: 40,
    stroke: '#ef4444', darkStroke: '#fca5a5', strokeOpacity: 0.65 };
  const doc = artboard({ elements: [edge] });
  assert.match(renderPresentation(doc).svg, /stroke="#ef4444" stroke-width="1" stroke-opacity="0.65"/);
  assert.match(renderPresentation(doc, { theme: 'dark' }).svg, /stroke="#fca5a5" stroke-width="1" stroke-opacity="0.65"/);
  for (const strokeOpacity of [-0.1, 1.1, '0.65']) {
    assert.throws(() => normalize(artboard({ elements: [{ ...edge, strokeOpacity }] })), /\/strokeOpacity/);
  }
});

test('diagram check state is reflected in the native result and text alternative', () => {
  const gate = { id: 'review', label: 'Required review', x: 10, y: 20, width: 174, height: 87 };
  const label = { type: 'text', x: 20, y: 50, size: 24 };
  const elements = [
    { ...label, text: gate.label },
    { ...label, text: 'PASS', when: { check: 'all', checked: true } },
    { ...label, text: 'Blocked', when: { check: 'review', checked: false } },
  ];
  const doc = normalize(artboard({ checks: [gate], elements }));
  const pass = renderDraft(doc, { width: 'original' });
  const blocked = renderDraft(doc, { width: 360, toggled: new Set(['review']) });
  assert.match(pass.output.svg, />PASS</);
  assert.match(pass.transcript, /PASS/);
  assert.match(blocked.output.svg, />Blocked</);
  assert.match(blocked.transcript, /Blocked/);
  assert.match(pass.transcript, /Required review \(checked\)/);
  assert.match(blocked.transcript, /Required review \(unchecked\)\nBlocked/);
  assert.equal(blocked.transcript.split(gate.label).length, 2);
  const iconOnly = normalize(artboard({ checks: [{ ...gate, checked: false }], elements: elements.slice(1) }));
  assert.match(renderDraft(iconOnly).transcript, /Required review \(unchecked\)/);
  assert.equal(blocked.output.checks[0].checked, false);
  assert.equal(blocked.output.checks[0].width, .1);
  assert.equal(blocked.output.checks[0].height, .1);
  assert.throws(() => normalize(artboard({ checks: [gate, gate], elements })), /duplicate id/);
  assert.throws(() => normalize(artboard({ checks: [{ ...gate, y: 850 }], elements })), /inside the diagram/);
  assert.throws(() => normalize(artboard({ elements })), /unknown check/);
});
