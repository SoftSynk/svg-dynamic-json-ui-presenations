import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { limits } from '../rendering-engine/index.mjs';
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

test('standalone export accepts the byte limit and keeps its output on oversized or invalid UTF-8 input', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'presentation-limit-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = join(directory, 'input.json');
  const output = join(directory, 'deck.html');
  const script = fileURLToPath(new URL('../scripts/present.mjs', import.meta.url));
  const document = '{"version":"1.0","title":"Size","slides":[{"id":"s","root":{"id":"t","type":"text","props":{"text":"hi"}}}]}';
  const run = () => spawnSync(process.execPath, [script, source, output], { encoding: 'utf8' });
  await writeFile(source, document.padEnd(limits.bytes));
  const accepted = run();
  assert.equal(accepted.status, 0, accepted.stderr);
  const before = await readFile(output);
  for (const invalid of [document.padEnd(limits.bytes + 1), Buffer.from([0xff])]) {
    await writeFile(source, invalid);
    assert.notEqual(run().status, 0);
    assert.deepEqual(await readFile(output), before);
  }
});
