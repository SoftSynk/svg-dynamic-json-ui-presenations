import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, open, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { limits } from '../rendering-engine/index.mjs';
import { renderDeckFile } from '../studio/deck-file.mjs';
import { readSizedFile } from '../studio/read-sized-file.mjs';

test('standalone export preserves a 17-slide source and keeps the playable file on validation failure', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'standalone-deck-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = join(directory, 'input.json');
  const output = join(directory, 'deck.html');
  const script = fileURLToPath(new URL('../scripts/present.mjs', import.meta.url));
  const run = () => spawnSync(process.execPath, [script, source, output], { cwd: directory, encoding: 'utf8' });
  const example = new URL('../examples/json/engineering-reference.json', import.meta.url);
  const deck = JSON.parse(await readFile(example, 'utf8'));
  deck.slides = deck.slides.slice(0, 17);
  const raw = JSON.stringify(deck) + '\n';
  await writeFile(source, raw);
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  const html = await readFile(output, 'utf8');
  assert.match(html, /<body data-start-in-presentation>/);
  assert.equal([...html.matchAll(/<section id="slide-\d+"/g)].length, 17);
  const download = html.match(/href="data:application\/json;base64,([^"]+)"/);
  assert.ok(download);
  assert.equal(Buffer.from(download[1], 'base64').toString('utf8'), raw);

  deck.slides.at(-1).root.type = 'unregistered';
  await writeFile(source, JSON.stringify(deck));
  const invalid = run();
  assert.notEqual(invalid.status, 0);
  assert.match(invalid.stderr, /slides\/16\/root\/type/);
  assert.equal(await readFile(output, 'utf8'), html);
});

test('standalone export refuses to replace the file behind a JSON symlink', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'presentation-alias-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const source = join(dir, 'source.json');
  const output = join(dir, 'deck.html');
  const original = await readFile(new URL('../examples/json/deck.json', import.meta.url));
  await writeFile(output, original);
  await symlink(output, source);
  const script = fileURLToPath(new URL('../scripts/present.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, source, output], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /different output/);
  assert.deepEqual(await readFile(source), original);
});

test('an opened source enforces the observed size, including concurrent appends and truncation', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'presentation-read-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = await open(join(dir, 'source.json'), 'w+');
  try {
    await file.writeFile('abc');
    const { size } = await file.stat();
    assert.equal((await readSizedFile(file, size, size)).toString(), 'abc');
    await assert.rejects(readSizedFile(file, size, size - 1), /exceeds/);
    await file.writeFile('d');
    await assert.rejects(readSizedFile(file, size, size), /changed/);
    await file.truncate(1);
    await assert.rejects(readSizedFile(file, size, size), /changed/);
  } finally {
    await file.close();
  }
});

test('a tall fixed artboard exports at its authored size without changing normal previews', () => {
  const diagram = (id, width, height) => ({
    id,
    root: {
      id: `${id}-diagram`,
      type: 'diagram',
      props: {
        width, height, fullBleed: true,
        elements: [{ type: 'text', text: 'Steps', x: 4, y: 12, size: 12 }],
      },
    },
  });
  const document = {
    version: '1.0',
    title: 'Walkthrough',
    slides: [
      diagram('tower', 64, 4096),
      diagram('landscape', 720, 480),
      { id: 'notes', root: { id: 'note', type: 'text', props: { text: 'Notes' } } },
    ],
  };
  const { opening, slides } = renderDeckFile(JSON.stringify(document));
  assert.deepEqual([opening.width, opening.height], [64, 4096]);
  assert.deepEqual([slides[0].wide.width, slides[0].wide.height], [64, 4096]);
  assert.deepEqual([slides[1].wide.width, slides[1].wide.height], [840, 560]);
  assert.deepEqual([slides[2].wide.width, slides[2].medium.width, slides[2].narrow.width], [840, 560, 360]);
});

test('standalone export accepts the byte limit and keeps its output on oversized or invalid UTF-8 input', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'presentation-limit-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = join(directory, 'input.json');
  const output = join(directory, 'deck.html');
  const script = fileURLToPath(new URL('../scripts/present.mjs', import.meta.url));
  const document = '{"version":"1.0","title":"Size","slides":[{"id":"s","root":{"id":"t","type":"text","props":{"text":"hi"}}}]}';
  const run = () => spawnSync(process.execPath, [script, source, output], { encoding: 'utf8' });
  const atByteLimit = '\uFEFF' + document.padEnd(limits.bytes - 3);
  await writeFile(source, atByteLimit);
  const accepted = run();
  assert.equal(accepted.status, 0, accepted.stderr);
  const before = await readFile(output);
  const download = before.toString('utf8').match(/href="data:application\/json;base64,([^"]+)"/);
  assert.ok(download);
  assert.deepEqual(Buffer.from(download[1], 'base64'), Buffer.from(atByteLimit));
  for (const invalid of [atByteLimit + ' ', Buffer.from([0xff])]) {
    await writeFile(source, invalid);
    assert.notEqual(run().status, 0);
    assert.deepEqual(await readFile(output), before);
  }
});
