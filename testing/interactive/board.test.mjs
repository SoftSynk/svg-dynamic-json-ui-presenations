import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { fragment } from '../../frontend/interactive/authoring.mjs';
import { runner } from '../../frontend/interactive/build.mjs';
import { samples, validate } from '../../frontend/interactive/board/samples.mjs';
import { playback } from '../../frontend/interactive/player.mjs';
import { example } from '../../frontend/interactive/profiles.mjs';

let browser;
let directory;
let frame;
let files = 0;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'studio-board-'));
  [browser, frame] = await Promise.all([chromium.launch(), runner('board')]);
});

after(async () => {
  await browser?.close();
  if (directory) await rm(directory, {recursive: true, force: true});
});

async function load(t, html, width, touch = false) {
  const target = join(directory, ++files + '.html');
  await writeFile(target, html);
  const context = await browser.newContext({offline: true, viewport: {width, height: 800}, hasTouch: touch, isMobile: touch});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const problems = [];
  page.on('pageerror', error => problems.push(error.message));
  page.on('console', message => message.type() === 'error' && problems.push(message.text()));
  page.on('request', request => /^(https?|wss?):/.test(request.url()) && problems.push(request.url()));
  t.after(async () => {
    await context.close();
    assert.deepEqual(problems, []);
  });
  await page.goto(pathToFileURL(target).href);
  return page;
}

async function open(t, {id = 'linked-dashboard', rows, data, state = {}, width = 850, touch} = {}) {
  const doc = example(id);
  if (rows) doc.data.rows = rows;
  if (data) doc.data = data;
  const page = await load(t, playback(doc, state, 'all', frame), width, touch);
  const inner = page.frameLocator('iframe');
  await inner.locator('#content > *').first().waitFor();
  return {page, inner, summary: inner.locator('#summary'), orders: inner.getByRole('table', {name: 'Filtered orders'})};
}

const chips = inner => inner.getByRole('button', {name: /^Clear /});
const names = locator => locator.evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
const column = (table, n) => table.locator('tbody tr td:nth-child(' + n + ')').allTextContents();
const dropdown = (inner, name) => inner.getByRole('combobox', {name, exact: true});
const choose = (inner, name, value) => dropdown(inner, name).selectOption(value);
const action = (inner, name) => inner.getByRole('button', {name, exact: true});
const expand = (inner, name) => inner.locator('summary', {hasText: name}).click();
const focused = locator => locator.evaluate(item => item.getRootNode().activeElement === item);

test('request volume offers a touch-size date picker for the crowded 30-day view', async t => {
  const {inner, summary} = await open(t, {id:'request-volume',width:360,touch:true});
  const picker = dropdown(inner,'Select date');
  assert.equal(await picker.count(),0);
  await action(inner,'30 days').tap();
  assert.ok((await picker.boundingBox()).height >= 44);
  assert.equal(await picker.locator('option').count(),30);
  assert.equal(await picker.inputValue(),'2024-06-30');
  const date = '2024-06-04';
  const requests = example('request-volume').data.rows.find(row=>row.date===date).requests.toLocaleString('en-US');
  await picker.selectOption(date);
  const bar = action(inner,date+' · '+requests+' requests');
  assert.equal(await bar.getAttribute('aria-pressed'),'true');
  assert.equal(await inner.locator('.volume-detail').textContent(),date+' · '+requests+' requests');
  assert.match(await summary.textContent(),/43,140 requests across 30 days/);
  await expand(inner,'Daily values');
  assert.deepEqual(await inner.locator('tbody tr.highlight td').allTextContents(),[date,requests]);
  await bar.press('ArrowRight');
  assert.equal(await picker.inputValue(),'2024-06-05');
  assert.equal(await inner.locator('tbody tr.highlight td').first().textContent(),'2024-06-05');
  assert.ok(await inner.locator('html').evaluate(root=>root.scrollWidth<=root.clientWidth));

  const desktop = await open(t, {id:'request-volume',width:850,state:{days:30,selection:date}});
  assert.equal(await dropdown(desktop.inner,'Select date').count(),0);
  assert.equal(await action(desktop.inner,date+' · '+requests+' requests').getAttribute('aria-pressed'),'true');
});

