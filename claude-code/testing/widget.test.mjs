import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import vm from 'node:vm';
import { parsePresentation, renderNormalized } from '../plugin/runtime/vendor/rendering-engine/index.mjs';
import { progressDeck, readProgress } from '../plugin/runtime/progress.mjs';
import { questionDeck, readQuestion } from '../plugin/runtime/question.mjs';
import { progressFragment, questionFragment } from '../plugin/runtime/widget.mjs';

// The host widget's colour variables. A new one needs a deliberate edit here.
const hostVariables = new Set([
  '--bg-accent', '--bg-danger', '--bg-neutral', '--bg-success', '--bg-warning',
  '--border', '--border-accent', '--border-danger', '--border-success', '--border-warning',
  '--radius', '--surface-2',
  '--text-accent', '--text-danger', '--text-secondary', '--text-success', '--text-warning',
]);

const options = [
  { label: 'Due date first', description: 'Shows what needs attention next.' },
  { label: 'Newest first', description: 'No change.', recommended: true },
  { label: 'Alphabetical', description: 'Easy to scan for a known name.' },
];

const base = { question: 'Which sort order should the list open with?', options, why: 'It answers what people ask first.' };

const sketch = [
  { caption: 'Today', rows: [
    { kind: 'heading', text: 'Tasks' }, { kind: 'text', text: 'Newest first.' },
    { kind: 'pill', text: 'Slow to scan', tone: 'warning' },
  ] },
  { caption: 'Proposed', rows: [
    { kind: 'heading', text: 'Tasks' }, { kind: 'button', text: 'Sort: due date' },
    { kind: 'note', text: 'Overdue items are marked.', tone: 'info' }, { kind: 'pill', text: 'Faster', tone: 'success' },
  ] },
  { caption: 'Mobile', rows: [{ kind: 'text', text: 'Same order on a phone.' }] },
];

const longRow = text => ({ kind: 'text', text });
const maximum = {
  question: 'q'.repeat(160),
  progress: 'p'.repeat(40),
  context: 'c'.repeat(400),
  options: [1, 2, 3, 4].map(n => ({ label: String(n).repeat(64), description: String(n).repeat(200) })),
  why: 'w'.repeat(240),
  sketch: [1, 2, 3].map(n => ({ caption: String(n).repeat(48), rows: Array.from({ length: 6 }, () => longRow('r'.repeat(100))) })),
};

