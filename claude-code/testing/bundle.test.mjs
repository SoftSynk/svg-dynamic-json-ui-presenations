import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('a clean plugin build includes template assets and removes retired sources', async t => {
  const project = await mkdtemp(join(tmpdir(), 'presentation-bundle-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  const integration = join(project, 'claude-code');
  const snapshot = join(integration, 'plugin/runtime/vendor');
  // Use the small, standalone copy of the canonical contract as a clean checkout.
  await cp(new URL('../plugin/runtime/vendor/', import.meta.url), project, { recursive: true });
  await mkdir(integration);
  await cp(new URL('../prepare-plugin.mjs', import.meta.url), join(integration, 'prepare-plugin.mjs'));
  const run = (...args) => spawnSync(process.execPath, ['prepare-plugin.mjs', ...args], {
    cwd: integration, encoding: 'utf8',
  });
  assert.equal(run('--check').status, 1);
  const build = run();
  assert.equal(build.status, 0, build.stderr);
  assert.equal(run('--check').status, 0);
  const registry = JSON.parse(await readFile(join(snapshot, 'templates/registry.json')));
  const lookup = (...args) => spawnSync(process.execPath, [join(snapshot, 'scripts/author-context.mjs'), ...args], {
    cwd: integration, encoding: 'utf8',
  });
  const overview = JSON.parse(lookup().stdout);
  assert.equal(overview.document.definitions, undefined);
  assert.equal(Object.keys(overview.templates).length, registry.length);
  const selected = JSON.parse(lookup('stack', 'text').stdout);
  const components = JSON.parse(await readFile(join(snapshot, 'components/registry.json')));
  const schema = JSON.parse(await readFile(join(snapshot, 'schemas/presentation.schema.json')));
  assert.deepEqual(Object.keys(selected.components), ['stack', 'text']);
  for (const [name, { node, defaults, exampleProps }] of Object.entries(selected.components)) {
    assert.deepEqual(node, schema.definitions.node.oneOf.find(branch => branch.properties.type.const === name));
    assert.deepEqual(defaults, components[name].defaults);
    assert.deepEqual(exampleProps, components[name].exampleProps);
  }
  assert.deepEqual(JSON.parse(lookup('--definition', 'diagramCheck').stdout).diagramCheck, schema.definitions.diagramCheck);
  assert.equal(lookup('--definition', 'node').status, 1);
  assert.equal(lookup('toString').status, 1);
  const template = registry.find(({ id }) => id === 'app-screen-patterns');
  assert.ok(template, 'The app screen example is registered');
  assert.equal(overview.templates[template.source], template.title);
  const document = JSON.parse(await readFile(join(snapshot, template.source)));
  const complete = lookup('--template', template.id);
  assert.equal(complete.status, 0, complete.stderr);
  assert.deepEqual(JSON.parse(complete.stdout), document);
  for (const id of ['catalogue', 'layout-comparison']) {
    const slide = document.slides.find(item => item.id === id);
    assert.ok(slide);
    const single = lookup('--template', template.id, id);
    assert.equal(single.status, 0, single.stderr);
    assert.deepEqual(JSON.parse(single.stdout), { ...document, slides: [slide] });
  }
  for (const [args, error] of [
    [['--template'], /Usage:.*--template ID/u],
    [['--template', template.id, 'catalogue', 'extra'], /Usage:/u],
    [['--template', template.source], /Unknown template/u],
    [['--template', template.id, 'missing'], /Available slides: catalogue, layout-comparison/u],
  ]) {
    const invalid = lookup(...args);
    assert.equal(invalid.status, 1);
    assert.equal(invalid.stdout, '');
    assert.match(invalid.stderr, error);
  }
  for (const { source, reference } of registry) {
    for (const path of [source, reference]) {
      assert.deepEqual(await readFile(join(snapshot, path)), await readFile(join(project, path)));
    }
  }
  const examples = join(snapshot, 'examples/json');
  await writeFile(join(examples, 'retired.json'), '{}');
  assert.match(run('--check').stderr, /retired\.json/u);
  await writeFile(join(snapshot, 'PRESENTATION_AGENT.md'), 'old prompt');
  const repair = run();
  assert.equal(repair.status, 0, repair.stderr);
  assert.equal((await readdir(examples)).includes('retired.json'), false);
  assert.equal(run('--check').status, 0);
});
