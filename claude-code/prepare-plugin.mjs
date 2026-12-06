import { execFileSync } from 'node:child_process';
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const destination = join(source, 'claude-code/plugin/runtime/vendor');
const checking = process.argv.includes('--check');

execFileSync(process.execPath, ['scripts/sync-contract.mjs', '--check'], { cwd: source, stdio: 'inherit' });

const files = new Set([
  'AGENTS.md',
  'PRESENTATION_AGENT.md',
  'AUTHORING_CHEATSHEET.md',
  'components/diagram.definitions.json',
  'components/registry.json',
  'design-system/DESIGN.md',
  'design-system/studio.css',
  'design-system/tokens.json',
  'frontend/public/inter-OFL.txt',
  'playground/diagram-font.mjs',
  'playground/diagram-font.generated.mjs',
  'reference-assets/fonts/INTER-OFL.txt',
  'reference-assets/fonts/inter-latin.woff2',
  'reference-assets/icons/names.json',
  'schemas/presentation.schema.json',
  'scripts/author-context.mjs',
  'scripts/sync-contract.mjs',
  'specifications/JSON_CONTRACT.md',
  'studio/deck-file.mjs',
  'studio/preview-html.mjs',
  'studio/read-sized-file.mjs',
  'templates/registry.json',
]);

for (const [directory, extension] of [['rendering-engine', '.mjs'], ['examples/json', '.json']]) {
  for (const entry of await readdir(join(source, directory), { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(extension)) files.add(directory + '/' + entry.name);
  }
}
const templates = JSON.parse(await readFile(join(source, 'templates/registry.json'), 'utf8'));
for (const template of templates) {
  for (const path of [template.source, template.reference]) {
    if (typeof path !== 'string' || !path.startsWith('examples/') ||
        path.includes('\\') || path.split('/').some(part => ['', '.', '..'].includes(part))) {
      throw new Error('Expected a relative example path in the template registry: ' + path);
    }
    files.add(path);
  }
}

const existing = new Set();
async function inventory(relative = '') {
  const directory = join(destination, relative);
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) await inventory(path);
    else if (entry.isFile()) existing.add(path);
    else throw new Error('Expected a regular file or directory in the generated bundle: ' + path);
  }
}
const root = await lstat(destination).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return undefined;
});
if (root) {
  if (!root.isDirectory()) throw new Error('The generated vendor path must be a directory.');
  await inventory();
}

// Read all inputs before publishing changes. Publish each file by rename so an
// active Claude process always sees a complete file.
const updates = new Map();
for (const path of [...files].sort()) {
  const input = await readFile(join(source, path));
  if (existing.delete(path) && (await readFile(join(destination, path))).equals(input)) continue;
  updates.set(path, input);
}

if (checking && (updates.size || existing.size)) {
  const path = updates.keys().next().value ?? existing.values().next().value;
  throw new Error('Plugin bundle is stale at ' + path + '. Run npm run prepare:plugin.');
}
if (updates.size) {
  const staging = await mkdtemp(join(source, 'claude-code/.prepare-'));
  try {
    const temporary = join(staging, 'file');
    for (const [path, input] of updates) {
      const output = join(destination, path);
      await mkdir(dirname(output), { recursive: true });
      await writeFile(temporary, input);
      await rename(temporary, output);
    }
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
for (const obsolete of existing) {
  await unlink(join(destination, obsolete)).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
}

console.log(`Plugin bundle ${checking ? 'matches' : 'prepared from'} ${files.size} canonical files.`);
