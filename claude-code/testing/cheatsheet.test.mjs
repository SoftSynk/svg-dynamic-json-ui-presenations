import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { iconNames } from '../plugin/runtime/vendor/rendering-engine/contract.generated.mjs';
import { limits, parsePresentation, renderNormalized } from '../plugin/runtime/vendor/rendering-engine/index.mjs';

// The cheat sheet replaces reading the schema, registry and contract, so every claim
// it makes is checked against the vendored copies of those sources.
const vendor = name => fileURLToPath(new URL(`../plugin/runtime/vendor/${name}`, import.meta.url));
const read = name => readFile(vendor(name), 'utf8');
const sheet = await read('AUTHORING_CHEATSHEET.md');
const registry = JSON.parse(await read('components/registry.json'));
const schema = JSON.parse(await read('schemas/presentation.schema.json'));

const ticks = text => [...text.matchAll(/`([^`]+)`/gu)].map(match => match[1]);
const sorted = values => [...values].sort();

function section(heading) {
  const start = sheet.indexOf(`\n${heading}\n`);
  assert.notEqual(start, -1, heading);
  const rest = sheet.slice(start + heading.length + 2);
  return rest.slice(0, rest.search(/\n#{2,3} /u) === -1 ? undefined : rest.search(/\n#{2,3} /u));
}

function componentRows() {
  return section('## Components').split('\n').filter(line => /^\| `/u.test(line)).map(line => {
    const [, kind, required, optional] = line.split('|').map(cell => cell.trim());
    return { type: ticks(kind)[0], container: kind.includes('(container)'), required, optional, line };
  });
}

test('the sheet stays small enough to ride inside a tool description', () => {
  assert.ok(sheet.length <= 14_000, `${sheet.length} characters`);
});

test('the components table lists every registry component once, with its required and optional props', () => {
  const rows = componentRows();
  assert.deepEqual(sorted(rows.map(row => row.type)), sorted(Object.keys(registry)));
  for (const row of rows) {
    const entry = registry[row.type];
    const { properties, required = [] } = entry.propsSchema;
    assert.equal(row.container, entry.children, `${row.type} container flag`);
    assert.deepEqual(sorted(ticks(row.required).filter(name => name !== 'none')), sorted(required), `${row.type} required`);
    const optional = Object.keys(properties).filter(name => !required.includes(name));
    assert.deepEqual(sorted(ticks(row.optional)), sorted(optional), `${row.type} optional`);
  }
});

test('the numbers beside a prop in the components table match its schema', () => {
  for (const row of componentRows()) {
    const properties = registry[row.type].propsSchema.properties;
    for (const cell of [row.required, row.optional]) {
      for (const [, name, from, to, cap] of cell.matchAll(/`(\w+)`(?: \(?(\d+) to (\d+)\)?| ≤(\d+))/gu)) {
        const rule = properties[name];
        assert.ok(rule, `${row.type}.${name} is a prop`);
        if (cap) assert.equal(rule.maxLength ?? rule.maximum ?? rule.maxItems, Number(cap), `${row.type}.${name} cap`);
        else {
          assert.equal(rule.minimum ?? rule.minItems, Number(from), `${row.type}.${name} minimum`);
          assert.equal(rule.maximum ?? rule.maxItems, Number(to), `${row.type}.${name} maximum`);
        }
      }
    }
  }
});

test('the icon list is the engine icon list', () => {
  const line = sheet.split('\n').find(text => text.startsWith('Icons: '));
  assert.deepEqual(sorted(line.slice(7).replace(/[`.]/gu, '').split(' ')), sorted(iconNames));
});

test('the token keys are the schema token keys', () => {
  const line = sheet.split('\n').find(text => text.startsWith('- `tokens`'));
  assert.deepEqual(sorted(ticks(line)[1].split(' ')), sorted(Object.keys(schema.properties.tokens.properties)));
});

test('the diagram primitives list the schema required and optional fields', () => {
  const branches = schema.definitions.diagramElement.oneOf;
  const bullets = section('### Diagram primitives').split('\n').filter(line => /^- `(?:rect|line|circle|path|text)`:/u.test(line));
  assert.deepEqual(sorted(bullets.map(line => ticks(line)[0])), sorted(branches.map(branch => branch.properties.type.const)));
  for (const line of bullets) {
    const [type, required] = ticks(line);
    const branch = branches.find(item => item.properties.type.const === type);
    const optional = line.slice(line.indexOf('optional `') + 'optional `'.length).split('`')[0].split(' ').filter(name => !name.includes('/'));
    assert.deepEqual(sorted(required.split(' ')), sorted(branch.required.filter(name => name !== 'type')), `${type} required`);
    const expected = Object.keys(branch.properties).filter(name => !['type', 'when', ...branch.required].includes(name));
    assert.deepEqual(sorted(optional), sorted(expected), `${type} optional`);
  }
  assert.equal(schema.definitions.diagramElement.oneOf.find(b => b.properties.type.const === 'path').properties.d.maxLength, 2400);
  assert.ok(sheet.includes('≤2400 chars') && sheet.includes('Up to 240 elements') && sheet.includes('`checks` (up to 12'));
});

test('the limits and slide rules match the engine', () => {
  const text = section('## Limits');
  assert.ok(text.includes(`${limits.bytes / 1024} KiB`));
  assert.ok(text.includes(`${limits.maxText.toLocaleString('en-US')} characters of text`));
  assert.ok(text.includes(`${limits.nodes} nodes, depth ${limits.nodeDepth}`));
  assert.ok(text.includes(`height ≤${limits.maxHeight.toLocaleString('en-US')}`));
  const { minItems, maxItems } = schema.properties.slides;
  assert.ok(text.includes(`Slides ${minItems} to ${maxItems}`));
  assert.ok(sheet.includes(`\`slides\`: ${minItems} to ${maxItems}`));
});

test('every pattern in the sheet is a valid presentation that renders at 840 and 360', () => {
  const patterns = [...sheet.matchAll(/```json\n([^\n]+)\n```/gu)].map(match => match[1]);
  assert.ok(patterns.length >= 3);
  for (const source of patterns) {
    const doc = parsePresentation(source);
    for (const width of [840, 360]) assert.match(renderNormalized(doc, { slideIndex: 0, width }).svg, /^<svg\b/u);
  }
});
