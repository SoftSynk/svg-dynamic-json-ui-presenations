import assert from 'node:assert/strict';
import test from 'node:test';
import {expand} from '../../agent/expand.mjs';
import {compose} from '../../frontend/interactive/authoring.mjs';
import {parseHtml} from '../../frontend/interactive/profiles.mjs';
import {parsePresentation} from '../../rendering-engine/index.mjs';

test('HTML tuples and objects compose together while preserving explicit IDs and data', () => {
  const input = {title: 'Orders', blocks: [
    ['heading', 'Regional orders'],
    ['grid', [
      {id: 'block-1', type: 'text', data: {text: 'Your own copy'}},
      ['text', {text: 'March'}, 'Period'],
    ], 'Summary'],
  ]};
  const expected = [
    {id: 'block-2', type: 'heading', data: {text: 'Regional orders'}},
    {id: 'block-3', type: 'grid', title: 'Summary', children: [
      input.blocks[1][1][0],
      {id: 'block-4', type: 'text', data: {text: 'March'}, title: 'Period'},
    ]},
  ];
  const result = expand(input);
  assert.deepEqual(result, {mode: 'html', document: {title: 'Orders', blocks: expected}});
  assert.deepEqual(parseHtml(compose(result.document)).data.blocks, expected);
  assert.deepEqual(expand(result.document), result);
  assert.deepEqual(expand({mode: 'html', ...input}), result);
  assert.deepEqual(expand(input), result);
  assert.equal(input.blocks[1][1][1].length, 3);
});

test('JSON block lists keep a single root or add a stack for siblings', () => {
  const heading = ['text', {text: 'Regional orders', variant: 'heading'}];
  const row = ['row', [heading], {gap: 'compact'}];
  const publish = blocks => {
    const {mode, document} = expand({mode: 'json', title: 'Orders', blocks});
    assert.equal(mode, 'json');
    assert.equal(document.version, '1.0');
    assert.equal(document.slides[0].id, 'slide-1');
    return parsePresentation(JSON.stringify(document)).slides[0].root;
  };
  assert.equal(publish([heading]).type, 'text');
  const root = publish([heading, row]);
  assert.equal(root.type, 'stack');
  assert.equal(root.children[1].props.gap, 'compact');
  assert.equal(root.children[1].children[0].props.text, 'Regional orders');
});

test('JSON decks retain raw author data, bindings and slide options', () => {
  const input = {mode: 'json', title: 'Orders', theme: 'dark', data: {period: 'March'}, slides: [
    {id: 'node-1', aspect: '4:3', root: ['stack', [
      {id: 'slide-1', type: 'text', props: {text: 'Period'}, bind: {text: '/period'}},
      ['text', {text: 'Active'}],
    ]]},
    {subtitle: 'Regional', root: {id: 'node-2', type: 'text', props: {text: 'South'}}},
  ]};
  const {mode, document} = expand(input);
  assert.equal(mode, 'json');
  assert.deepEqual(document.data, input.data);
  assert.equal(document.theme, 'dark');
  assert.equal(document.slides[0].aspect, '4:3');
  assert.equal(document.slides[0].root.id, 'node-3');
  assert.equal(document.slides[0].root.children[1].id, 'node-4');
  assert.equal(document.slides[1].id, 'slide-2');
  assert.equal(document.slides[1].subtitle, 'Regional');
  assert.deepEqual(expand(document), {mode, document});
  assert.equal(parsePresentation(JSON.stringify(document)).slides[0].root.children[0].props.text, 'March');
});

test('invalid envelopes and tuple shapes fail during expansion', () => {
  const title = 'Invalid';
  const json = {mode: 'json', title};
  assert.throws(() => expand({mode: 'xml', title}), /mode/);
  assert.throws(() => expand({...json, slides: [], blocks: []}), /either blocks or slides/);
  assert.throws(() => expand({...json, blocks: []}), /at least one component/);
  assert.throws(() => expand({...json, slides: [{blocks: []}]}), /root component/);
  assert.throws(() => expand({title, blocks: [], slides: []}), /only title and blocks/);
  assert.throws(() => expand({title, blocks: [['text', {}, {}, 'lost']]}), /tuple/);
  assert.throws(() => expand({title, blocks: [['text', 'copy', {}]]}), /title string/);
  assert.throws(() => expand({...json, blocks: [['text', {text: 'copy'}, {}]]}), /props/);
});

test('component validators catch authored duplicates and unsupported fields after expansion', () => {
  const text = {id: 'same', type: 'text', data: {text: 'Visible'}};
  const withField = {title: 'HTML', blocks: [{...text, props: {}}]};
  assert.throws(() => compose(expand(withField).document), /Unsupported field "props"/);
  assert.throws(() => compose(expand({title: 'HTML', blocks: [text, text]}).document), /already used/);
  const root = {id: 'same', type: 'text', props: {text: 'Visible'}};
  const {document} = expand({mode: 'json', title: 'JSON', slides: [{root}, {root}]});
  assert.throws(() => parsePresentation(JSON.stringify(document)), /duplicate component ID/);
  const unsupported = expand({version: '2.0', title: 'JSON', slides: [{root}]});
  assert.equal(unsupported.document.version, '2.0');
  assert.throws(() => parsePresentation(JSON.stringify(unsupported.document)), /version/);
});

test('oversized and deeply nested input fail before unbounded traversal', () => {
  const text = ['text', 'x'];
  let nested = text;
  for (let index = 0; index < 60; index++) nested = ['stack', [nested]];
  assert.throws(() => expand({title: 'HTML', blocks: [nested]}), /Component budget/);
  assert.throws(() => expand({title: 'HTML', blocks: Array(49).fill(text)}), /limits/);
  assert.throws(() => expand({mode: 'json', title: 'JSON', blocks: [nested]}), /Component budget/);
});
