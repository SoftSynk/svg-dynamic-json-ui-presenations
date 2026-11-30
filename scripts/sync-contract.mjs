import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const readJson = async path => JSON.parse(await readFile(new URL(path, root), 'utf8'));

function componentSchema(name, contract) {
  const keys = Object.keys(contract.propsSchema.properties);
  const properties = {
    id: { type: 'string', pattern: '^[A-Za-z][A-Za-z0-9_-]{0,63}$' },
    type: { const: name },
    props: contract.propsSchema,
    bind: {
      type: 'object',
      propertyNames: keys.length ? { enum: keys } : { not: {} },
      additionalProperties: { type: 'string', pattern: '^(/([^~/]|~[01])*)+$', maxLength: 300 },
      maxProperties: 12,
    },
  };
  const required = ['id', 'type', 'props'];
  if (contract.children) {
    properties.children = { type: 'array', items: { $ref: '#/definitions/node' }, minItems: 0, maxItems: 50 };
    required.push('children');
  }
  return { type: 'object', properties, required, additionalProperties: false };
}

const schemaPath = 'schemas/presentation.schema.json';
const [schema, contracts, tokens, iconNames] = await Promise.all([
  schemaPath, 'components/registry.json', 'design-system/tokens.json', 'reference-assets/icons/names.json',
].map(readJson));
schema.definitions.node.oneOf = Object.entries(contracts).map(([name, contract]) => componentSchema(name, contract));

const header = '// Generated from canonical JSON files. Run node scripts/sync-contract.mjs after changes.\n';
const declarations = Object.entries({ schema, contracts, tokens, iconNames })
  .map(([name, data]) => `export const ${name} = ${JSON.stringify(data)};\n`).join('');
const outputs = [
  [schemaPath, JSON.stringify(schema, null, 2) + '\n'],
  ['rendering-engine/contract.generated.mjs', header + declarations],
];

const checking = process.argv.includes('--check');
for (const [path, content] of outputs) {
  const url = new URL(path, root);
  if (!checking) await writeFile(url, content);
  else if (await readFile(url, 'utf8') !== content) throw new Error(`Out of date: ${path}. Run node scripts/sync-contract.mjs.`);
}
console.log(checking ? 'Generated contract files are current.' : 'Contract synchronized.');