const uneven = [
  {date: '2025-01-03', region: 'East', channel: 'Online', orders: 1200, revenue: 950.5},
  {date: '2025-01-01', region: 'East', channel: 'Retail', orders: 90, revenue: 12000},
  {date: '2025-01-02', region: 'West', channel: 'Online', orders: 0, revenue: 0},
  {date: '2025-01-04', region: 'West', channel: 'Retail', orders: 800, revenue: 1100.25},
];

test('filters, breakdown, metric tabs, chart, table and totals describe the same rows', async t => {
  const {inner, summary, orders} = await open(t, {rows: uneven});
  const footer = () => orders.locator('tfoot').getByRole('cell').allTextContents();
  const bars = () => inner.locator('.order-bar').evaluateAll(items => items.map(item =>
    [item.parentElement.previousElementSibling.textContent, item.style.width]));
  assert.equal(await summary.textContent(), 'Orders 2,090 · 4 matching rows of 4.');
  assert.deepEqual(await footer(), ['2,090', '$14,050.75']);
  assert.deepEqual(await bars(), [['Online1,200', '100%'], ['Retail890', '74.1667%']]);

  await choose(inner, 'Region', 'East');
  await choose(inner, 'Break down by', 'region');
  await inner.getByRole('tab', {name: 'Orders'}).press('ArrowRight');
  assert.equal(await inner.getByRole('tab', {name: 'Revenue · USD'}).getAttribute('aria-selected'), 'true');
  assert.equal(await summary.textContent(), 'Revenue · USD $12,950.5 · 2 matching rows of 4.');
  assert.equal(await inner.locator('.value').textContent(), '$12,950.5');
  assert.deepEqual(await bars(), [['East$12,950.5', '100%']]);
  assert.deepEqual(await footer(), ['1,290', '$12,950.5']);

  await inner.getByLabel('From', {exact: true}).fill('2025-01-02');
  assert.deepEqual(await column(orders, 1), ['2025-01-03']);
  await action(inner, 'Copy visible rows').click();
  assert.deepEqual(JSON.parse(await inner.getByLabel('Visible rows as JSON').inputValue()), [uneven[0]]);
});

test('columns sort by raw number with direction, keyboard focus and a fixed total row', async t => {
  const {inner, orders} = await open(t, {rows: uneven});
  const header = orders.getByRole('button', {name: 'Orders', exact: true});
  await header.press('Enter');
  assert.deepEqual(await column(orders, 4), ['0', '90', '800', '1,200']);
  assert.equal(await focused(header), true);
  await header.press('Enter');
  assert.deepEqual(await column(orders, 4), ['1,200', '800', '90', '0']);
  assert.equal(await orders.locator('th[aria-sort]').count(), 1);
  assert.equal(await orders.getByRole('columnheader', {name: 'Orders'}).getAttribute('aria-sort'), 'descending');
  await orders.getByRole('button', {name: 'Revenue · USD'}).click();
  assert.deepEqual(await column(orders, 5), ['$0', '$950.5', '$1,100.25', '$12,000']);
  assert.match(await orders.locator('tr').last().textContent(), /^Total · 4 rows/);
});

