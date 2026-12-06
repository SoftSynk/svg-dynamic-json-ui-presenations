import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { lstat, mkdtemp, mkdir, readFile, readdir, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { parsePresentation, renderNormalized } from '../plugin/runtime/vendor/rendering-engine/index.mjs';
import { compactProgressCover, composeProgress } from '../plugin/runtime/progress.mjs';

const runtime = fileURLToPath(new URL('../plugin/runtime/cli.mjs', import.meta.url));
const example = new URL('../plugin/runtime/vendor/examples/json/deck.json', import.meta.url);

async function workspace(t) {
  const path = await realpath(await mkdtemp(join(tmpdir(), 'claude-visual-test-')));
  t.after(() => rm(path, { recursive: true, force: true }));
  return path;
}

function invoke(command, path, { argument, input } = {}) {
  const execution = spawnSync(process.execPath, [runtime, command, path, ...(argument === undefined ? [] : [argument])], {
    encoding: 'utf8', input, timeout: 10_000,
  });
  assert.ifError(execution.error);
  assert.equal(execution.stderr, '');
  const result = JSON.parse(execution.stdout);
  assert.equal(execution.status, result.ok ? 0 : 1);
  return result;
}

test('model-free demo publishes accessible progress and restores the same card', async t => {
  const root = await workspace(t);
  const result = invoke('demo', root);
  assert.equal(result.ok, true);
  assert.match(result.id, /^[a-f0-9]{32}$/u);
  assert.equal(result.title, 'Session progress');
  assert.equal(result.slideCount, 1);
  assert.equal(result.width, 560);
  assert.ok(result.height < 500);
  assert.match(result.svg, /^<svg\b/u);
  assert.match(result.alt, /Next action.*Unverified · Browser error state.*Done · Request validation.*Evidence · Illustrative run/u);
  assert.doesNotMatch(result.svg, /<script\b/u);
  assert.equal(dirname(result.previewPath), join(root, '.claude', 'presentations', result.id));
  assert.equal(await readFile(join(dirname(dirname(result.previewPath)), '.gitignore'), 'utf8'), '*\n');
  const source = parsePresentation(await readFile(result.sourcePath, 'utf8'));
  assert.equal(source.slides[0].id, 'progress');
  const html = await readFile(result.previewPath, 'utf8');
  assert.match(html, /Content-Security-Policy/u);
  assert.match(html, /<h1 class="visually-hidden">Session progress<\/h1>/u);
  assert.match(html, /<details><summary>Slide transcript/u);
  assert.doesNotMatch(html, /<script\b/u);
  assert.deepEqual(invoke('load', root, { argument: result.id }), result);
  const other = await workspace(t);
  assert.equal(invoke('load', other, { argument: result.id }).ok, false);
  await writeFile(result.previewPath, html + '<script>alert(1)</script>');
  assert.equal(invoke('load', root, { argument: result.id }).ok, false);
});

test('progress accepts multiline UTF-8 input, prioritizes blockers, and keeps data inert', async t => {
  const root = await workspace(t);
  const input = {
    title: 'Rollout <script>bad</script>',
    summary: 'One step\nrequires access.',
    next: 'Ask the deployment owner.',
    items: [
      { status: 'done', label: 'API route', evidence: 'Suite · 8/8' },
      { status: 'blocked', label: 'Deployment', detail: 'Permission missing.' },
    ],
  };
  const result = invoke('progress', root, { input: JSON.stringify(input, null, 2) });
  assert.equal(result.ok, true);
  assert.match(result.alt, /One step requires access.*Blocked.*Suite · 8\/8/u);
  assert.match(result.svg, /&lt;script&gt;bad&lt;\/script&gt;/u);
  assert.doesNotMatch(await readFile(result.previewPath, 'utf8'), /<script\b/u);
});

test('an oversized progress card keeps its decision and blocker at maximum CJK field lengths', async t => {
  const root = await workspace(t);
  const next = '行'.repeat(160);
  const items = ['done', 'pending', 'in_progress', 'blocked', 'unverified'].map((status, i) => ({
    label: String(i) + '作'.repeat(63), status, detail: '詳'.repeat(140), evidence: '証'.repeat(120),
  }));
  const input = { title: '題'.repeat(72), summary: '要'.repeat(180), next, items };
  const result = invoke('progress', root, { input: JSON.stringify(input) });
  assert.equal(result.ok, true);
  const full = parsePresentation(await readFile(result.sourcePath, 'utf8'));
  assert.ok(renderNormalized(full, { width: result.width }).height > 900);
  assert.ok(result.height <= 900);
  assert.ok(result.alt.includes(next));
  assert.ok(result.alt.includes(`Blocked · ${items[3].label}`));
  assert.match(result.svg, /Evidence ·/u);
  assert.match(result.svg, /Showing 1 of 5 outcomes/u);
  assert.equal(full.slides[0].root.children.at(-1).props.items.length, 5);
  // A fresh result also carries the inline widget fragment; a reload never does.
  const { widget, ...saved } = result;
  assert.equal(typeof widget, 'string');
  assert.deepEqual(invoke('load', root, { argument: result.id }), saved);
});

test('only a single complete progress layout is eligible for a progress-specific cover', () => {
  const deck = composeProgress({ title: 'Release', summary: 'One check remains.', items: [{ status: 'pending', label: 'Review' }] });
  const normalized = source => parsePresentation(JSON.stringify(source));
  assert.ok(compactProgressCover(normalized(deck)));
  const nodes = deck.slides[0].root.children;
  nodes.splice(1, 0, { id: 'context', type: 'text', props: { text: 'Additional material.' } });
  assert.equal(compactProgressCover(normalized(deck)), undefined);
  nodes.splice(1, 1);
  nodes[1].props.items = ['General observation'];
  assert.equal(compactProgressCover(normalized(deck)), undefined);
});

test('invalid or unsupported progress creates no artifact directory', async t => {
  const root = await workspace(t);
  const input = {
    title: 'Rollout',
    summary: 'A short summary.',
    items: [{ label: 'Verification', status: 'done' }],
  };
  assert.match(invoke('progress', root, { input: JSON.stringify(input) }).error, /items\/0\/evidence/u);
  assert.match(invoke('progress', root, { input: '{ invalid' }).error, /JSON object/u);
  input.items[0].status = 'green';
  assert.match(invoke('progress', root, { input: JSON.stringify(input) }).error, /items\/0\/status/u);
  input.items[0].status = ' unverified ';
  assert.match(invoke('progress', root, { input: JSON.stringify(input) }).error, /items\/0\/status/u);
  input.items[0].status = 'unverified';
  input.summary = ' '.repeat(180) + 'x';
  assert.match(invoke('progress', root, { input: JSON.stringify(input) }).error, /summary.*180/u);
  input.summary = 'A short summary.';
  input.items[0].priority = 42;
  assert.match(invoke('progress', root, { input: JSON.stringify(input) }).error, /unsupported field/u);
  assert.deepEqual(await readdir(root), []);
});

test('canonical deck stdin preserves the exact JSON and exposes every slide', async t => {
  const root = await workspace(t);
  const input = await readFile(example, 'utf8');
  const result = invoke('deck', root, { input });
  assert.equal(result.ok, true);
  assert.equal(result.slideCount, parsePresentation(input).slides.length);
  assert.equal(await readFile(result.sourcePath, 'utf8'), input);
  const html = await readFile(result.previewPath, 'utf8');
  assert.match(html, /<nav aria-label="Slides">/u);
  assert.equal([...html.matchAll(/<section id="slide-/gu)].length, result.slideCount);
  assert.match(html, /class="medium"><svg[^>]+width="560"/u);
  assert.match(html, /class="narrow"><svg[^>]+width="360"/u);
  const encoded = html.match(/href="data:application\/json;base64,([^"]+)"/u)[1];
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), input);
});

test('offline controls and slide artwork share the validated deck colors', async t => {
  const root = await workspace(t);
  const deck = JSON.parse(await readFile(example, 'utf8'));
  deck.theme = 'dark';
  deck.tokens = { surface: '#121535', text: '#f1f4fd', info: '#c4b5fd' };
  const result = invoke('deck', root, { input: JSON.stringify(deck) });
  assert.equal(result.ok, true);
  const html = await readFile(result.previewPath, 'utf8');
  assert.match(html, /--surface:#121535/u);
  assert.match(html, /--text:#f1f4fd/u);
  assert.match(html, /--info:#c4b5fd/u);
  assert.match(result.svg, /#f1f4fd/u);
});

test('a fixed artboard scales one copy of the SVG at every preview width', async t => {
  const root = await workspace(t);
  const source = new URL('../plugin/runtime/vendor/examples/json/component-diagram.json', import.meta.url);
  const deck = JSON.parse(await readFile(source, 'utf8'));
  deck.slides[0].root.props.fullBleed = true;
  const result = invoke('deck', root, { input: JSON.stringify(deck) });
  assert.equal(result.ok, true);
  const html = await readFile(result.previewPath, 'utf8');
  assert.equal([...html.matchAll(/<svg\b/gu)].length, 1);
  assert.match(result.svg, /width="560"/u);
});

test('an oversized cover still publishes the complete offline preview', async t => {
  const root = await workspace(t);
  const input = JSON.stringify({
    version: '1.0',
    title: 'Large review',
    slides: [{
      id: 'one',
      root: { type: 'diagram', id: 'layout', props: {
        fullBleed: true, width: 560, height: 560,
        elements: Array.from({ length: 57 }, (_, i) => ({
          type: 'text', x: 10, y: 9 + 9 * i, size: 7, text: '&'.repeat(470), textLength: 500,
        })),
      } },
    }],
  });
  const original = renderNormalized(parsePresentation(input), { width: 560 });
  assert.equal(original.height, 560);
  assert.ok(original.svg.length > 131_072);
  const result = invoke('deck', root, { input });
  assert.equal(result.ok, true);
  assert.ok(result.svg.length < 5000 && result.height < 360);
  assert.match(result.alt, /Large review.*Open presentation to read the full slide/u);
  assert.ok((await lstat(result.previewPath)).size > 131_072);
  assert.deepEqual(invoke('load', root, { argument: result.id }), result);
});

test('a tall cover gets a readable excerpt while its full slide and source stay accessible', async t => {
  const root = await workspace(t);
  const input = JSON.stringify({
    version: '1.0', title: 'Implementation review', theme: 'dark',
    slides: [
      { id: 'review', title: 'Check results', root: {
        type: 'stack', id: 'notes', props: {},
        children: Array.from({ length: 24 }, (_, i) => ({
          type: 'text', id: `note${i}`, props: { text: i === 0 ? 'Unicode 🧪'.repeat(40) : `Item ${i} completed as planned during the verification of the latest changes.` },
        })),
      } },
      { id: 'next', root: { type: 'text', id: 'follow-up', props: { text: 'Next actions' } } },
    ],
  });
  const original = renderNormalized(parsePresentation(input), { width: 560 });
  assert.ok(original.height > 900 && original.svg.length < 131_072);
  const result = invoke('deck', root, { input });
  assert.equal(result.ok, true);
  assert.ok(result.height < 350);
  assert.match(result.alt, /^Check results Unicode 🧪.*… Open presentation to read all 2 slides\./u);
  assert.doesNotMatch(result.svg, /Item 23/u);
  assert.match(await readFile(result.previewPath, 'utf8'), /Item 23/u);
  assert.equal(await readFile(result.sourcePath, 'utf8'), input);
});

test('deck-file and storage stay within direct workspace paths', { skip: process.platform === 'win32' }, async t => {
  const root = await workspace(t);
  const outside = await workspace(t);
  const source = await readFile(example, 'utf8');
  const outsideFile = join(outside, 'deck.json');
  await writeFile(join(root, 'deck.json'), source);
  await writeFile(outsideFile, source);
  await symlink(outsideFile, join(root, 'link.json'));
  assert.equal(invoke('deck-file', root, { argument: outsideFile }).ok, false);
  assert.equal(invoke('deck-file', root, { argument: 'link.json' }).ok, false);
  const saved = invoke('deck-file', root, { argument: 'deck.json' });
  assert.equal(saved.ok, true);
  await rm(saved.sourcePath);
  await symlink(outsideFile, saved.sourcePath);
  assert.match(invoke('load', root, { argument: saved.id }).error, /non-symlink file/u);
  await rm(saved.sourcePath);
  await writeFile(saved.sourcePath, source);
  const outsidePreview = join(outside, 'preview.html');
  await writeFile(outsidePreview, await readFile(saved.previewPath));
  await rm(saved.previewPath);
  await symlink(outsidePreview, saved.previewPath);
  assert.match(invoke('load', root, { argument: saved.id }).error, /non-symlink file/u);
  const target = await workspace(t);
  await mkdir(join(target, 'external'));
  await symlink(join(target, 'external'), join(target, '.claude'));
  assert.match(invoke('demo', target).error, /non-symlink directories/u);
  assert.deepEqual(await readdir(join(target, 'external')), []);
});

const askInput = {
  question: 'Which sort order should the list open with?',
  progress: 'Question 2 of 4',
  context: 'Teams scroll past finished work to find what is due next.',
  options: [
    { label: 'Newest first', description: 'No change.' },
    { label: 'Due date first', description: 'Shows what needs attention next.', recommended: true },
  ],
  why: 'It answers what people ask when they open the list.',
  sketch: [
    { caption: 'Today', rows: [{ kind: 'heading', text: 'Tasks' }, { kind: 'pill', text: 'Slow to scan', tone: 'warning' }] },
    { caption: 'Proposed', rows: [{ kind: 'button', text: 'Sort: due date' }, { kind: 'note', text: 'Overdue items are marked.', tone: 'info' }] },
  ],
};

test('a question publishes a card, a deck and an inline fragment, and a reload restores the card without the fragment', async t => {
  const root = await workspace(t);
  const result = invoke('question', root, { input: JSON.stringify(askInput) });
  assert.equal(result.ok, true);
  assert.match(result.id, /^[a-f0-9]{32}$/u);
  assert.equal(result.title, askInput.question);
  assert.equal(result.slideCount, 1);
  assert.match(result.svg, /^<svg\b/u);
  assert.match(result.alt, /Recommended · Due date first.*Alternative · Newest first.*Why recommended/u);
  assert.match(result.widget, /^<h2 class="sr-only">Question 2 of 4: Which sort order/u);
  assert.ok(!result.widget.includes('\n'));
  assert.deepEqual(result.widget.match(/sendPrompt\(&#39;[^)]*&#39;\)/gu), [
    'sendPrompt(&#39;Due date first&#39;)', 'sendPrompt(&#39;Newest first&#39;)',
  ]);
  const doc = parsePresentation(await readFile(result.sourcePath, 'utf8'));
  assert.equal(doc.slides[0].subtitle, 'Question 2 of 4');
  assert.match(await readFile(result.previewPath, 'utf8'), /Why recommended/u);
  const { widget, ...saved } = result;
  assert.equal(typeof widget, 'string');
  assert.deepEqual(invoke('load', root, { argument: result.id }), saved);
});

test('a question without a sketch or optional fields still publishes', async t => {
  const root = await workspace(t);
  const { sketch, progress, context, ...minimal } = askInput;
  const result = invoke('question', root, { input: JSON.stringify(minimal) });
  assert.equal(result.ok, true);
  assert.ok(!result.widget.includes('Proposed'));
  assert.equal(parsePresentation(await readFile(result.sourcePath, 'utf8')).slides[0].subtitle, undefined);
});

test('an invalid question names the bad path and creates no artifact directory', async t => {
  const root = await workspace(t);
  const bad = (change, pattern) => assert.match(invoke('question', root, { input: JSON.stringify({ ...askInput, ...change }) }).error, pattern);
  bad({ options: [askInput.options[0]] }, /\$\/options: include 2 to 4 entries/u);
  bad({ options: askInput.options.map(option => ({ ...option, recommended: true })) }, /at most one option/u);
  bad({ why: '' }, /\$\/why: enter 1 to 240 characters/u);
  bad({ colour: 'blue' }, /unsupported field/u);
  assert.match(invoke('question', root, { input: '{ invalid' }).error, /Question input must be a valid JSON object/u);
  assert.deepEqual(await readdir(root), []);
});

test('only progress and question results carry a fragment', async t => {
  const root = await workspace(t);
  assert.equal('widget' in invoke('demo', root), false);
  assert.equal('widget' in invoke('deck', root, { input: await readFile(example, 'utf8') }), false);
  const progress = invoke('progress', root, { input: JSON.stringify({
    title: 'Rollout', summary: 'One check is outstanding.', items: [{ label: 'Browser check', status: 'unverified' }],
  }) });
  assert.match(progress.widget, /^<h2 class="sr-only">Rollout\. One check is outstanding\./u);
  assert.match(progress.widget, />Unverified</u);
});
