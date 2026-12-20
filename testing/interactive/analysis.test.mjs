import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { runner } from '../../frontend/interactive/build.mjs';
import { htmlEntries } from '../../frontend/interactive/catalog.mjs';
import { playback } from '../../frontend/interactive/player.mjs';
import { example } from '../../frontend/interactive/profiles.mjs';
import { samples as analytics, validate as validateAnalytics } from '../../frontend/interactive/analytics/samples.mjs';
import { samples as maps, validate as validateMap } from '../../frontend/interactive/maps/samples.mjs';

const frames = new Map();
let browser;
let directory;

before(async () => {
  directory = await mkdtemp(join(tmpdir(), 'studio-chart-contracts-'));
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  if (directory) await rm(directory, {recursive: true, force: true});
});

async function open(t, id, {data, state = {}, width = 850} = {}) {
  const group = htmlEntries.find(entry => entry.id === id).group;
  if (!frames.has(group)) frames.set(group, await runner(group));
  const doc = example(id);
  if (data) doc.data = data;
  const target = join(directory, id + '.html');
  await writeFile(target, playback(doc, state, 'all', frames.get(group)));
  const context = await browser.newContext({offline: true, viewport: {width, height: 800}});
  const page = await context.newPage();
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(pathToFileURL(target).href);
  const inner = page.frameLocator('iframe');
  const summary = inner.getByRole('status');
  await inner.locator('#summary[role=status]:not(:empty)').waitFor();
  return {page, inner, summary};
}

function select(inner, label, key) {
  return inner.getByLabel(label, {exact: true}).selectOption(key);
}

function entry(inner, title, label) {
  return inner.getByRole('table', {name: title}).getByRole('button', {name: label, exact: true});
}

test('analytics and maps cover the registry and validate distinct supported source forms', () => {
  for (const [group, data, validate] of [['analytics', analytics, validateAnalytics], ['maps', maps, validateMap]]) {
    assert.deepEqual(Object.keys(data).sort(), htmlEntries.filter(entry => entry.group === group).map(entry => entry.id).sort());
    for (const [id, value] of Object.entries(data)) {
      validate(id, value);
      assert.throws(() => validate(id, null));
      assert.throws(() => validate(id, {}));
    }
  }
  validateAnalytics('box', {summaries: analytics.box.summaries});
  validateAnalytics('distribution', {bins: analytics.distribution.bins});
  validateAnalytics('sankey', {matrix: analytics.sankey.matrix});
  assert.throws(() => validateAnalytics('pie', {rows: [{label: 'Empty', value: 0}]}), /positive total/);
  assert.throws(() => validateAnalytics('sankey', {rows: [
    {source: 'A', target: 'B', value: 2}, {source: 'B', target: 'A', value: 2},
  ]}), /cycle/);
  assert.throws(() => validateAnalytics('trend', {rows: [{date: '2026-02-31', value: 0}]}), /date/);
  assert.throws(() => validateMap('technical-illustration', {...maps['technical-illustration'],
    backdrop: 'https://example.test/illustration.svg'}), /backdrop/);
});