test('only active filters become chips when the saved view holds other or invalid fields', async t => {
  const {inner, summary} = await open(t, {state: {region: 'North', to: '2024-06-10', metric: 'revenue', group: 'region',
    sort: 'orders', direction: -1, heading: 'Saved heading', note: 'Saved note', noteScope: 'Elsewhere', chart: 'Table', foreign: 'leak'}});
  assert.deepEqual(await names(chips(inner)), ['Clear region North', 'Clear through 2024-06-10']);
  assert.equal(await dropdown(inner, 'Break down by').inputValue(), 'region');
  assert.equal(await inner.getByRole('heading', {name: 'Saved heading'}).count(), 1);
  assert.equal(await inner.getByRole('table', {name: 'Breakdown'}).count(), 1);
  assert.match(await summary.textContent(), /^Revenue/);
  assert.match(await inner.locator('.dashboard-note').textContent(), /Saved note.*Elsewhere · current view differs/);
  assert.equal(await inner.getByText('leak').count(), 0);
  await chips(inner).first().click();
  assert.deepEqual(await names(chips(inner)), ['Clear through 2024-06-10']);
  assert.equal(await focused(dropdown(inner, 'Region')), true);

  const invalid = await open(t, {state: {region: 'Atlantis', from: '2024-02-31', to: 7, metric: 'constructor', group: 'orders',
    sort: 'toString', direction: 'up', note: {}, blocks: [{type: 'Total', width: 12}, {type: 'Total', width: 4}, null]}});
  assert.equal(await chips(invalid.inner).count(), 0);
  const total = example('linked-dashboard').data.rows.reduce((sum, row) => sum + row.orders, 0);
  assert.equal(await invalid.summary.textContent(), 'Orders ' + total.toLocaleString('en-US') + ' · 30 matching rows of 30.');
  assert.deepEqual(await invalid.inner.locator('.report-grid h2').allTextContents(), ['Orders', 'Orders by channel', 'Records']);

  const simple = await open(t, {id: 'filters', state: {region: 'South', channel: '', metric: 'revenue', from: '2024-06-09'}});
  assert.deepEqual(await names(chips(simple.inner)), ['Clear region South']);
  assert.equal(await simple.summary.textContent(), '10 matching rows of 30.');
});

test('no matches and reversed dates are distinct states without stale totals', async t => {
  const {inner, summary, orders} = await open(t, {rows: uneven});
  await inner.getByLabel('From', {exact: true}).fill('2026-01-01');
  assert.match(await summary.textContent(), /^No matching orders/);
  assert.equal(await inner.locator('.value, td').count(), 0);
  await inner.getByLabel('Through', {exact: true}).fill('2025-12-31');
  assert.match(await inner.getByRole('alert').textContent(), /From date on or before Through/);
  assert.equal(await inner.getByLabel('From', {exact: true}).getAttribute('aria-invalid'), 'true');
  assert.doesNotMatch(await summary.textContent(), /No matching/);
  await action(inner, 'Clear from 2026-01-01').click();
  assert.equal(await inner.getByRole('alert').count(), 0);
  assert.equal(await orders.locator('tbody tr').count(), 4);
});

test('failed, denied and empty refreshes withhold data while stale data stays labelled', async t => {
  const {inner, summary, orders} = await open(t, {state: {region: 'North', metric: 'revenue', note: 'Private note'}});
  const ready = await summary.textContent();
  await expand(inner, 'Inspect source');
  for (const [name, message, role] of [['Fail refresh', /Refresh failed/, 'alert'], ['Deny access', /Permission denied/, 'alert'],
    ['Empty result', /No rows returned/, 'status']]) {
    await action(inner, name).click();
    assert.match(await summary.textContent(), message);
    assert.equal(await inner.locator('.card p[role=' + role + ']').count(), 1);
    assert.equal(await inner.locator('.value, td, .order-bar').count(), 0);
    assert.equal(await inner.getByText('Private note').filter({visible: true}).count(), 0);
    assert.equal(await inner.getByText(/Embedded rows/).count(), 0);
    assert.equal(await inner.getByRole('tab').count(), 0);
    assert.equal(await chips(inner).count(), 0);
    assert.equal(await dropdown(inner, 'Region').isDisabled(), true);
  }
  await action(inner, 'Refresh data').click();
  assert.equal(await summary.textContent(), ready);
  assert.equal(await focused(inner.getByRole('tab', {name: 'Revenue · USD'})), true);
  assert.equal(await action(inner, 'Refresh').getAttribute('aria-pressed'), 'true');
  await action(inner, 'Invalidate').click();
  assert.match(await summary.textContent(), /^Stale data/);
  await choose(inner, 'Region', 'South');
  assert.match(await summary.textContent(), /^Stale data.*10 matching rows/);
  assert.equal(await orders.locator('tbody tr').count(), 10);
});

