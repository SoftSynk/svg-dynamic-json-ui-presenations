import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parsePresentation } from '../rendering-engine/index.mjs';
import { exportPng, highlightEditorJson, readImport } from '../playground/shared.mjs';
import { createPresentationSession, needsCheckList, renderDraft } from '../studio/session.mjs';

const deck = await readFile(new URL('../examples/json/deck.json', import.meta.url), 'utf8');

test('preview aspect overrides leave a reusable normalized document unchanged', () => {
  const document = parsePresentation(deck);
  const before = structuredClone(document);
  const original = renderDraft(document, { width: 1280, slideIndex: 1 });
  const square = renderDraft(document, { width: 1280, slideIndex: 1, aspect: '1:1' });

  assert.equal(square.output.height, 1280);
  assert.notEqual(square.output.height, original.output.height);
  assert.equal(square.slideIndex, 1);
  assert.deepEqual(square.doc, before);
  assert.deepEqual(document, before);
  assert.equal(renderDraft(document, { width: 1280, slideIndex: 1 }).output.svg, original.output.svg);
});

test('session saves a valid pending draft once and retains the last successful preview and reference', () => {
  const saved = [];
  const session = createPresentationSession(raw => {
    saved.push(raw);
    return true;
  });
  const first = { raw: deck, persist: false, referenceId: 'first' };
  const view = { width: 840, theme: 'document', aspect: 'document', slideIndex: 0 };
  const opened = session.evaluate(first, view);
  assert.ok(opened.last?.output.svg);
  assert.deepEqual(saved, []);

  const next = {
    raw: JSON.stringify({ ...JSON.parse(deck), title: 'Edited deck', tokens: { text: '#202020' } }),
    persist: true,
    referenceId: 'second',
  };
  session.flushDraft(next);
  const layoutError = session.evaluate(next, { ...view, theme: 'dark' });
  assert.match(layoutError.error, /contrast/);
  assert.equal(layoutError.sourceInvalid, false);
  assert.equal(layoutError.document.title, 'Edited deck');
  assert.equal(layoutError.last, opened.last);
  assert.equal(layoutError.referenceId, 'first');
  assert.deepEqual(saved, [next.raw]);

  const invalidSource = session.evaluate({ ...next, raw: '{' }, view);
  assert.equal(invalidSource.sourceInvalid, true);
  assert.equal(invalidSource.document, layoutError.document);
  assert.equal(invalidSource.last, opened.last);
  assert.deepEqual(saved, [next.raw]);

  const recovered = session.evaluate(next, view);
  assert.equal(recovered.error, '');
  assert.equal(recovered.referenceId, 'second');
  assert.notEqual(recovered.last, opened.last);
  assert.deepEqual(saved, [next.raw]);

  const reopened = session.evaluate({ ...next, persist: false }, view);
  assert.deepEqual(reopened.document, recovered.document);
  assert.notEqual(reopened.document, recovered.document);
  assert.deepEqual(saved, [next.raw]);
});

test('session retries failed saves and leaves a settled draft alone', () => {
  let attempts = 0;
  const session = createPresentationSession(() => ++attempts === 3);
  const source = { raw: deck, persist: true, referenceId: '' };
  assert.equal(session.flushDraft(source), 'storage-unavailable');
  assert.equal(session.flushDraft(source), 'storage-unavailable');
  assert.equal(session.flushDraft(source), 'ready');
  assert.equal(session.flushDraft(source), 'ready');
  assert.equal(session.flushDraft({ ...source, raw: '{' }), 'invalid-source');
  assert.equal(session.flushDraft({ ...source, raw: '{', persist: false }), 'ready');
  assert.equal(attempts, 3);
});

test('diagram controls need both displayed dimensions to meet the target size', () => {
  for (const [touch, minimum] of [[false, 24], [true, 44]]) {
    const check = { width: 0.25, height: 0.5 };
    assert.equal(needsCheckList([check], minimum * 4, minimum * 2, touch), false);
    assert.equal(needsCheckList([check], minimum * 4 - 1, minimum * 2, touch), true);
    assert.equal(needsCheckList([check], minimum * 4, minimum * 2 - 1, touch), true);
  }
});

test('readImport preserves valid UTF-8 and refuses replacement of invalid bytes', async () => {
  const text = '{"title":"Résumé"}';
  const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)]);
  assert.equal(await readImport(new File([utf8], 'valid.json')), text);
  await assert.rejects(readImport(new File([new Uint8Array([0xff])], 'invalid.json')), /UTF-8/);
});

test('PNG rejects invalid raster dimensions before creating browser resources', async () => {
  await assert.rejects(exportPng('<svg/>', 0, 360), /dimensions must be positive and finite/);
  await assert.rejects(exportPng('<svg/>', 360, Infinity), /dimensions must be positive and finite/);
});

test('syntax highlighting preserves escaped strings, numbers, and literal tokens', () => {
  const raw = String.raw`{"name" : "A \"quote\"", "value":-12.5e+4, "states":[true,false,null]}`;
  const tokens = highlightEditorJson(raw);
  assert.equal(tokens.map(([, text]) => text).join(''), raw + '\n');
  assert.deepEqual(tokens.filter(([kind]) => kind !== 'plain'), [
    ['key', '"name" :'],
    ['string', String.raw`"A \"quote\""`],
    ['key', '"value":'],
    ['number', '-12.5e+4'],
    ['key', '"states":'],
    ['literal', 'true'],
    ['literal', 'false'],
    ['literal', 'null'],
  ]);
});

test('syntax highlighting scans a long unfinished escaped string as one token', () => {
  const raw = '"Unfinished ' + String.raw`\"`.repeat(8_000);
  const [token, ...rest] = highlightEditorJson(raw);
  assert.equal(rest.length, 0);
  assert.equal(token[0], 'string');
  assert.equal(token[1], raw + '\n');
});

test('editor highlighting falls back to native text beyond character or fragment limits', () => {
  const compact = '[' + '0,'.repeat(10_000) + '0]';
  assert.equal(highlightEditorJson(compact), null);
  assert.equal(highlightEditorJson(' '.repeat(40_001)), null);
  assert.deepEqual(highlightEditorJson('[0]'), [['plain', '['], ['number', '0'], ['plain', ']\n']]);
});
