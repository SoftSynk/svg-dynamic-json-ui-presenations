// Contracts for composed blocks, then one browser pass over repeated, nested and hidden instances.
import assert from 'node:assert/strict';
import {after, before, describe, test} from 'node:test';
import {chromium, firefox, webkit} from 'playwright';
import {fragment, editableSource} from '../../frontend/interactive/authoring.mjs';
import {groups, runner} from '../../frontend/interactive/build.mjs';
import {componentEntries, entryFor, htmlEntries} from '../../frontend/interactive/catalog.mjs';
import {componentDocument, componentExample, componentList, limits, validateComposition} from '../../frontend/interactive/components.mjs';
import {samples, validate} from '../../frontend/interactive/composition/samples.mjs';
import {primitives} from '../../frontend/interactive/composition/primitives.mjs';
import {playback} from '../../frontend/interactive/player.mjs';
import {example, parseHtml, sourceFor} from '../../frontend/interactive/profiles.mjs';

const containerTypes = ['stack', 'grid', 'row', 'controls', 'panel', 'disclosure', 'switcher', 'tab-group', 'dashboard'];
const compositionIds = htmlEntries.filter(entry => entry.group === 'composition').map(entry => entry.id);
const document = blocks => ({id: 'composition', title: 'Review', data: {blocks}});
const text = (id, extra) => ({id, type: 'text', data: {text: 'Ready'}, ...extra});
const copy = (type, id) => ({...componentExample(type), id});
const rejects = (blocks, pattern) => assert.throws(() => validateComposition({blocks}), pattern);
const nested = levels => levels === 1 ? text('leaf') : {id: 'level-' + levels, type: 'stack', children: [nested(levels - 1)]};

test('the catalog exposes the full examples, every primitive and all containers with distinct types', () => {
  assert.equal(componentEntries.length, 66);
  assert.deepEqual(compositionIds, ['composition', 'product-review', 'learning-guide']);
  assert.deepEqual(componentEntries, htmlEntries.filter(entry => !compositionIds.includes(entry.id)));
  assert.equal(entryFor('composition').group, 'composition');
  const types = componentList.map(item => item.type);
  assert.deepEqual(types, [...componentEntries.map(entry => entry.id), ...primitives.map(item => item.type), ...containerTypes]);
  assert.equal(new Set([...types, ...compositionIds]).size, types.length + compositionIds.length);
  for (const item of componentList) {
    assert.deepEqual(Object.keys(item), ['type', 'title', 'family', 'description']);
    assert.ok(Object.values(item).every(value => typeof value === 'string' && value), item.type);
  }
});

test('each component example is valid, unshared and equal to the standalone sample', () => {
  for (const {type} of componentList) {
    const block = componentExample(type);
    validateComposition({blocks: [block]});
    assert.notEqual(block.data ?? block.children, componentExample(type).data ?? componentExample(type).children);
    const source = sourceFor(document([block]));
    assert.deepEqual(parseHtml(source).data.blocks, [block], type);
  }
  for (const {id} of componentEntries) assert.deepEqual(componentExample(id).data, example(id).data, id);
  for (const type of ['composition', 'constructor', 'toString', 'missing']) assert.throws(() => componentExample(type), type);
});

test('component preview documents preserve the catalog title, block JSON and disclosure state', () => {
  for (const {type, title} of componentList) {
    const {doc, state} = componentDocument(type);
    const block = componentExample(type);
    assert.deepEqual(doc, {id: 'composition', title, data: {blocks: [block]}}, type);
    assert.equal(JSON.stringify(doc.data.blocks[0]), JSON.stringify(block), type);
    assert.deepEqual(state, type === 'disclosure'
      ? {blocks: {disclosure: {type, view: {open: true}}}}
      : {}, type);
  }
});

test('links can point ahead to nested blocks but reject missing destinations before rendering',()=>{
  const link={id:'jump',type:'link',data:{label:'Jump to notes',target:'notes'}};
  validateComposition({blocks:[link,{id:'group',type:'stack',children:[text('notes')]}]});
  rejects([link],/blocks\[0\] "jump" · No block uses the link target "notes"/);
});