test('layout, block, annotation and source inspection survive a saved round trip as plain text', async t => {
  const doc = example('linked-dashboard');
  const page = await load(t, '<!doctype html><script>window.openai={setWidgetState(m){window.saved=m;}}</script>' + fragment(doc, frame), 850);
  const markup = '<img src=x onerror=alert(1)>';
  await choose(page, 'Region', 'West');
  await expand(page, 'Adjust layout');
  const later = action(page, 'Move Total later');
  await later.press('Enter');
  assert.equal(await focused(later), true);
  await later.press('Enter');
  assert.equal(await focused(action(page, 'Move Total earlier')), true);
  await action(page, 'Resize Total · 4/12 columns').click();
  await page.getByLabel('Heading', {exact: true}).fill(markup);
  await choose(page, 'Chart', 'Table');
  await page.getByLabel('Note on this view').fill(markup);
  const {view} = await page.evaluate(() => window.saved.privateContent);
  assert.deepEqual(view.blocks, [{type: 'Breakdown', width: 8}, {type: 'Records', width: 12}, {type: 'Total', width: 6}]);

  const {inner} = await open(t, {state: view});
  assert.deepEqual(await inner.locator('.report-grid h2').allTextContents(), [markup, 'Records', 'Orders']);
  assert.deepEqual(await inner.locator('.report-grid > .card').evaluateAll(items => items.map(item => item.style.gridColumn)),
    ['span 8', 'span 12', 'span 6']);
  assert.equal(await inner.locator('.dashboard-note').textContent(), markup + 'Note for West · 2024-06-01 – 2024-06-30');
  assert.equal(await inner.locator('img').count(), 0);
  await expand(inner, 'Inspect source');
  assert.match(await inner.getByText(/^Sum of orders/).textContent(), /grouped by channel\. 10 of 30 source rows match West/);
});

test('standalone layout and block templates keep their shared controls working', async t => {
  const {inner, summary} = await open(t, {id: 'dashboard-layout'});
  const titles = () => inner.locator('.report-grid h2').allTextContents();
  await action(inner, 'Move Orders later').press('Enter');
  assert.deepEqual(await titles(), ['Revenue', 'Orders', 'Region']);
  assert.equal(await focused(action(inner, 'Move Orders later')), true);
  await action(inner, 'Resize Orders · 6/12 columns').press('Enter');
  assert.equal(await summary.textContent(), 'Orders · position 2 of 3, 8 columns');
  assert.equal(await focused(action(inner, 'Resize Orders · 8/12 columns')), true);

  const block = await open(t, {id: 'editable-block'});
  await block.inner.getByLabel('Heading', {exact: true}).fill('');
  assert.equal(await block.inner.getByRole('heading', {name: 'Untitled report'}).count(), 1);
  await choose(block.inner, 'Chart', 'Table');
  assert.equal(await block.inner.getByRole('table', {name: 'Breakdown'}).locator('tbody tr').count(), 3);
});

for (const touch of [false, true]) test('dashboard fits 320 px with long labels' + (touch ? ' and touch controls' : ''), async t => {
  const rows = uneven.map(row => ({...row, region: row.region + ' metropolitan distribution territory'}));
  const {inner, orders} = await open(t, {rows, width: 320, touch, state: {region: rows[0].region, from: '2025-01-01', note: 'Review '.repeat(30)}});
  await expand(inner, 'Adjust layout');
  await expand(inner, 'Inspect source');
  const [content, available] = await inner.locator('html').evaluate(root => [root.scrollWidth, root.clientWidth]);
  assert.ok(content <= available, content + ' > ' + available);
  const bounds = await inner.locator('button, input, select, textarea, .card').filter({visible: true}).evaluateAll(items =>
    items.filter(item => !item.closest('.scroll')).map(item => item.getBoundingClientRect().right));
  assert.ok(Math.max(...bounds) <= available);
  const cards = await inner.locator('.report-grid > .card').evaluateAll(items => items.map(item => item.getBoundingClientRect().left));
  assert.equal(new Set(cards).size, 1);
  assert.equal(await orders.locator('tbody tr').count(), 2);

  const sample = await open(t, {width: 320, touch});
  const hidden = await sample.inner.locator('.scroll').evaluate(item =>
    item.querySelector('tfoot td:last-child').getBoundingClientRect().right - item.getBoundingClientRect().right);
  assert.ok(hidden <= 0, 'the unfiltered revenue total is clipped by ' + hidden + ' px');
});

const orderList = {...samples.worklist, rowKey: 'Order'};

