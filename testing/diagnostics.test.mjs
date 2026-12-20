import assert from 'node:assert/strict';
import test from 'node:test';
import { samples as productSamples, validate as validateProduct } from '../frontend/interactive/product/samples.mjs';
import { samples as diagnosticSamples, validate as validateDiagnostics } from '../frontend/interactive/diagnostics/samples.mjs';
import { directDuration } from '../frontend/interactive/diagnostics/index.mjs';

test('product starters validate and reject unsupported layout, color and pagination values', () => {
  for (const [id, data] of Object.entries(productSamples)) validateProduct(id, data);
  const catalogue = productSamples.catalogue;
  assert.throws(() => validateProduct('catalogue', { ...catalogue, pageSize: 0 }), /page size/);
  assert.throws(() => validateProduct('catalogue', { ...catalogue, tabs: ['All apps', 'All apps'] }), /distinct tabs/);

  const components = productSamples['design-controls'].components;
  assert.throws(() => validateProduct('design-controls', { components: [{ ...components[0], color: 'red' }] }), /hex color/);
  assert.throws(() => validateProduct('design-controls', { components: [{ ...components[0], layout: 'table' }] }), /row or stack/);
});

test('calendar accepts the 200-event limit with unique offset timestamps', () => {
  const calendar = diagnosticSamples.calendar;
  const original = calendar.events[0];
  const events = Array.from({ length: 200 }, (_, i) => ({ ...original, id: String(i) }));
  validateDiagnostics('calendar', { ...calendar, events });
  assert.throws(() => validateDiagnostics('calendar', { ...calendar, events: [...events, original] }), /200 events/);
  assert.throws(() => validateDiagnostics('calendar', { ...calendar, events: [original, original] }), /unique IDs/);
  assert.throws(() => validateDiagnostics('calendar', { ...calendar, zone: 'Mars/Olympus' }), /IANA time zone/);
  assert.throws(() => validateDiagnostics('calendar', { ...calendar, events: [{ ...original, start: '2024-06-28T13:00' }] }), /timestamp offsets/);
  assert.throws(() => validateDiagnostics('calendar', { ...calendar, events: [{ ...original, start: '2024-06-31T13:00Z' }] }), /timestamp offsets/);
});

test('waterfall direct duration subtracts the clipped union of children once', () => {
  const span = { start: 10, end: 30 };
  const children = [{ start: 2, end: 13 }, { start: 11, end: 18 }, { start: 17, end: 21 }, { start: 25, end: 34 }];
  assert.equal(directDuration(span, children), 4);
  assert.equal(directDuration(span, []), 20);
  assert.equal(directDuration(span, [{ start: 3, end: 40 }]), 0);
});

test('waterfall accepts 20,000 records and rejects more than 128 ancestors or 100 attributes', () => {
  const span = id => ({ id: String(id), name: 'Read query', start: 0, end: 100 });
  const spans = Array.from({ length: 20_000 }, (_, i) => span(i));
  validateDiagnostics('request-waterfall', { spans });
  assert.throws(() => validateDiagnostics('request-waterfall', { spans: [...spans, span(20_000)] }), /20,000/);

  const chain = Array.from({ length: 128 }, (_, i) => ({ ...span(i), parent: i ? String(i - 1) : undefined }));
  validateDiagnostics('request-waterfall', { spans: chain.toReversed() });
  assert.throws(() => validateDiagnostics('request-waterfall', { spans: [...chain, { ...span(128), parent: '127' }] }), /128 levels/);
  assert.throws(() => validateDiagnostics('request-waterfall', { spans: [{ ...span(0), parent: '1' }, { ...span(1), parent: '0' }] }), /cycle/);

  const attributes = Object.fromEntries(Array.from({ length: 100 }, (_, i) => ['field' + i, i]));
  validateDiagnostics('request-waterfall', { spans: [{ ...span(0), attributes }] });
  assert.throws(() => validateDiagnostics('request-waterfall', { spans: [{ ...span(0), attributes: { ...attributes, extra: true } }] }), /attributes/);
});

test('flame chart bounds stack depth, sample count and total sample stack entries', () => {
  const frames = Array.from({ length: 20_000 }, (_, i) => ({ id: String(i), name: 'Frame ' + i }));
  const stack = frames.slice(0, 5).map(frame => frame.id);
  const samples = Array.from({ length: 20_000 }, (_, i) => ({ start: i, duration: 1, stack }));
  validateDiagnostics('flame-chart', { frames, samples });
  assert.throws(() => validateDiagnostics('flame-chart', { frames, samples: [...samples, { start: samples.length, duration: 1, stack: [] }] }), /20,000 samples/);
  const first = { ...samples[0], stack: [...stack, frames[6].id] };
  assert.throws(() => validateDiagnostics('flame-chart', { frames, samples: [first, ...samples.slice(1)] }), /100,000 stack entries/);
  const maxDepth = frames.slice(0, 128).map(frame => frame.id);
  validateDiagnostics('flame-chart', { frames, samples: [{ start: 0, duration: 1, stack: maxDepth }] });
  assert.throws(() => validateDiagnostics('flame-chart', { frames, samples: [{ start: 0, duration: 1, stack: [...maxDepth, '129'] }] }), /stack entries/);
  assert.throws(() => validateDiagnostics('flame-chart', { frames, samples: [{ ...samples[1], start: 0.5 }, samples[0]] }), /cannot overlap/);
});

test('stack trace accepts raw fallback and checks frames, causes and source excerpts', () => {
  const raw = 'Unstructured error';
  validateDiagnostics('stack-trace', { raw });
  validateDiagnostics('stack-trace', { raw, causes: [] });
  const frame = { function: 'checkValue', file: 'index.mjs', line: 1 };
  const frames = Array(2000).fill(frame);
  const causes = [{ message: raw, frames }];
  validateDiagnostics('stack-trace', { raw, causes });
  assert.throws(() => validateDiagnostics('stack-trace', { raw, causes: [{ message: raw, frames: [...frames, frame] }] }), /2,000 frames/);
  assert.throws(() => validateDiagnostics('stack-trace', { raw, causes: Array(33).fill(causes[0]) }), /32 causes/);
  validateDiagnostics('stack-trace', { raw, causes: [{ message: raw, frames: [{ ...frame, source: Array(500).fill('line') }] }] });
  assert.throws(() => validateDiagnostics('stack-trace', { raw, causes: [{ message: raw, frames: [{ ...frame, source: Array(501).fill('line') }] }] }), /500 source lines/);
});
