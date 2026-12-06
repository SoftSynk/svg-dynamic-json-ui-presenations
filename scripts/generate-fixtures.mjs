import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parsePresentation, renderNormalized } from '../rendering-engine/index.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const examples = join(project, 'examples');
const output = join(examples, 'svg');
const indexPath = join(examples, 'fixture-index.json');
const checking = process.argv.includes('--check');

function modesFor(name, isReference) {
  const modes = [[840, 'light']];
  if (!isReference) {
    modes.push([360, 'light']);
    if (!name.startsWith('component-')) modes.push([840, 'dark']);
  }
  return modes;
}

function filename(name, slide, width, theme) {
  return `${name}--s${slide}--${width}--${theme}.svg`;
}

async function renderFixtures() {
  const templates = JSON.parse(await readFile(join(project, 'templates/registry.json'), 'utf8'));
  const references = new Set(templates.filter(t => t.category === 'reference').map(t => t.source));
  const files = (await readdir(join(project, 'examples/json'))).filter(f => f.endsWith('.json')).sort();
  const index = [];
  const artwork = new Map();

  for (const file of files) {
    const name = basename(file, '.json');
    const source = 'examples/json/' + file;
    const document = parsePresentation(await readFile(join(project, source), 'utf8'));
    const modes = modesFor(name, references.has(source));
    for (const [slideIndex] of document.slides.entries()) {
      const slide = slideIndex + 1;
      for (const [width, theme] of modes) {
        const { svg, height } = renderNormalized(document, { slideIndex, width, theme });
        const file = filename(name, slide, width, theme);
        artwork.set(file, svg + '\n');
        index.push({ source, svg: 'examples/svg/' + file, width, height, theme, slide });
      }
    }
  }
  return { index, artwork };
}

// Deletions are limited to complete fixture records within this generated directory.
function indexedFiles(index) {
  return new Set(index.map(({ source, svg, slide, width, theme }) => {
    const name = basename(source, '.json');
    const file = filename(name, slide, width, theme);
    assert(source === 'examples/json/' + name + '.json' && svg === 'examples/svg/' + file &&
      Number.isInteger(slide) && slide > 0 && [360, 840].includes(width) &&
      ['light', 'dark'].includes(theme), 'Invalid previous fixture record: ' + svg);
    return file;
  }));
}

async function previousIndex() {
  try {
    assert((await lstat(indexPath)).isFile(), 'Expected a regular fixture index file');
    return await readFile(indexPath, 'utf8');
  } catch (error) {
    if (!checking && error.code === 'ENOENT') return '[]';
    throw error;
  }
}

assert((await lstat(examples)).isDirectory(), 'Expected a direct examples directory');
const previous = await previousIndex();
const owned = indexedFiles(JSON.parse(previous));
const { index, artwork } = await renderFixtures();
const serialized = JSON.stringify(index, null, 2) + '\n';
if (!checking) await mkdir(output, { recursive: true });
assert((await lstat(output)).isDirectory(), 'Expected a direct SVG fixture directory');
const entries = (await readdir(output, { withFileTypes: true })).filter(e => e.name.endsWith('.svg'));
const changed = new Map(artwork);
const retired = [];

for (const entry of entries) {
  const file = entry.name;
  assert(entry.isFile(), 'Expected a regular fixture file: ' + file);
  const expected = artwork.get(file);
  if (expected === undefined) {
    assert(!checking && owned.has(file), 'Unexpected SVG fixture: ' + file);
    retired.push(file);
    continue;
  }
  if ((await readFile(join(output, file))).equals(Buffer.from(expected))) {
    changed.delete(file);
  } else {
    assert(!checking, 'SVG fixture differs: ' + file);
    assert(owned.has(file), 'Refusing to overwrite unowned SVG: ' + file);
  }
}

if (checking) {
  assert.equal(changed.size, 0, 'Missing SVG fixtures: ' + [...changed.keys()].join(', '));
  assert(previous === serialized, 'Fixture index differs from the rendered documents');
  console.log(`Verified ${index.length} SVG fixtures and their index.`);
} else {
  // Stage all writes before retiring old files. Publishing the index last lets a retry
  // recognize both the old inventory and any already-published matching output bytes.
  const stage = await mkdtemp(join(output, '.fixtures-'));
  try {
    for (const [file, svg] of changed) await writeFile(join(stage, file), svg);
    await writeFile(join(stage, 'index.json'), serialized);
    for (const file of changed.keys()) await rename(join(stage, file), join(output, file));
    for (const file of retired) await rm(join(output, file), { force: true });
    await rename(join(stage, 'index.json'), indexPath);
  } finally {
    await rm(stage, { recursive: true, force: true });
  }
  console.log(`Generated ${index.length} SVG fixtures.`);
}
