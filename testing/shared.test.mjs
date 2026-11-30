import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parsePresentation } from '../rendering-engine/index.mjs';
import { evaluate, exportPng, readImport } from '../playground/shared.mjs';
import * as studio from '../playground/shared.mjs';

const deck = await readFile(new URL('../examples/json/deck.json', import.meta.url), 'utf8');

test('preview aspect overrides leave a reusable normalized document unchanged', () => {
  const document = parsePresentation(deck);
  const before = structuredClone(document);
  const original = evaluate(deck, { width: 1280, slideIndex: 1 });
  const square = studio.renderDraft(document, { width: 1280, slideIndex: 1, aspect: '1:1' });

  assert.equal(square.output.height, 1280);
  assert.notEqual(square.output.height, original.output.height);
  assert.equal(square.slideIndex, 1);
  assert.deepEqual(square.doc, before);
  assert.deepEqual(document, before);
  assert.equal(studio.renderDraft(document, { width: 1280, slideIndex: 1 }).output.svg, original.output.svg);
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
