import assert from 'node:assert/strict';
import { access, readdir, readFile } from 'node:fs/promises';
import { contracts, iconNames, schema } from '../rendering-engine/contract.generated.mjs';
import { renderers } from '../rendering-engine/components.mjs';
import { glyphs } from '../rendering-engine/icons.mjs';
import { validateValue } from '../rendering-engine/validate.mjs';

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
assert.deepEqual([...iconNames].sort(), Object.keys(glyphs).sort(), 'Icon registry drift');
for (const contract of Object.values(contracts)) {
  validateValue({ ...contract.defaults, ...contract.exampleProps }, contract.propsSchema);
}

const templates = await readJson('templates/registry.json');
const fixtures = await readJson('examples/fixture-index.json');
const fixturePaths = new Set(fixtures.map(item => item.svg));
assert.equal(fixturePaths.size, fixtures.length, 'Duplicate fixture output');
const catalogIds = [...templates.map(entry => entry.id), ...Object.keys(contracts).map(type => 'component-' + type)];
assert.equal(new Set(catalogIds).size, catalogIds.length, 'Duplicate catalog ID');
const documents = (await readdir(new URL('examples/json/', root))).filter(file => file.endsWith('.json'));
assert.deepEqual(documents.sort(), catalogIds.map(id => id + '.json').sort(), 'Example catalog drift');

for (const entry of templates) {
  const doc = await readJson(entry.source);
  assert.equal(entry.slides, doc.slides.length, 'Slide count drift: ' + entry.id);
  for (let slide = 1; slide <= entry.slides; slide++) {
    const reference = entry.reference.replace('--s1--', `--s${slide}--`);
    assert(fixtures.some(item => item.source === entry.source && item.slide === slide && item.svg === reference),
      'Missing reference for ' + entry.id + ' slide ' + slide);
  }
}
for (const path of new Set(fixtures.flatMap(item => [item.source, item.svg]))) await access(new URL(path, root));
console.log(`Contract verified: ${Object.keys(contracts).length} components, ${iconNames.length} icons and ${catalogIds.length} examples.`);