test('a row key keeps the selected record through reordering, sorting and filtering until it is removed', async t => {
  const reordered = {...orderList, rows: orderList.rows.toReversed()};
  const {inner} = await open(t, {id: 'worklist', data: reordered, state: {selected: 'OR-125', col: 2}});
  const detail = inner.locator('.record-detail'), pressed = inner.locator('tbody [aria-pressed=true]');
  const search = inner.getByRole('searchbox', {name: 'Find a record'});
  assert.match(await detail.textContent(), /^Record OR-125.*Online/);
  await inner.getByRole('button', {name: /^Units/}).click();
  await search.fill('online');
  assert.deepEqual(await names(pressed), ['View record OR-125']);
  await search.fill('retail');
  assert.equal(await detail.count(), 0);
  await search.fill('');
  assert.equal(await pressed.count(), 0);
  await action(inner, 'View record OR-127').click();
  assert.match(await detail.textContent(), /Returned/);

  const numbered = {columns: ['Id', 'Team'], rows: [[7, 'Search'], [0, 'Billing']], rowKey: 'Id'};
  for (const [data, selected, expected] of [
    [numbered, '0', /^Record 0.*Billing/],
    [numbered, 0, null], // A saved row position never matches a numeric key.
    [orderList, 'OR-999', null],
    [samples.worklist, 'OR-125', null],
    [samples.worklist, 1, /^Record 2.*OR-125/],
  ]) {
    const view = (await open(t, {id: 'worklist', data, state: {selected}})).inner.locator('.record-detail');
    assert.equal(await view.count(), expected ? 1 : 0);
    if (expected) assert.match(await view.textContent(), expected);
  }
});

test('a reporting window honors its earliest date, presets and saved fixed range', async t => {
  const data = {latest: '2024-06-30', earliest: '2024-06-10', presets: [1, 14, 90], defaultDays: 14};
  const {inner, summary} = await open(t, {id: 'date-range', data, state: {rolling: 30}});
  const from = inner.getByLabel('From', {exact: true});
  assert.match(await summary.textContent(), /^Rolling window · 2024-06-17 to 2024-06-30/);
  await action(inner, 'Last 90 days').click();
  assert.match(await summary.textContent(), /^Rolling window · 2024-06-10 to 2024-06-30/);
  await action(inner, 'Last 1 day').click();
  assert.equal(await from.inputValue(), '2024-06-30');
  await from.fill('2024-06-09');
  await action(inner, 'Apply dates').click();
  assert.equal(await inner.getByRole('alert').textContent(), 'Use ordered dates from 2024-06-10 through 2024-06-30.');
  await from.fill('2024-06-10');
  await action(inner, 'Apply dates').click();
  await action(inner, 'Refresh · add one day').click();
  assert.equal(await summary.textContent(), 'Fixed dates · 2024-06-10 to 2024-06-30 · Latest 2024-07-01');
  assert.equal(await inner.locator('[aria-pressed=true]').count(), 0);

  const stale = await open(t, {id: 'date-range', data, state: {rolling: 0, from: '2024-06-01', to: '2024-06-12'}});
  assert.match(await stale.summary.textContent(), /^Rolling window · 2024-06-17 to/);
  const early = await open(t, {id: 'date-range', data: {latest: '0001-02-01', presets: [3660]}});
  assert.match(await early.summary.textContent(), /^Rolling window · 0001-01-01 to 0001-02-01/);
});

// `from` and `revenue` are also names in the orders data. Here they are plain text and unformatted hours.
const support = {
  dimensions: [{key: 'from', label: 'Team'}, {key: 'urgent', label: 'Urgent'}, {key: 'billable', label: 'Billable'}],
  measure: {key: 'revenue', label: 'Hours'},
  rows: [
    {from: 'Search', urgent: 'Yes', billable: 'No', revenue: 0.25},
    {from: 'Search', urgent: 'No', billable: 'No', revenue: 0.5},
    {from: 'Payments', urgent: 'Yes', billable: 'Yes', revenue: 0},
  ],
};

