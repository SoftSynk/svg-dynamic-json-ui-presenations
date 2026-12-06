import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, copyFile, mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../', import.meta.url));

async function temporaryProject(t) {
  const dir = await mkdtemp(join(tmpdir(), 'svg-fixture-check-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'scripts'));
  return dir;
}

function run(dir, script, ...args) {
  return spawnSync(process.execPath, ['scripts/' + script, ...args], { cwd: dir, encoding: 'utf8' });
}

test('fixture generation and checking derive their inventory from source slides', async t => {
  const dir = await temporaryProject(t);
  await copyFile(join(project, 'scripts/generate-fixtures.mjs'), join(dir, 'scripts/generate-fixtures.mjs'));
  await symlink(join(project, 'rendering-engine'), join(dir, 'rendering-engine'), 'dir');
  await mkdir(join(dir, 'templates'));
  await mkdir(join(dir, 'examples/json'), { recursive: true });
  await writeFile(join(dir, 'templates/registry.json'), '[]');
  const source = join(dir, 'examples/json/demo.json');
  const indexPath = join(dir, 'examples/fixture-index.json');
  const svg = name => join(dir, 'examples/svg', name);
  const slide = id => ({ id, root: { id: 'node' + id, type: 'text', props: { text: id } } });
  const deck = { version: '1.0', title: 'Test', slides: [slide('one'), slide('two')] };
  await writeFile(source, JSON.stringify(deck));
  const generate = (...args) => run(dir, 'generate-fixtures.mjs', ...args);
  const success = result => assert.equal(result.status, 0, result.stderr);
  success(generate());
  success(generate('--check'));
  const originalIndex = JSON.parse(await readFile(indexPath, 'utf8'));
  assert.equal(originalIndex.length, 6);

  // Every target stays inside the disposable project for these ownership checks.
  for (const [path, type, message] of [
    [indexPath, 'file', /regular fixture index file/],
    [join(dir, 'examples/svg'), 'dir', /direct SVG fixture directory/],
    [join(dir, 'examples'), 'dir', /direct examples directory/],
  ]) {
    const target = path + '-original';
    await rename(path, target);
    await symlink(target, path, type);
    assert.match(generate().stderr, message);
    assert.match(generate('--check').stderr, message);
    await rm(path);
    await rename(target, path);
  }
  success(generate('--check'));

  const narrow = svg('demo--s1--360--light.svg');
  const original = await readFile(narrow);
  await rm(narrow);
  await writeFile(indexPath, JSON.stringify(originalIndex.filter(f => !f.svg.endsWith('s1--360--light.svg')), null, 2) + '\n');
  assert.match(generate('--check').stderr, /Missing SVG fixtures/);
  await writeFile(narrow, 'unindexed user work');
  assert.match(generate().stderr, /Refusing to overwrite unowned SVG/);
  assert.equal(await readFile(narrow, 'utf8'), 'unindexed user work');
  await rm(narrow);
  success(generate());
  assert.deepEqual(await readFile(narrow), original);

  await writeFile(narrow, 'modified generated artwork');
  assert.match(generate('--check').stderr, /SVG fixture differs/);
  success(generate());

  deck.slides.pop();
  const foreign = svg('notes.svg');
  await writeFile(foreign, 'user work');
  await writeFile(source, JSON.stringify(deck));
  assert.match(generate().stderr, /Unexpected SVG fixture/);
  assert.equal(await readFile(foreign, 'utf8'), 'user work');
  assert.deepEqual(JSON.parse(await readFile(indexPath, 'utf8')), originalIndex);
  await rm(foreign);

  // A failing new slide must not retire any previously published artwork.
  await writeFile(source, JSON.stringify({ ...deck, slides: [slide('one'), { id: 'bad' }] }));
  assert.notEqual(generate().status, 0);
  assert.equal(JSON.parse(await readFile(indexPath, 'utf8')).length, 6);
  await readFile(svg('demo--s2--840--light.svg'));
  await writeFile(source, JSON.stringify(deck));
  success(generate());
  assert.equal(JSON.parse(await readFile(indexPath, 'utf8')).length, 3);
  await assert.rejects(readFile(svg('demo--s2--840--light.svg')), { code: 'ENOENT' });
  success(generate('--check'));
});

test('contract audit catches an icon omitted from a single component property', async t => {
  const dir = await temporaryProject(t);
  await copyFile(join(project, 'scripts/check-contract.mjs'), join(dir, 'scripts/check-contract.mjs'));
  await cp(join(project, 'rendering-engine'), join(dir, 'rendering-engine'), { recursive: true });
  await mkdir(join(dir, 'studio'));
  await copyFile(join(project, 'studio/catalog.mjs'), join(dir, 'studio/catalog.mjs'));
  const generated = join(dir, 'rendering-engine/contract.generated.mjs');
  const contents = await readFile(generated, 'utf8');
  await writeFile(generated, contents + '\ncontracts.card.propsSchema.properties.icon.enum.pop();\n');
  const result = run(dir, 'check-contract.mjs');
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Icon allowlist drift: card\.icon/);
});
