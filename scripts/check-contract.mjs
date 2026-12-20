import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { contracts, iconNames, schema, tokens } from '../rendering-engine/contract.generated.mjs';
import { renderers } from '../rendering-engine/components.mjs';
import { glyphs } from '../rendering-engine/icons.mjs';
import { validateValue } from '../rendering-engine/validate.mjs';
import { createCatalog, referenceAssets } from '../studio/catalog.mjs';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));
const supportedKeywords = new Set([
  '$schema', '$id', 'title', 'type', 'properties', 'required', 'additionalProperties', 'definitions',
  'oneOf', 'anyOf', 'const', 'enum', 'not', 'pattern', 'maxLength', 'minItems', 'maxItems',
  'items', 'minimum', 'maximum', 'maxProperties', 'propertyNames', '$ref',
]);

function checkKeywords(definition) {
  for (const [key, value] of Object.entries(definition)) {
    assert(supportedKeywords.has(key), 'Unsupported schema keyword: ' + key);
    if (['properties', 'definitions'].includes(key)) Object.values(value).forEach(checkKeywords);
    else if (['oneOf', 'anyOf'].includes(key)) value.forEach(checkKeywords);
    else if (['not', 'items', 'propertyNames', 'additionalProperties'].includes(key) && typeof value === 'object') {
      checkKeywords(value);
    }
  }
}

checkKeywords(schema);
assert.deepEqual(Object.keys(contracts).sort(), Object.keys(renderers).sort(), 'Renderer registry drift');
const sortedIcons = [...iconNames].sort();
assert.deepEqual(sortedIcons, Object.keys(glyphs).sort(), 'Icon registry drift');

const props = type => contracts[type].propsSchema.properties;
const iconFields = {
  'icon.name': props('icon').name,
  'card.icon': props('card').icon,
  'hero.icon': props('hero').icon,
  'flow.nodes[].icon': props('flow').nodes.items.properties.icon,
  'tree.items[].icon': props('tree').items.items.properties.icon,
  'comparison.items[].icon': props('comparison').items.items.properties.icon,
  'app-screen.tools[]': props('app-screen').tools.items,
  'record-list.rows[].icon': props('record-list').rows.items.properties.icon,
};
for (const [field, definition] of Object.entries(iconFields))
  assert.deepEqual(definition?.enum?.toSorted(), sortedIcons, 'Icon allowlist drift: ' + field);

const overrideNames = Object.keys(schema.properties.tokens.properties).sort();
for (const theme of ['light', 'dark']) {
  assert.deepEqual(Object.keys(tokens[theme]).filter(name => name !== 'chart').sort(), overrideNames,
    'Document theme override drift: ' + theme);
}
for (const contract of Object.values(contracts)) {
  validateValue({ ...contract.defaults, ...contract.exampleProps }, contract.propsSchema);
}

const templates = await readJson('templates/registry.json');
const catalog = createCatalog(templates);
const fixtures = await readJson('examples/fixture-index.json');
const fixturePaths = new Set(fixtures.map(item => item.svg));
assert.equal(fixturePaths.size, fixtures.length, 'Duplicate fixture output');
const catalogIds = catalog.entries.map(entry => entry.id);
assert.equal(new Set(catalogIds).size, catalogIds.length, 'Duplicate catalog ID');
const documents = (await readdir(new URL('examples/json/', root))).filter(file => file.endsWith('.json'));
assert.deepEqual(documents.sort(), catalogIds.map(id => id + '.json').sort(), 'Example catalog drift');

for (const entry of catalog.entries) {
  const doc = await readJson(entry.source);
  assert.equal(entry.slides, doc.slides.length, 'Slide count drift: ' + entry.id);
  for (let slide = 1; slide <= entry.slides; slide++) {
    const { svg, screenshot } = referenceAssets(entry, slide - 1);
    assert(fixtures.some(item => item.source === entry.source && item.slide === slide && item.svg === svg),
      'Missing reference for ' + entry.id + ' slide ' + slide);
    if (screenshot) {
      const image = await readFile(new URL(screenshot, root));
      const { width, height } = doc.slides[slide - 1].root.props;
      assert.equal(image.subarray(1, 4).toString('ascii'), 'PNG');
      assert.deepEqual([image.readUInt32BE(16), image.readUInt32BE(20)], [width, height]);
    }
  }
}
for (const path of new Set(fixtures.flatMap(item => [item.source, item.svg]))) await access(new URL(path, root));
console.log(`Contract verified: ${Object.keys(contracts).length} components, ${iconNames.length} icons and ${catalogIds.length} examples.`);