test('filters and breakdowns accept other dimensions and measures without order wording or units', async t => {
  const {inner, summary} = await open(t, {id: 'filters', data: support, state: {from: 'Search', urgent: 'Maybe', region: 'North'}});
  const figures = () => inner.locator('.value').allTextContents();
  assert.deepEqual(await names(chips(inner)), ['Clear Team Search']);
  assert.deepEqual(await figures(), ['0.75', '0.75']);
  await choose(inner, 'Urgent', 'Yes');
  await choose(inner, 'Billable', 'Yes');
  assert.deepEqual(await chips(inner).allTextContents(), ['Team Search ×', 'Urgent Yes ×', 'Billable Yes ×']);
  assert.equal(await inner.getByText('No matching rows. Clear a filter.').count(), 1);
  await action(inner, 'Clear Billable Yes').click();
  assert.equal(await focused(dropdown(inner, 'Billable')), true);
  assert.deepEqual(await figures(), ['0.25', '0.75']);
  assert.equal(await summary.textContent(), '1 matching rows of 3.');
  assert.doesNotMatch(await inner.locator('#content').textContent(), /order|\$/i);

  const group = await open(t, {id: 'labeled-select', data: support, state: {group: 'region'}});
  const bars = () => group.inner.locator('.order-row').allTextContents();
  assert.equal(await dropdown(group.inner, 'Group by').inputValue(), 'from');
  assert.deepEqual(await bars(), ['Payments0', 'Search0.75']);
  assert.equal(await group.inner.locator('.order-bar').last().evaluate(bar => bar.style.width), '100%');
  await choose(group.inner, 'Group by', '');
  assert.deepEqual(await bars(), ['All rows0.75']);
  assert.doesNotMatch(await group.inner.locator('#content').textContent(), /order|\$/i);

  const sample = await open(t, {id: 'labeled-select', state: {group: 'missing'}});
  assert.equal(await dropdown(sample.inner, 'Group orders by').inputValue(), 'region');
  const starter = await open(t, {id: 'filters'});
  assert.deepEqual(await chips(starter.inner).allTextContents(), ['North ×', 'Online ×']);
});

test('optional dashboard settings reject unusable values and leave the starters valid', () => {
  for (const id of Object.keys(samples)) validate(id, samples[id]);
  const list = {columns: ['Id', 'Name', 'Name'], rows: [[1, 'a', 'x'], [2, 'b', 'y']]};
  validate('worklist', {...list, rowKey: 'Id'});
  for (const rowKey of ['Missing', 'Name', null, 0]) assert.throws(() => validate('worklist', {...list, rowKey}), /rowKey/);
  for (const key of ['1', null, '', true]) {
    assert.throws(() => validate('worklist', {...list, rows: [[1, 'a', 'x'], [key, 'b', 'y']], rowKey: 'Id'}), /Id column/);
  }

  const latest = '2024-06-30';
  validate('date-range', {latest, earliest: latest, presets: [14, 7], defaultDays: 7});
  for (const earliest of ['2024-07-01', '2024-02-31', '0000-01-01', null]) {
    assert.throws(() => validate('date-range', {latest, earliest}), /earliest/);
  }
  for (const presets of [[], [7, 7], [0], [1.5], ['7'], [3661], [1, 2, 3, 4, 5, 6, 7], null]) {
    assert.throws(() => validate('date-range', {latest, presets}), /presets/);
  }
  for (const defaultDays of [14, '7', null]) assert.throws(() => validate('date-range', {latest, defaultDays}), /defaultDays/);

  const {dimensions: [team, urgent], measure, rows} = support;
  for (const id of ['filters', 'labeled-select']) {
    validate(id, support);
    validate(id, {rows: samples.filters.rows, measure: {key: 'revenue', label: 'Revenue · USD'}});
    for (const dimensions of [[], [team, team], [team, {...urgent, label: 'Team'}], [{key: 'from'}], [null], null]) {
      assert.throws(() => validate(id, {...support, dimensions}), /dimensions/);
    }
    for (const value of [null, {key: 'revenue'}, 'revenue']) assert.throws(() => validate(id, {...support, measure: value}), /measure/);
    for (const row of [null, {...rows[0], from: ''}, {...rows[0], urgent: 1}, {...rows[0], revenue: -1}, {...rows[0], revenue: '4'}]) {
      assert.throws(() => validate(id, {...support, rows: [row]}), /rows/);
    }
    assert.throws(() => validate(id, {...support, measure: {...measure, key: 'toString'}}), /rows/);
  }
});
