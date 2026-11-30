import { readFile, writeFile } from 'node:fs/promises';
import { parsePresentation } from '../rendering-engine/index.mjs';
import { formatExample } from '../playground/source.mjs';
import engineeringStart from '../examples/reference-scenes/engineering-start.mjs';
import engineeringEnd from '../examples/reference-scenes/engineering-end.mjs';
import visualPrimitives from '../examples/reference-scenes/visual-primitives.mjs';
import architectureTables from '../examples/reference-scenes/architecture-tables.mjs';
import architectureMetrics from '../examples/reference-scenes/architecture-metrics.mjs';
import architectureTranslation from '../examples/reference-scenes/architecture-translation.mjs';
import backendLayers from '../examples/reference-scenes/backend-layers.mjs';
import backendComparison from '../examples/reference-scenes/backend-comparison.mjs';
import backendCqrs from '../examples/reference-scenes/backend-cqrs.mjs';
import backendSnapshot from '../examples/reference-scenes/backend-snapshot.mjs';
import { referenceDeck } from '../examples/reference-scenes/deck.mjs';

const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('templates/registry.json', root), 'utf8'));
const scenes = {
  'engineering-reference': [...engineeringStart, ...engineeringEnd],
  'visual-reference': visualPrimitives,
  'architecture-patterns-reference': [...architectureTables, ...architectureMetrics, ...architectureTranslation],
  'backend-architecture-reference': [backendLayers, backendComparison, backendCqrs, backendSnapshot],
};
const checking = process.argv.includes('--check');

for (const entry of catalog.filter(item => item.category === 'reference')) {
  if (!scenes[entry.id] || scenes[entry.id].length !== entry.slides)
    throw new Error('Scene count drift: ' + entry.id);
  const deck = referenceDeck(entry.title, scenes[entry.id]);
  const source = formatExample(deck, true);
  parsePresentation(source);
  const output = new URL(entry.source, root);
  if (checking) {
    if (await readFile(output, 'utf8') !== source) throw new Error('Out of date: ' + entry.source);
  } else {
    await writeFile(output, source);
  }
  console.log(`${entry.id}: ${deck.slides.length} scenes, ${Buffer.byteLength(source)} bytes`);
}