test('the three starters round trip and only registered compositions validate', () => {
  assert.deepEqual(Object.keys(samples), compositionIds);
  for (const id of compositionIds) {
    const doc = example(id);
    assert.deepEqual(parseHtml(sourceFor(doc)), doc);
    doc.data.blocks.pop();
    assert.notDeepEqual(doc, example(id));
  }
  assert.throws(() => validate('trend', samples.composition), /registered composition/);
});

test('unknown fields, malformed nodes and nested compositions fail with their path', () => {
  for (const data of [null, [], {}, {blocks: []}, {blocks: {}}, {blocks: [text('a')], theme: 'dark'}]) {
    assert.throws(() => validateComposition(data), /blocks/);
  }
  for (const block of [null, 'text', [], undefined]) rejects([text('ok'), block], /^Error: blocks\[1\] · Expected a block object/);
  rejects([{id: 'section', type: 'panel', children: [text('note', {color: 'red'})]}],
    /blocks\[0\]\.children\[0\] "note" · Unsupported field "color"/);
  rejects([text('a', {children: []})], /Unsupported field "children"/);
  rejects([{id: 'a', type: 'grid', children: [text('b')], data: {}}], /Unsupported field "data"/);
  rejects([{id: 'a', type: 'stack', children: []}], /blocks\[0\]\.children · Add at least one block/);
  rejects([{id: 'a', type: 'stack'}], /Add at least one block/);
  rejects([{id: 'a', type: 'text'}], /"a" · Expected a data object/);
  rejects([{id: 'a', type: 'text', data: {}}], /blocks\[0\] "a" · /);
  rejects([{id: 'a', type: 'input-lab', data: {rate: 101, hours: 1}}], /blocks\[0\] "a" · Check hours and rate/);
  for (const type of ['composition', 'learning-guide']) rejects([{id: 'a', type, data: samples[type]}], /cannot contain another composition/);
  for (const type of ['missing', 'constructor', '__proto__']) rejects([{id: 'a', type, data: {}}], /Unknown component type/);
  rejects([{id: 'a', data: {}}], /Add a component type/);
});

test('row, controls and tab-group accept only the shared container fields', () => {
  for (const type of ['row', 'controls', 'tab-group']) {
    const block = {id: 'a', type, children: [text('b', {title: 'B'})]};
    validateComposition({blocks: [block]});
    for (const field of ['data', 'justified', 'columns', 'selected']) {
      rejects([{...block, [field]: true}], new RegExp('"a" · Unsupported field "' + field + '"\\. A ' + type + ' block accepts id, type, title and children'));
    }
    for (const children of [undefined, null, {}, []]) rejects([{...block, children}], /children · Add at least one block/);
    rejects([{...block, children: [text('a', {title: 'B'})]}], /children\[0\] "a" · This id is already used/);
    assert.equal(new Set(componentExample(type).children.map(child => child.id)).size, 2);
  }
});

test('ids and titles stay bounded, unique and required where a reader needs them', () => {
  for (const id of ['', 'A', '1a', 'a_b', '-a', 'a:b', 'a'.repeat(limits.id + 1), 'constructor', 'prototype', '__proto__', 5, undefined]) {
    rejects([text(id)], /blocks\[0\] · Use an id/);
  }
  validateComposition({blocks: [text('a'.repeat(limits.id))]});
  rejects([text('same'), {id: 'box', type: 'stack', children: [text('same')]}], /children\[0\] "same" · .*blocks\[0\]/);
  for (const title of ['', '  ', 'x'.repeat(161), 5, null]) rejects([text('a', {title})], /Use a title of 1–160/);
  validateComposition({blocks: [text('a', {title: 'x'.repeat(160)})]});
  rejects([{id: 'a', type: 'disclosure', children: [text('b')]}], /disclosure requires a title/);
  rejects([{id: 'a', type: 'switcher', children: [text('b', {title: 'B'}), text('c')]}], /children\[1\] "c" · Every block in a switcher/);
  rejects([{id: 'a', type: 'tab-group', children: [text('b', {title: 'B'}), text('c')]}], /children\[1\] "c" · Every block in a tab-group/);
  const unsafe = JSON.parse('[{"id":"a","type":"data-explorer","data":{"records":[{"__proto__":1}]}}]');
  rejects(unsafe, /Unsupported key __proto__/);
});

