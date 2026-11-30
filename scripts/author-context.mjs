// Read only the authoring context requested on the command line. Validation
// always runs against the entire canonical contract in the renderer.
import { readFile } from 'node:fs/promises';
const read = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));

async function context(names) {
  const { definitions, ...document } = await read('schemas/presentation.schema.json');
  if (names[0] === '--definition') {
    const name = names[1];
    if (names.length !== 2 || !Object.hasOwn(definitions, name) || name === 'node') {
      throw new Error('Pass one named schema definition. For node, pass the desired component names instead.');
    }
    return { [name]: definitions[name] };
  }
  const registry = await read('components/registry.json');
  if (names.length) {
    const components = {};
    for (const name of new Set(names)) {
      if (!Object.hasOwn(registry, name)) throw new Error('Unknown component: ' + name + '. Run without arguments to list the registry.');
      const { defaults, exampleProps } = registry[name];
      const node = definitions.node.oneOf.find(branch => branch.properties.type.const === name);
      if (!node) throw new Error('Missing node schema for ' + name + '. Run the contract sync check.');
      components[name] = { node, defaults, exampleProps };
    }
    return { components };
  }
  const templates = await read('templates/registry.json');
  return {
    document,
    components: Object.fromEntries(Object.entries(registry).map(([name, entry]) => [name, entry.purpose])),
    templates: Object.fromEntries(templates.map(({ title, source }) => [source, title])),
  };
}

try {
  console.log(JSON.stringify(await context(process.argv.slice(2))));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