test('difference regions meet at the interpolated crossing and stay open across a missing value', async t => {
  const rows = [['01', 10, 20], ['05', 40, 10], ['06', 30, 15], ['07', null, 18], ['08', 12, 22], ['09', 15, 15], ['10', 24, 18]]
    .map(([day, A, B]) => ({date: '2026-05-' + day, A, B}));
  const {inner, summary} = await open(t, 'difference', {data: {unit: 'Orders', series: ['A', 'B'], rows}, width: 360});
  const regions = inner.locator('path[data-leader]');
  assert.equal(await inner.getByText('B by 10', {exact: true}).count(), 1);
  assert.deepEqual(await regions.evaluateAll(items => items.map(item => item.dataset.leader)), ['B', 'A', 'B', 'A']);
  const fills = await regions.evaluateAll(items => items.map(item => item.getAttribute('fill')));
  assert.match(fills[0], /^url\(#/);
  assert.notEqual(fills[0], fills[1]);
  // A − B moves from −10 to +30 over four days, so the first crossing falls one quarter of the way, at 17.5.
  const circles = await inner.locator('g.ana-mark circle').evaluateAll(items => items.map(item => [+item.getAttribute('cx'), +item.getAttribute('cy')]));
  const crossings = await inner.locator('.ana-crossing').evaluateAll(items => items.map(item => [+item.getAttribute('cx'), +item.getAttribute('cy')]));
  assert.equal(crossings.length, 2);
  for (const axis of [0, 1]) {
    assert.ok(Math.abs(crossings[0][axis] - (circles[0][axis] * 0.75 + circles[1][axis] * 0.25)) < 1e-6);
    assert.ok(Math.abs(crossings[1][axis] - circles[4][axis]) < 1e-6);
  }
  await entry(inner, 'Paired values', '2026-05-01').press('Enter');
  assert.match(await summary.textContent(), /A 10 · B 20 · Gap −10 orders/);
  await inner.getByRole('button', {name: 'May 7, A Unmeasured, B 18, gap Unavailable', exact: true}).press('Enter');
  assert.match(await summary.textContent(), /A Unmeasured · B 18 · Gap Unavailable/);
  assert.throws(() => validateAnalytics('difference', {series: ['A', 'B', 'C'], rows: [{date: '2026-05-01', A: 1, B: 2, C: 3}]}), /exactly two/);
});

test('stacked allocation reports both denominators after excluding a component', async t => {
  const {inner, summary} = await open(t, 'stacked-allocation');
  await inner.getByRole('checkbox', {name: 'Support'}).uncheck();
  await select(inner, 'Scale', 'visible');
  assert.match(await summary.textContent(), /14 visible hours · 100% of the visible total/);
  const monday = inner.getByRole('table', {name: 'Allocation'}).locator('tbody tr').first();
  assert.deepEqual(await monday.getByRole('cell').allTextContents(), ['85.7%', '14.3%', '14', '20']);
  await select(inner, 'Scale', 'fixed');
  assert.match(await summary.textContent(), /14 visible hours of 20 original · 30% excluded/);
  assert.deepEqual(await monday.getByRole('cell').allTextContents(), ['60%', '10%', '14', '20']);
});

test('histogram changes raw bin width without losing observations and leaves aggregate bins intact', async t => {
  const {inner, summary} = await open(t, 'distribution');
  const table = inner.getByRole('table', {name: 'Histogram bins'});
  const total = async () => (await table.getByRole('cell').allTextContents()).reduce((sum, cell) => sum + Number(cell), 0);
  assert.equal(await total(), analytics.distribution.samples.length);
  await select(inner, 'Raw bin width', '12');
  assert.equal(await table.getByRole('row').count(), 13);
  assert.equal(await total(), analytics.distribution.samples.length);
  await select(inner, 'Source', 'stored');
  const aggregateRows = await table.getByRole('row').allTextContents();
  await select(inner, 'Raw bin width', '4');
  assert.deepEqual(await table.getByRole('row').allTextContents(), aggregateRows);
  assert.match(await summary.textContent(), /45 observations total/);
});

test('unequal intervals stay proportional and a missing heatmap value remains distinct from zero', async t => {
  const {inner} = await open(t, 'mixed-time', {width: 360});
  const widths = await inner.locator('rect.ana-mark').evaluateAll(items => items.slice(0, 2).map(item => +item.getAttribute('width')));
  assert.ok(Math.abs(widths[1] / widths[0] - 2) < 1e-6);
  const heatmap = await open(t, 'matrix');
  await entry(heatmap.inner, 'Cell values', 'Receiving · Wed').press('Enter');
  assert.match(await heatmap.summary.textContent(), /Unmeasured/);
  await entry(heatmap.inner, 'Cell values', 'Packing · Mon').press('Enter');
  assert.match(await heatmap.summary.textContent(), /0 exceptions/);
  const missing = heatmap.inner.getByRole('button', {name: 'Receiving, Wed, Unmeasured', exact: true});
  assert.match(await missing.getAttribute('class'), /ana-missing/);
});

test('scatter keyboard selection and linked row survive a phone resize', async t => {
  const {inner, page, summary} = await open(t, 'scatter');
  const point = inner.getByRole('button', {name: /^O-28, South,/});
  await point.press('Enter');
  assert.match(await summary.textContent(), /O-28 · South.*82/);
  await page.setViewportSize({width: 360, height: 800});
  await inner.locator('svg[width^="3"], svg[width^="2"]').first().waitFor();
  assert.equal(await entry(inner, 'Observations', 'O-28').getAttribute('aria-pressed'), 'true');
  assert.equal(await point.getAttribute('aria-pressed'), 'true');
  assert.equal(await point.evaluate(item => item === item.ownerDocument.activeElement), true);
});

test('grouped comparisons use neutral controls for custom series', async t => {
  const data = {unit:'Tickets', series:['Open','Resolved'], rows:[
    {label:'East', Open:8, Resolved:6}, {label:'West', Open:3, Resolved:4},
  ]};
  const {inner} = await open(t, 'grouped-bars', {data});
  assert.equal(await inner.locator('option:checked').first().textContent(), 'All series');
});

test('density regions keep their count in dot, hexagon and contour modes', async t => {
  const {inner, summary} = await open(t, 'density');
  await entry(inner, 'Region counts', 'West').click();
  const baseline = await summary.textContent();
  for (const mode of ['hex', 'density', 'dots']) {
    await select(inner, 'Display', mode);
    assert.equal(await summary.textContent(), baseline);
    assert.ok(await inner.locator('.ana-plot-layer path,.ana-plot-layer circle').count() > 2);
  }
});

test('funnel distinguishes increases, a zero denominator and an unmeasured stage', async t => {
  const {inner, summary} = await open(t, 'funnel');
  await entry(inner, 'Funnel stages', 'Returned').press('Enter');
  assert.match(await summary.textContent(), /107\.1% · Change \+30/);
  await entry(inner, 'Funnel stages', 'Onboarded').press('Enter');
  assert.match(await summary.textContent(), /0 · Conversion Unavailable · Change 0/);
  await entry(inner, 'Funnel stages', 'Qualified').press('Enter');
  assert.match(await summary.textContent(), /Unmeasured · Conversion Unavailable/);
});

test('pie aggregates duplicate rows and preserves amounts across display changes', async t => {
  const {inner, summary} = await open(t, 'pie', {data: {...analytics.pie, options: {innerRadius: 0.36, center: [0.48, 0.52],
    startAngle: 37, sweep: -240}}});
  const table = inner.getByRole('table', {name: 'Composition'});
  const baseline = await table.getByRole('row').allTextContents();
  assert.match(await summary.textContent(), /Direct · 45 of 100 orders · 45%/);
  const before = await inner.locator('path.ana-mark').first().getAttribute('d');
  await select(inner, 'Center', 'pie');
  assert.notEqual(await inner.locator('path.ana-mark').first().getAttribute('d'), before);
  assert.deepEqual(await table.getByRole('row').allTextContents(), baseline);
});

test('Sankey selections report stage totals, clear by Escape and reconcile matrix inputs', async t => {
  const {inner, summary} = await open(t, 'sankey');
  const totals = inner.getByRole('table', {name: 'Stage totals'});
  const baseline = await totals.getByRole('row').allTextContents();
  await entry(inner, 'Flows', 'Direct → Review').press('Enter');
  assert.match(await summary.textContent(), /Review totals 52 in and 52 out/);
  await entry(inner, 'Flows', 'Direct → Review').press('Escape');
  assert.match(await summary.textContent(), /8 nonzero links/);
  await select(inner, 'Input', 'matrix');
  await select(inner, 'Links', 'stroke');
  assert.deepEqual(await totals.getByRole('row').allTextContents(), baseline);
  assert.equal(await inner.locator('path.ana-flow-stroke').count(), 8);
});

test('contribution waterfall preserves reconciliation and explains a focused axis', async t => {
  const {inner, summary} = await open(t, 'waterfall');
  assert.match(await summary.textContent(), /Ending balance · 16/);
  assert.deepEqual(await inner.getByRole('table', {name: 'Balance reconciliation'}).getByRole('cell').allTextContents(),
    ['—', '10', '+8', '18', '−2', '16', '—', '16']);
  await select(inner, 'Balance axis', 'focused');
  assert.equal(await inner.getByText('The axis starts at a displayed bound.', {exact: false}).count(), 1);
});

test('frontier empty state and stock-flow balance remain correct at zero capacity or budget', async t => {
  const frontier = await open(t, 'frontier', {state: {budget: 0}});
  assert.match(await frontier.summary.textContent(), /No eligible option · Budget 0 · Lowest cost 12/);
  assert.equal(await frontier.inner.locator('[aria-pressed=true]').count(), 0);
  const flow = await open(t, 'stock-flow', {state: {capacity: 0}});
  assert.match(await flow.summary.textContent(), /4 opening \+ 8 arrivals − 0 processed = 12 ending · First limiting interval 08:00/);
  const cells = await flow.inner.getByRole('table', {name: 'Backlog reconciliation'}).getByRole('cell').allTextContents();
  for (let i = 0; i < cells.length; i += 4) {
    const [opening, arrivals, processed, closing] = cells.slice(i, i + 4).map(Number);
    assert.equal(opening + arrivals - processed, closing);
  }
});

test('region map exposes attribution and separates no join from a zero measure', async t => {
  const {inner, summary} = await open(t, 'region-map');
  await inner.getByRole('button', {name: 'High Ridge · Missing coverage data', exact: true}).press('Enter');
  assert.match(await summary.textContent(), /High Ridge · Missing coverage data/);
  await inner.getByRole('button', {name: 'South Bay', exact: true}).click();
  assert.match(await summary.textContent(), /South Bay · 0 sites/);
  assert.match(await inner.getByText(/^Boundary source/).textContent(), /Studio demonstration geography · Vintage 2026 edition/);
});

test('tree collapse hides descendants and a workflow branch updates the diagram and outline', async t => {
  const tree = await open(t, 'tree');
  await tree.inner.getByRole('button', {name: 'Collapse Content systems', exact: true}).press('Enter');
  assert.equal(await tree.inner.getByRole('button', {name: 'Catalogue', exact: true}).count(), 0);
  await tree.inner.getByRole('button', {name: 'Expand Content systems', exact: true}).press('Enter');
  assert.equal(await tree.inner.getByRole('button', {name: 'Catalogue', exact: true}).count(), 1);
  const process = await open(t, 'process', {width: 360});
  await process.inner.getByRole('button', {name: 'Begin review', exact: true}).press('Enter');
  await process.inner.getByRole('button', {name: 'Changes required', exact: true}).press('Enter');
  assert.match(await process.summary.textContent(), /Request edits/);
  assert.deepEqual(await process.inner.locator('.map-outline li').allTextContents(),
    ['Submit listing', 'Review candidate', 'Request edits']);
  assert.equal(await process.inner.locator('.map-wire-active').count(), 4);
});

test('timeline keyboard and record selection remain linked to their details', async t => {
  const timeline = await open(t, 'timeline', {width: 360});
  const list = timeline.inner.getByRole('list', {name: 'Release milestones'});
  await list.getByRole('button', {name: 'Scope agreed'}).press('End');
  const release = list.getByRole('button', {name: 'General release'});
  assert.equal(await release.evaluate(item => item.ownerDocument.activeElement === item), true);
  await release.press('Enter');
  assert.match(await timeline.summary.textContent(), /General release · Jun 21, 2026/);
  assert.match(await timeline.inner.locator('.map-dependencies').textContent(), /Pilot release/);
  const sequence = await open(t, 'screen-sequence', {width: 360});
  await select(sequence.inner, 'Record', 'quarry');
  await sequence.inner.getByRole('button', {name: 'Pending update'}).press('Enter');
  assert.match(await sequence.summary.textContent(), /Quarry Reports · Access level · Editor → Viewer/);
  await sequence.inner.getByRole('button', {name: 'Access history'}).press('Enter');
  assert.match(await sequence.summary.textContent(), /Quarry Reports · Access level · Viewer/);
  assert.equal(await sequence.inner.getByLabel('Record', {exact: true}).inputValue(), 'quarry');
});

test('switching uncertainty methods and audience weights updates the displayed arithmetic', async t => {
  const interval = await open(t, 'uncertainty');
  assert.match(await interval.summary.textContent(), /95% Wilson confidence interval · 41.1%–56.4% · Observed 48.8% · 78 of 160/);
  await select(interval.inner, 'Interval method', 'sensitivity');
  assert.match(await interval.summary.textContent(), /Sensitivity range · 41.3%–56.3%/);
  const mix = await open(t, 'mix-shift');
  assert.match(await mix.summary.textContent(), /Adjusted overall · 75% → 80% · Fixed weights sum to 100%/);
  await select(mix.inner, 'Audience weights', 'observed');
  assert.match(await mix.summary.textContent(), /Observed overall · 75% → 45%/);
});

test('linked tracks agree on scrubbed time and preserve overall rank history after filtering pace', async t => {
  const {inner, summary} = await open(t, 'linked-tracks');
  const slider = inner.getByRole('slider', {name: 'Time', exact: true});
  await slider.press('End');
  assert.match(await summary.textContent(), /75 min · Leader Lane 2/);
  const history = inner.getByRole('group', {name: 'Overall position · rank', exact: true});
  const pace = inner.getByRole('group', {name: 'Selected drivers · pace', exact: true});
  const scrubLine = async chart => chart.locator('line[stroke-dasharray="5 3"]').getAttribute('x1');
  assert.equal(await scrubLine(history), await scrubLine(pace));
  const lines = chart => chart.locator(':scope > path').evaluateAll(elements => elements.map(item => item.getAttribute('d')));
  const positions = await lines(history);
  assert.equal(positions.length, 3);
  await inner.getByRole('checkbox', {name: 'Lane 2'}).uncheck();
  assert.equal((await lines(pace)).length, 2);
  assert.deepEqual(await lines(history), positions);
  assert.match(await summary.textContent(), /75 min · Leader Lane 2/);
});

test('projected location coordinates and illustrated component connectors survive mobile reflow', async t => {
  const point = await open(t, 'point-map', {width: 360});
  await point.inner.getByRole('button', {name: /^River junction,/}).press('Enter');
  assert.match(await point.summary.textContent(), /River junction · Longitude -1.6° · Latitude 46.3°/);
  const system = await open(t, 'technical-illustration');
  await system.inner.getByRole('group', {name: 'System components and connections'})
    .getByRole('button', {name: 'Renderer', exact: true}).press('Enter');
  assert.match(await system.summary.textContent(), /Renderer · The renderer combines/);
  const connection = async () => system.inner.locator('path.map-wire').first().getAttribute('d');
  const desktop = await connection();
  await system.page.setViewportSize({width: 360, height: 800});
  await system.inner.locator('svg[width^="3"], svg[width^="2"]').first().waitFor();
  assert.notEqual(await connection(), desktop);
  const endpoints = await system.inner.locator('svg').evaluate(svg => {
    const source = svg.querySelector('[aria-label=Browser] rect');
    const target = svg.querySelector('[aria-label="Preview frame"] rect');
    const wire = svg.querySelector('path.map-wire');
    return [wire.getPointAtLength(0).y, Number(source.getAttribute('y')) + Number(source.getAttribute('height')),
      wire.getPointAtLength(wire.getTotalLength()).y, Number(target.getAttribute('y'))];
  });
  assert.equal(endpoints[0], endpoints[1]);
  assert.equal(endpoints[2], endpoints[3]);
  assert.match(await system.summary.textContent(), /Renderer · The renderer combines/);
});