test('node, depth and full-component limits accept the last allowed block only', () => {
  const many = (n, make) => Array.from({length: n}, (_, i) => make('block-' + i));
  validateComposition({blocks: many(limits.nodes, text)});
  rejects(many(limits.nodes + 1, text), /blocks\[48\].*48 blocks/);
  validateComposition({blocks: [nested(limits.depth)]});
  rejects([nested(limits.depth + 1)], /5 levels/);
  const full = id => copy('calculator', id);
  validateComposition({blocks: [...many(limits.templates, full), text('extra')]});
  rejects(many(limits.templates + 1, full), /blocks\[12\].*12 full components/);
});

const origin = 'http://studio.test/';

for (const [name, engine] of Object.entries({chromium, firefox, webkit})) describe(name, () => {
  let browser, frame;
  before(async () => {
    assert.ok(groups.includes('composition'));
    [browser, frame] = await Promise.all([engine.launch(), runner('composition')]);
  });
  after(() => browser?.close());

  async function load(t, html, width = 1000) {
    const context = await browser.newContext({viewport: {width, height: 900}});
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    const problems = [];
    page.on('pageerror', error => problems.push(error.message));
    // Firefox reports its own favicon request against the playback policy.
    page.on('console', event => event.type() === 'error' && !event.text().includes('/favicon.ico') && problems.push(event.text()));
    t.after(async () => {
      await context.close();
      assert.deepEqual(problems, []);
    });
    const documents = new Map([[origin, html], [origin + 'frame.html', frame]]);
    await page.route('**/*', route => {
      const body = documents.get(route.request().url());
      return body === undefined ? route.abort() : route.fulfill({contentType: 'text/html; charset=utf-8', body});
    });
    await page.goto(origin);
    return page;
  }

  /** Mount the opaque frame with the same handshake as Studio so saved views are observable. */
  async function open(t, blocks, {state = {}, width} = {}) {
    const page = await load(t, '<!doctype html><title>Studio</title><body></body>', width);
    await page.evaluate(({doc, state}) => {
      const run = window.run = {states: [], errors: [], ready: 0};
      const child = document.createElement('iframe');
      child.style.cssText = 'width:100%;height:860px;border:0';
      child.sandbox = 'allow-scripts';
      const {port1, port2} = new MessageChannel();
      port1.onmessage = ({data: {type, value}}) => {
        if (type === 'connected') port1.postMessage({doc, state, theme: 'light'});
        if (type === 'state') run.states.push(value);
        if (type === 'error') run.errors.push(value);
        if (type === 'ready') run.ready++;
      };
      child.onload = () => child.contentWindow.postMessage('studio:connect', '*', [port2]);
      child.src = 'frame.html';
      document.body.append(child);
    }, {doc: document(blocks), state});
    await page.waitForFunction(() => window.run.ready || window.run.errors.length);
    const inner = page.frameLocator('iframe');
    // Saved views arrive through the port after the interaction that caused them.
    const run = () => page.evaluate(() => new Promise(done => setTimeout(() => done(window.run), 150)));
    assert.deepEqual((await run()).errors, []);
    return {page, inner, run, block: id => inner.locator('[data-block="' + id + '"]')};
  }

  const references = root => root.evaluate(element => {
    const tree = element.ownerDocument;
    const ids = [...tree.querySelectorAll('[id]')].map(item => item.id);
    const missing = ['aria-labelledby', 'aria-describedby', 'aria-controls'].flatMap(name =>
      [...tree.querySelectorAll('[' + name + ']')].flatMap(item => item.getAttribute(name).split(/\s+/)).filter(id => !ids.includes(id)));
    return {duplicates: ids.filter((id, i) => ids.indexOf(id) !== i), missing};
  });

  test('every component mounts inside a composition without errors, duplicate ids or overflow', async t => {
    for (let i = 0; i < componentList.length; i += 8) {
      const types = componentList.slice(i, i + 8).map(item => item.type);
      const blocks = types.map(type => {
        const block = {...componentExample(type), id: 'x-' + type};
        block.children?.forEach(child => { child.id = block.id + '-' + child.type; });
        return block;
      });
      const {page, inner} = await open(t, [{id: 'all', type: 'grid', children: blocks}]);
      assert.deepEqual(await inner.locator('[role=alert]:not(:empty)').allTextContents(), [], types.join());
      assert.deepEqual(await references(inner.locator('body')), {duplicates: [], missing: []}, types.join());
      for (const width of [320, 1000]) {
        await page.setViewportSize({width, height: 900});
        const extra = await inner.locator('body').evaluate(async body => {
          await new Promise(done => setTimeout(done, 80));
          const limit = body.ownerDocument.documentElement.clientWidth;
          return [body.ownerDocument.documentElement.scrollWidth - limit, ...[...body.querySelectorAll('.composition-view')]
            .filter(view => view.scrollWidth > view.clientWidth + 1).map(view => view.parentElement.dataset.block)];
        });
        assert.deepEqual(extra, [0], width + ' ' + types);
      }
    }
  });

  test('headings follow titled sections in the frame and inline hosts', async t => {
    const heading = (id, label, title) => ({id, type: 'heading', data: {text: label}, ...(title ? {title} : {})});
    const layout = (id, type, children, title) => ({id, type, children, ...(title ? {title} : {})});
    const blocks = [
      layout('columns', 'grid', [
        layout('wrapper', 'stack', [heading('intro', 'Introduction')]),
        layout('empty-panel', 'panel', [heading('notes', 'Notes')]),
        layout('panel', 'panel', [heading('work', 'Next steps', 'Work')], 'Plan'),
      ]),
      layout('switch', 'switcher', [
        layout('pane', 'panel', [heading('first', 'Pilot notes')], 'Pilot'),
        layout('other-pane', 'panel', [heading('second', 'Launch notes')], 'Launch'),
      ], 'Options'),
      layout('more', 'disclosure', [heading('details', 'More details')], 'More'),
    ];
    const {inner} = await open(t, blocks);
    const inline = await load(t, fragment(document(blocks), frame));

    for (const [root, firstLevel] of [[inner, 2], [inline, 3]]) {
      const expectHeading = async (name, level) => {
        assert.equal(await root.getByRole('heading', {name, level, exact: true}).count(), 1, name);
      };
      await expectHeading('Review', firstLevel - 1);
      await expectHeading('Introduction', firstLevel);
      await expectHeading('Notes', firstLevel);
      await expectHeading('Plan', firstLevel);
      await expectHeading('Work', firstLevel + 1);
      await expectHeading('Next steps', firstLevel + 2);
      await expectHeading('Pilot', firstLevel + 1);
      await expectHeading('Pilot notes', firstLevel + 2);
      assert.equal(await root.getByRole('heading', {name: 'Launch notes'}).count(), 0);
      await root.locator('summary', {hasText: 'More'}).click();
      await expectHeading('More details', firstLevel);
    }
  });

  test('every full component can appear twice in one composition', async t => {
    for (let i = 0; i < componentEntries.length; i += 6) {
      const blocks = componentEntries.slice(i, i + 6).flatMap(({id}) => [copy(id, id + '-a'), copy(id, id + '-b')]);
      const {inner} = await open(t, blocks);
      assert.deepEqual(await references(inner.locator('body')), {duplicates: [], missing: []}, blocks.map(block => block.id).join());
    }
  });

  test('repeated components keep separate ids, summaries and saved views', async t => {
    const blocks = ['metric-trends', 'input-lab', 'contained'].flatMap(type => [copy(type, type + '-a'), copy(type, type + '-b')]);
    const {inner, run, block} = await open(t, blocks);
    assert.deepEqual(await references(inner.locator('body')), {duplicates: [], missing: []});
    assert.deepEqual((await run()).states, [], 'mounting saves nothing');
    await block('metric-trends-b').getByRole('tab', {name: 'Latency'}).click();
    await block('input-lab-a').getByLabel('Jobs per hour').fill('9');
    assert.match(await block('metric-trends-a').locator('.composition-summary').textContent(), /^Requests/);
    assert.match(await block('metric-trends-b').locator('.composition-summary').textContent(), /^Latency/);
    assert.match(await inner.locator('#summary').textContent(), /^Inputs and units · 72 jobs/);
    const saved = (await run()).states.at(-1);
    assert.deepEqual(saved, {blocks: {
      'metric-trends-b': {type: 'metric-trends', view: {index: 2}}, 'input-lab-a': {type: 'input-lab', view: {rate: 9}}}});

    const again = await open(t, blocks, {state: saved});
    assert.equal(await again.block('metric-trends-b').getByRole('tab', {selected: true}).textContent(), 'Latency');
    assert.equal(await again.block('metric-trends-a').getByRole('tab', {selected: true}).textContent(), 'Requests');
    assert.equal(await again.block('input-lab-a').getByLabel('Jobs per hour').inputValue(), '9');
    assert.equal(await again.block('input-lab-b').getByLabel('Jobs per hour').inputValue(), '3.5');
  });

  test('an unusable or oversized view affects only its own block', async t => {
    const note = {id: 'note', type: 'text-area', data: {label: 'Note', value: ''}};
    const blocks = [copy('dashboard-layout', 'layout'), copy('input-lab', 'rate'), copy('input-lab', 'swapped'), note];
    const rate = {type: 'input-lab', view: {rate: 7}};
    const broken = await open(t, blocks, {state: {blocks: {
      layout: {type: 'dashboard-layout', view: {blocks: 5}}, rate, swapped: {type: 'calculator', view: {rate: 50}}, gone: rate}}});
    assert.equal(await broken.block('layout').locator('.report-grid > .card').count(), 3);
    assert.equal(await broken.block('rate').getByLabel('Jobs per hour').inputValue(), '7');
    assert.equal(await broken.block('swapped').getByLabel('Jobs per hour').inputValue(), '3.5');
    await broken.block('note').getByRole('textbox').fill('Hello');
    const {blocks: kept} = (await broken.run()).states.at(-1);
    assert.deepEqual(kept.rate, rate);
    assert.deepEqual(kept.note.view, {value: 'Hello'});
    assert.ok(!kept.layout && !kept.gone);

    const notes = Array.from({length: 9}, (_, i) => ({...note, id: 'note-' + i}));
    const full = await open(t, [blocks[1], ...notes], {state: {blocks: {rate}}});
    for (const {id} of notes) await full.block(id).getByRole('textbox').fill('x'.repeat(2000));
    const {states} = await full.run();
    assert.deepEqual(states.at(-1).blocks.rate, rate);
    assert.ok(JSON.stringify(states.at(-1)).length <= 16000);
    assert.equal(states.at(-1).blocks['note-8'], undefined);
    assert.match(await full.block('note-8').locator('.composition-notice').textContent(), /not saved/);
    await full.block('note-8').getByRole('textbox').fill('Short');
    assert.equal(await full.block('note-8').locator('.composition-notice').textContent(), '');
    assert.deepEqual((await full.run()).states.at(-1).blocks['note-8'].view, {value: 'Short'});
  });

  test('a switcher keeps edits, compares views and restores with an open disclosure', async t => {
    const blocks = [{id: 'options', type: 'switcher', title: 'Options', children: [
      {...copy('calculator', 'pilot'), title: 'Pilot'}, {...copy('trend', 'launch'), title: 'Launch'}, text('later', {title: 'Later'})]},
    {id: 'more', type: 'disclosure', title: 'More', children: [copy('ranked-bars', 'ranks')]}];
    const {page, inner, run, block} = await open(t, blocks);
    const shown = view => view.inner.locator('.composition-panes > :not([hidden])').evaluateAll(items => items.map(item => item.dataset.block));
    assert.deepEqual(await shown({inner}), ['pilot']);
    await block('pilot').getByLabel('Monthly units').fill('10');
    await inner.getByRole('button', {name: 'Launch', exact: true}).click();
    assert.deepEqual(await shown({inner}), ['launch']);
    await inner.locator('[data-block=launch] .ana-svg').first().waitFor();
    await inner.getByLabel('Compare views').check();
    assert.deepEqual(await shown({inner}), ['launch', 'later']);
    await inner.getByRole('button', {name: 'Later', exact: true}).click();
    await inner.getByRole('button', {name: 'Launch', exact: true}).click();
    assert.deepEqual(await shown({inner}), ['launch'], 'one view always stays visible');
    await inner.getByRole('button', {name: 'Pilot', exact: true}).click();
    assert.equal(await block('pilot').getByLabel('Monthly units').inputValue(), '10');
    await page.setViewportSize({width: 700, height: 900});
    await page.waitForTimeout(150);
    assert.equal(await inner.locator('#summary').textContent(), 'Options · Pilot, Launch', 'a repaint is not a change');
    await inner.locator('summary', {hasText: 'More'}).click();
    await block('ranks').locator('.ana-svg').first().waitFor();
    await page.waitForFunction(() => window.run.states.at(-1).blocks.more);
    const state = (await run()).states.at(-1);
    assert.deepEqual(state.blocks.options, {type: 'switcher', view: {shown: ['pilot', 'launch'], compare: true}});
    assert.deepEqual(state.blocks.more, {type: 'disclosure', view: {open: true}});
    const again = await open(t, blocks, {state});
    assert.deepEqual(await shown(again), ['pilot', 'launch']);
    assert.ok(await again.block('ranks').isVisible());
  });

  test('a tab group follows the tab keyboard pattern, keeps edits and restores by child id', async t => {
    const blocks = [{id: 'plan', type: 'tab-group', title: 'Plan', children: [
      {...copy('text-input', 'name'), title: 'Name'}, {...copy('trend', 'traffic'), title: 'Traffic'},
      {id: 'nested', type: 'tab-group', title: 'More', children: [text('one', {title: 'One'}), text('two', {title: 'Two'})]}]}];
    const {inner, run, block} = await open(t, blocks);
    const tab = (name, view = inner) => view.getByRole('tab', {name, exact: true});
    const shown = view => view.locator('[data-block=plan] > [role=tabpanel] > :not([hidden])').evaluateAll(items => items.map(item => item.dataset.block));
    const expectTab = async (name, id) => {
      assert.equal(await tab(name).evaluate(item => item.ownerDocument.activeElement === item), true, name);
      assert.equal(await tab(name).getAttribute('aria-selected'), 'true');
      assert.deepEqual(await block('plan').locator('> .composition-switch [role=tab]').evaluateAll(items => items.filter(item => item.tabIndex === 0).map(item => item.textContent)), [name]);
      assert.deepEqual(await shown(inner), [id]);
      assert.equal(await inner.getByRole('tabpanel', {name, exact: true}).count(), 1);
    };
    assert.equal(await inner.getByRole('tablist', {name: 'Plan', exact: true}).count(), 1);
    assert.deepEqual(await references(inner.locator('body')), {duplicates: [], missing: []});
    assert.deepEqual((await run()).states, [], 'mounting saves nothing');
    await block('name').getByRole('textbox').fill('Evening report');
    await tab('Name').focus();
    for (const [key, name, id] of [['ArrowLeft', 'More', 'nested'], ['ArrowRight', 'Name', 'name'], ['End', 'More', 'nested'],
      ['Home', 'Name', 'name'], ['ArrowRight', 'Traffic', 'traffic']]) {
      await inner.locator(':focus').press(key);
      await expectTab(name, id);
    }
    await block('traffic').locator('.ana-svg').first().waitFor();
    assert.equal(await inner.locator('#summary').textContent(), 'Plan · Traffic');
    await tab('More').click();
    await tab('Two').click();
    assert.deepEqual(await shown(inner), ['nested'], 'an inner tab changes only its own group');
    const state = (await run()).states.at(-1);
    assert.deepEqual(state.blocks, {
      name: {type: 'text-input', view: {value: 'Evening report'}},
      plan: {type: 'tab-group', view: {selected: 'nested'}}, nested: {type: 'tab-group', view: {selected: 'two'}}});
    await tab('Name').click();
    assert.equal(await block('name').getByRole('textbox').inputValue(), 'Evening report');

    const reordered = await open(t, [{...blocks[0], children: blocks[0].children.toReversed()}], {state});
    assert.deepEqual(await shown(reordered.inner), ['nested']);
    assert.ok(await reordered.block('two').isVisible());
    for (const selected of ['removed', 2, null]) {
      const reset = await open(t, blocks, {state: {blocks: {plan: {type: 'tab-group', view: {selected}}}}});
      assert.deepEqual(await shown(reset.inner), ['name'], String(selected));
    }
  });

  test('rows center and wrap natural-width values while controls stay within two columns', async t => {
    const input = id => copy('text-input', id);
    const blocks = [
      {id: 'line', type: 'row', children: [copy('badge', 'status'), text('note'), copy('toggle', 'switch'), copy('segmented', 'choice')]},
      {id: 'wide', type: 'row', children: [copy('bars', 'bars'), copy('divider', 'rule'), copy('calculator', 'full'),
        {id: 'box', type: 'panel', children: [text('inside')]}]},
      {id: 'inputs', type: 'controls', children: [copy('select', 'speed'), copy('date-input', 'date'), input('third')]},
      {id: 'columns', type: 'grid', children: ['a', 'b', 'c'].map(id => ({id, type: 'controls', children: [input(id + '-one'), input(id + '-two')]}))},
    ];
    const {page, inner, block} = await open(t, blocks);
    const boxes = id => block(id).locator('> div > [data-block]').evaluateAll(items => items.map(item => {
      const {x, y, width, height} = item.getBoundingClientRect();
      return {x: Math.round(x), y: Math.round(y), width, middle: y + height / 2};
    }));
    const columns = async id => new Set((await boxes(id)).map(item => item.x)).size;
    const overflow = () => inner.locator('html').evaluate(item => item.scrollWidth - item.clientWidth);
    const [badge, note] = await boxes('line');
    assert.ok(badge.width > 40 && badge.width < 160 && note.width > 20 && note.width < 160, JSON.stringify([badge, note]));
    assert.ok(Math.abs(badge.middle - note.middle) < 1 && note.x > badge.x, 'short values share one centered line');
    for (const {width} of await boxes('wide')) assert.ok(width >= 299, 'column-filling blocks do not collapse');
    assert.equal(await columns('inputs'), 2);
    assert.equal(await columns('a'), 1, 'columns follow their own width, not the page');
    assert.equal(await overflow(), 0);
    await page.setViewportSize({width: 320, height: 900});
    await page.waitForTimeout(80);
    assert.equal(await columns('inputs'), 1);
    assert.ok(new Set((await boxes('line')).map(item => item.y)).size > 1, 'the row wraps');
    assert.equal(await overflow(), 0);
  });

  test('a narrow column uses the compact component layout on a wide page', async t => {
    const {block} = await open(t, [{id: 'columns', type: 'grid', children: [copy('workspace', 'a'), copy('workspace', 'b'), copy('workspace', 'c')]}], {width: 1200});
    assert.equal(await block('a').locator('.product-split').evaluate(item => getComputedStyle(item).gridTemplateColumns.split(' ').length), 1);
    const wide = await open(t, [copy('workspace', 'a')], {width: 1200});
    assert.equal(await wide.block('a').locator('.product-split').evaluate(item => getComputedStyle(item).gridTemplateColumns.split(' ').length), 2);
  });

  test('inline text wraps on a phone with the same title rhythm as the player', async t => {
    const doc = {...document([
      {id: 'prose', type: 'text', data: {text: 'x'.repeat(300)}},
      {id: 'names', type: 'facts', data: {items: [{label: 'Key', value: 'y'.repeat(150)}]}},
    ]), title: 'T'.repeat(150)};
    const measure = main => main.evaluate(element => {
      const title = element.firstElementChild;
      const {fontSize, fontWeight, lineHeight, letterSpacing} = getComputedStyle(title);
      const page = element.ownerDocument.documentElement;
      return {overflow: page.scrollWidth - page.clientWidth, lines: title.offsetHeight > 2 * parseFloat(lineHeight),
        gap: Math.round(element.querySelector('#content').getBoundingClientRect().top - title.getBoundingClientRect().bottom),
        fontSize, fontWeight, lineHeight, letterSpacing};
    });
    for (const width of [320, 360]) {
      // Title sizes use rem, so give the host page the player's 15px root.
      const inline = await load(t, '<!doctype html><html style="font-size:15px"><body style="margin:0">' + fragment(doc, frame), width);
      const player = await load(t, playback(doc, {}, 'all', frame), width);
      await player.frameLocator('iframe').locator('[data-block=names] dd').waitFor();
      await inline.locator('[data-block=names] dd').waitFor();
      const result = await measure(inline.locator('main'));
      assert.deepEqual(result, await measure(player.frameLocator('iframe').locator('main')), String(width));
      assert.deepEqual([result.overflow, result.gap, result.lines], [0, 20, true], String(width));
    }
  });

  test('inline colors follow the page color scheme and its live changes', async t => {
    const page = await load(t, '<!doctype html><style>:root{color-scheme:light}:root.dark{color-scheme:dark}:root.auto{color-scheme:light dark}</style><body>'
      + fragment(document([copy('text-input', 'name')]), frame));
    const light = ['rgb(255, 255, 255)', 'rgb(34, 34, 34)'], dark = ['rgb(25, 25, 25)', 'rgb(237, 237, 236)'];
    const expectColors = async (system, scheme, expected) => {
      await page.emulateMedia({colorScheme: system});
      await page.evaluate(name => { document.documentElement.className = name; }, scheme);
      for (const part of ['section', 'main input']) {
        assert.deepEqual(await page.locator(part).first().evaluate(item => {
          const {backgroundColor, color} = getComputedStyle(item);
          return [backgroundColor, color];
        }), expected, [system, scheme, part].join(' '));
      }
    };
    await expectColors('dark', '', light);
    await expectColors('dark', 'dark', dark);
    await expectColors('light', 'dark', dark);
    await expectColors('light', '', light);
    await expectColors('light', 'auto', light);
    await expectColors('dark', 'auto', dark);
  });

  test('playback and the inline host run the same composition and release it on a new host view', async t => {
    for (const id of compositionIds) {
      const doc = example(id);
      const inline = fragment(doc, frame);
      assert.equal(await editableSource(inline, () => frame), sourceFor(doc));
      const page = await load(t, playback(doc, {}, 'all', frame));
      const count = await page.frameLocator('iframe').locator('[data-block]').count();
      assert.ok(count > 4);
      const host = await load(t, inline);
      assert.equal(await host.locator('#content [data-block]').count(), count);
      assert.deepEqual(await host.locator('[role=alert]:not(:empty)').allTextContents(), []);
    }
    const host = await load(t, '<!doctype html><body></body>');
    await host.evaluate(() => {
      const request = requestAnimationFrame;
      window.frames60 = 0;
      window.requestAnimationFrame = action => request(time => { window.frames60++; action(time); });
      window.openai = {setWidgetState(message) { window.saved = message; }};
    });
    const source = fragment(document([copy('trajectory', 'motion'), copy('calculator', 'cost')]), frame);
    await host.evaluate(html => document.body.append(document.createRange().createContextualFragment(html)), source);
    await host.getByLabel('Monthly units').fill('20');
    const saved = await host.evaluate(() => window.saved);
    assert.equal(saved.privateContent.view.blocks.cost.view.volume, 20);
    const rate = () => host.evaluate(async () => {
      const start = window.frames60;
      await new Promise(done => setTimeout(done, 300));
      return window.frames60 - start;
    });
    assert.ok(await rate() > 0);
    const view = {blocks: {motion: {type: 'trajectory', view: {paused: true}}}};
    await host.evaluate(value => window.dispatchEvent(new CustomEvent('openai:set_globals', {detail: {globals: {
      widgetState: {privateContent: {version: 1, id: 'composition', view: value}}}}})), view);
    await host.getByRole('button', {name: 'Play', exact: true}).waitFor();
    assert.equal(await rate(), 0, 'the replaced view stops its animation');
    assert.equal(await host.getByLabel('Monthly units').inputValue(), '1250');
  });
});