function assertFragmentRules(html) {
  assert.ok(html.startsWith('<h2 class="sr-only">'), 'starts with the screen-reader summary');
  assert.ok(!html.includes('\n'), 'one line');
  for (const forbidden of ['<!--', '/*', '<html', '<head', '<body', '<script', '<!doctype', '<style', 'javascript:']) {
    assert.ok(!html.toLowerCase().includes(forbidden), forbidden);
  }
  assert.ok(!/(?<!&)#[\da-f]{3,8}\b/iu.test(html), 'colours come from host variables, not hex');
  assert.ok(!/\b(?:rgb|hsl)a?\(/iu.test(html), 'colours come from host variables, not functions');
  for (const [, name] of html.matchAll(/var\((--[\w-]+)\)/gu)) assert.ok(hostVariables.has(name), name);
  for (const [, weight] of html.matchAll(/font-weight:\s*(\w+)/gu)) assert.ok(['400', '500'].includes(weight), weight);
  const sizes = [...html.matchAll(/font-size:\s*(\d+)px/gu)].map(match => Number(match[1]));
  assert.ok(sizes.length > 0 && Math.min(...sizes) >= 11, `smallest font ${Math.min(...sizes)}px`);
  assert.ok(!/background:\s*(?:white|black|#)/iu.test(html), 'no solid page background');
  const handlers = [...html.matchAll(/\bon\w+="([^"]*)"/gu)].map(match => match[1]);
  for (const handler of handlers) assert.match(handler, /^sendPrompt\(&#39;.*&#39;\)$/u, handler);
  assert.equal(handlers.length, (html.match(/<button\b/gu) ?? []).length, 'every button answers');
}

function answers(html) {
  return [...html.matchAll(/\bonclick="([^"]*)"/gu)].map(([, attribute]) => {
    const source = attribute.replace(/&#(\d+);/gu, (_, code) => String.fromCodePoint(Number(code)));
    const sent = [];
    vm.runInNewContext(source, { sendPrompt: text => sent.push(text) });
    assert.equal(sent.length, 1);
    return sent[0];
  });
}

function assertDeckRenders(deck) {
  const source = JSON.stringify(deck);
  const doc = parsePresentation(source);
  for (const width of [840, 360]) {
    const art = renderNormalized(doc, { slideIndex: 0, width });
    assert.match(art.svg, /^<svg\b/u);
    assert.ok(art.height > 0);
  }
}

test('a question puts the recommended option first, or the first option by default', () => {
  const marked = readQuestion(base);
  assert.deepEqual(marked.options.map(o => o.label), ['Newest first', 'Due date first', 'Alphabetical']);
  assert.equal(marked.options[0].recommended, true);
  assert.ok(marked.options.slice(1).every(o => !('recommended' in o)));
  const plain = readQuestion({ ...base, options: options.map(({ label, description }) => ({ label, description })) });
  assert.equal(plain.options[0].label, 'Due date first');
  assert.equal(plain.options[0].recommended, true);
});

test('a question rejects what the tool contract does not allow', () => {
  const bad = (input, pattern) => assert.throws(() => readQuestion(input), pattern);
  bad({ ...base, options: options.map(o => ({ ...o, recommended: true })) }, /mark at most one option/u);
  bad({ ...base, options: options.slice(0, 1) }, /\$\/options: include 2 to 4 entries/u);
  bad({ ...base, options: [...options, ...options] }, /\$\/options: include 2 to 4 entries/u);
  bad({ ...base, extra: 1 }, /unsupported field/u);
  bad({ ...base, question: 'q'.repeat(161) }, /\$\/question: enter 1 to 160 characters/u);
  bad({ ...base, why: '   ' }, /\$\/why: enter 1 to 240 characters/u);
  bad({ options, why: 'x' }, /\$\/question: required/u);
  bad({ ...base, sketch: [] }, /\$\/sketch: include 1 to 3 entries/u);
  bad({ ...base, sketch: [...sketch, ...sketch] }, /\$\/sketch: include 1 to 3 entries/u);
  bad({ ...base, sketch: [{ caption: 'A', rows: [{ kind: 'video', text: 'x' }] }] }, /\$\/sketch\/0\/rows\/0\/kind: expected heading, text, pill, button, note/u);
  bad({ ...base, sketch: [{ caption: 'A', rows: [{ kind: 'heading', text: 'x', tone: 'info' }] }] },
    /\$\/sketch\/0\/rows\/0\/tone: only pill and note rows take a tone/u);
  bad({ ...base, sketch: [{ caption: 'A', rows: [{ kind: 'pill', text: 'x', tone: 'purple' }] }] }, /tone: expected neutral, success/u);
  bad(null, /expected an object/u);
});

test('a question deck validates and renders at 840 and 360 for every sketch size and at the maximum', () => {
  for (const input of [
    base, { ...base, progress: 'Question 1 of 4', context: 'Teams scroll past finished work.' },
    { ...base, sketch: sketch.slice(0, 1) }, { ...base, sketch: sketch.slice(0, 2) }, { ...base, sketch }, maximum,
  ]) assertDeckRenders(questionDeck(readQuestion(input)));
});

test('a progress deck validates and renders at 840 and 360', () => {
  const progress = readProgress({
    title: 'Import work', summary: 'The import works; large files need a check.',
    items: [
      { label: 'Small files', status: 'done', detail: 'All samples import.', evidence: '20 sample files' },
      { label: 'Large files', status: 'unverified' },
      { label: 'Resume after failure', status: 'blocked', detail: 'Waiting on the storage fix.' },
    ],
    next: 'Run the large-file import.',
  });
  assertDeckRenders(progressDeck(progress));
});

test('question fragments obey the host widget rules with and without a sketch, a progress label and at the maximum', () => {
  for (const input of [base, { ...base, progress: 'Question 2 of 4', context: 'Context.' }, { ...base, sketch }, { ...base, sketch: sketch.slice(0, 1) }, maximum]) {
    assertFragmentRules(questionFragment(readQuestion(input)));
  }
});

test('a question fragment leads with a summary, marks the recommended option and offers one button per option', () => {
  const html = questionFragment(readQuestion({ ...base, progress: 'Question 2 of 4', sketch }));
  const summary = html.match(/^<h2 class="sr-only">([^<]*)<\/h2>/u)[1];
  assert.match(summary, /Question 2 of 4: Which sort order should the list open with\? 3 options follow\. Recommended: Newest first\./u);
  assert.equal((html.match(/>Recommended</gu) ?? []).length, 1);
  assert.equal((html.match(/>Alternative</gu) ?? []).length, 2);
  assert.deepEqual(answers(html), ['Newest first', 'Due date first', 'Alphabetical']);
  assert.ok(html.indexOf('Recommended') < html.indexOf('Alternative'));
  assert.ok(html.includes('Proposed') && html.includes('Sort: due date'));
  assert.ok(!questionFragment(readQuestion(base)).includes('Proposed'));
});

test('an answer survives quotes, backslashes, markup, entities and unicode on its way through HTML and JavaScript', () => {
  const labels = [
    `It's "quoted"`, 'back\\slash', '<b>bold</b> & more', '&#39; &amp;', `'); alert(1); ('`, '日本語 café ✓', '\\\'', 'a</button><script>x</script>',
  ];
  const html = questionFragment(readQuestion({
    ...base,
    options: labels.slice(0, 4).map(label => ({ label, description: 'd' })),
  }));
  assertFragmentRules(html);
  assert.deepEqual(answers(html), labels.slice(0, 4));
  const more = questionFragment(readQuestion({ ...base, options: labels.slice(4, 8).map(label => ({ label, description: 'd' })) }));
  assertFragmentRules(more);
  assert.deepEqual(answers(more), labels.slice(4, 8));
  for (const text of [html, more]) assert.ok(!/<(?:b|script)>/u.test(text), 'markup is escaped');
});

test('progress fragments obey the host widget rules and carry every status in words', () => {
  const progress = readProgress({
    title: 'Import work', summary: 'The import works; large files need a check.',
    items: [
      { label: 'Small files', status: 'done', detail: 'All samples import.', evidence: '20 sample files' },
      { label: 'Large files', status: 'unverified' },
      { label: 'Resume after failure', status: 'blocked' },
      { label: 'Cleanup', status: 'in_progress' },
      { label: 'Docs', status: 'pending' },
    ],
    next: 'Run the large-file import.',
  });
  const html = progressFragment(progress);
  assertFragmentRules(html);
  for (const word of ['Done', 'Unverified', 'Blocked', 'In progress', 'Pending', 'Evidence · 20 sample files', 'Next action · Run the large-file import.']) {
    assert.ok(html.includes(word), word);
  }
  assert.ok(!html.includes('<button'));
  assertFragmentRules(progressFragment(readProgress({ title: 'T', summary: 'S', items: [{ label: 'L', status: 'done', evidence: 'ran' }] })));
});

test('the fragment stays under the hook limit at the maximum input', () => {
  assert.ok(questionFragment(readQuestion(maximum)).length < 32_768);
});
