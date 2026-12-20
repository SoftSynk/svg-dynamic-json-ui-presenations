import assert from 'node:assert/strict';
import {after, before, describe, test} from 'node:test';
import {chromium, firefox, webkit} from 'playwright';
import {runner} from '../../frontend/interactive/build.mjs';

const origin = 'http://studio.test/';
const doc = {id: 'composition', title: 'Review', data: {blocks: [{
  id: 'operations', type: 'dashboard', title: 'Operations', children: [
    {id: 'notes', type: 'text-input', title: 'Notes', data: {label: 'Comment', value: 'Quiet today'}},
    {id: 'status', type: 'text', title: 'Status', data: {text: 'Ready'}},
  ],
}]}};

for (const [name, engine] of Object.entries({chromium, firefox, webkit})) describe(name, () => {
  let browser, frame;
  before(async () => {
    [browser, frame] = await Promise.all([engine.launch(), runner('composition')]);
  });
  after(() => browser?.close());

  async function open(t, state = {}) {
    const context = await browser.newContext({viewport: {width: 1000, height: 900}});
    t.after(() => context.close());
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === origin + 'frame.html') return route.fulfill({contentType: 'text/html', body: frame});
      if (url === origin) return route.fulfill({contentType: 'text/html', body: '<!doctype html><body></body>'});
      return route.abort();
    });
    await page.goto(origin);
    await page.evaluate(({doc, state}) => {
      const run = window.run = {states: [], errors: [], ready: false};
      const iframe = document.createElement('iframe');
      iframe.style.cssText = 'width:100%;height:800px;border:0';
      iframe.sandbox = 'allow-scripts';
      const {port1, port2} = new MessageChannel();
      port1.onmessage = ({data: {type, value}}) => {
        if (type === 'connected') port1.postMessage({doc, state, theme: 'light'});
        if (type === 'state') run.states.push(value);
        if (type === 'error') run.errors.push(value);
        if (type === 'ready') run.ready = true;
      };
      iframe.onload = () => iframe.contentWindow.postMessage('studio:connect', '*', [port2]);
      iframe.src = 'frame.html';
      document.body.append(iframe);
    }, {doc, state});
    await page.waitForFunction(() => window.run.ready || window.run.errors.length);
    assert.deepEqual(await page.evaluate(() => window.run.errors), []);
    const inner = page.frameLocator('iframe');
    const card = id => inner.locator('.composition-dashboard > [data-block=' + id + ']');
    const order = () => inner.locator('.composition-dashboard > [data-block]').evaluateAll(
      panes => panes.map(pane => pane.dataset.block));
    const span = id => card(id).evaluate(pane => pane.style.getPropertyValue('--dashboard-span'));
    return {page, inner, card, order, span};
  }

  test('moves live cards by keyboard and restores order, width, heading and child views', async t => {
    const {page, inner, card, order, span} = await open(t);
    const notes = card('notes');
    assert.equal(await inner.getByRole('heading', {name: 'Operations', level: 2, exact: true}).count(), 1);
    assert.equal(await notes.getByRole('heading', {name: 'Notes', level: 3, exact: true}).count(), 1);
    assert.deepEqual(await order(), ['notes', 'status']);
    assert.equal(await span('notes'), '6');
    assert.equal(await notes.getByLabel('Heading').isVisible(), false);
    assert.deepEqual(await page.evaluate(() => window.run.states), []);

    const comment = notes.getByLabel('Comment');
    await comment.fill('Handoff');
    await comment.evaluate(input => { input.ownerDocument.originalComment = input; });
    await notes.locator('summary').press('Enter');
    const later = notes.getByRole('button', {name: 'Move Notes later'});
    await later.press('Enter');
    assert.deepEqual(await order(), ['status', 'notes']);
    assert.equal(await later.getAttribute('aria-disabled'), 'true');
    assert.equal(await later.evaluate(control => control === control.ownerDocument.activeElement), true);
    assert.equal(await comment.evaluate(input => input === input.ownerDocument.originalComment), true);
    assert.equal(await comment.inputValue(), 'Handoff');
    const earlier = notes.getByRole('button', {name: 'Move Notes earlier'});
    await earlier.press('Space');
    assert.deepEqual(await order(), ['notes', 'status']);
    await later.press('Enter');

    await notes.getByRole('button', {name: 'Resize Notes · 6/12 columns'}).press('Enter');
    assert.equal(await span('notes'), '8');
    assert.match(await inner.locator('#summary').textContent(), /Notes · 8 of 12 columns/);
    await notes.getByLabel('Heading').fill('Pilot <notes>');
    assert.equal(await notes.getByRole('heading', {name: 'Pilot <notes>', level: 3, exact: true}).count(), 1);
    await page.waitForFunction(() => window.run.states.at(-1)?.blocks.operations?.view.cards.notes?.title === 'Pilot <notes>');
    const state = await page.evaluate(() => window.run.states.at(-1));
    assert.deepEqual(state.blocks.operations, {type: 'dashboard', view: {
      order: ['status', 'notes'], cards: {notes: {span: 8, title: 'Pilot <notes>'}},
    }});

    const restored = await open(t, state);
    assert.deepEqual(await restored.order(), ['status', 'notes']);
    assert.equal(await restored.span('notes'), '8');
    assert.equal(await restored.card('notes').getByRole('heading', {name: 'Pilot <notes>', exact: true}).count(), 1);
    assert.equal(await restored.card('notes').getByLabel('Comment').inputValue(), 'Handoff');
    assert.equal(await restored.card('notes').getByLabel('Heading').isVisible(), false);
    assert.deepEqual(await restored.page.evaluate(() => window.run.states), []);
  });

  test('skips stale IDs and invalid overrides while keeping valid card preferences', async t => {
    const view = {order: ['gone', 'status', 'status', null], cards: {
      gone: {title: 'Gone', span: 8}, status: {title: 'Current status', span: 19}, notes: {title: '  ', span: 4},
    }};
    const {card, order, span, page} = await open(t, {blocks: {operations: {type: 'dashboard', view}}});
    assert.deepEqual(await order(), ['status', 'notes']);
    assert.equal(await span('status'), '6');
    assert.equal(await span('notes'), '4');
    assert.equal(await card('status').getByRole('heading', {name: 'Current status'}).count(), 1);
    assert.equal(await card('notes').getByRole('heading', {name: 'Notes', exact: true}).count(), 1);
    assert.deepEqual(await page.evaluate(() => window.run.states), []);
  });
});
