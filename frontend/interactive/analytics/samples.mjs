const observations = Array.from({ length: 96 }, (_, index) => {
  const cluster = index % 3;
  const angle = index * 2.39996323;
  const radius = 0.4 + (index % 11) / 10;
  return {
    id: 'O-' + String(index + 1).padStart(2, '0'),
    x: +(18 + 23 * cluster + Math.cos(angle) * radius * 12).toFixed(1),
    y: +(27 + (cluster === 1 ? 37 : cluster * 8) + Math.sin(angle) * radius * 14).toFixed(1),
    group: ['North', 'Central', 'South'][cluster],
  };
});

const trend = [
  ['2026-05-01', 22], ['2026-05-02', 26], ['2026-05-03', null],
  ['2026-05-04', 23], ['2026-05-05', 29], ['2026-05-06', 25],
  ['2026-05-10', 34], ['2026-05-11', 31], ['2026-05-12', 42],
  ['2026-05-13', 35], ['2026-05-14', 39], ['2026-05-15', 43],
].map(([date, value]) => ({date, value}));

export const samples = {
  trend: { unit: 'Orders', rows: trend },
  difference: { unit: 'Orders', series: ['Online', 'In store'], rows: [
    ['2026-05-01', 24, 38], ['2026-05-04', 27, 36], ['2026-05-06', 31, 35], ['2026-05-08', 39, 33],
    ['2026-05-11', 46, 30], ['2026-05-13', 41, 34], ['2026-05-15', 35, 39], ['2026-05-18', 33, 45],
    ['2026-05-20', 40, 42], ['2026-05-22', 50, 37],
  ].map(([date, online, store]) => ({date, Online: online, 'In store': store})) },
  'ranked-bars': { unit: 'Thousands of USD', rows: [
    { id: 'service', label: 'Customer service and implementation', value: 17 },
    { id: 'retail', label: 'Retail partnerships', value: -8 },
    { id: 'direct', label: 'Direct sales', value: 24 },
    { id: 'online', label: 'Online subscriptions', value: 12 },
    { id: 'events', label: 'Events and sponsorships', value: -3 },
  ] },
  'grouped-bars': { unit: 'Orders', rows: [
    { label: 'North', Actual: 44, Target: 38 }, { label: 'Central', Actual: 30, Target: 37 },
    { label: 'South', Actual: 42, Target: 40 }, { label: 'West', Actual: 29, Target: 33 },
  ], series: ['Actual', 'Target'] },
  'stacked-allocation': { unit: 'Hours', series: ['Delivery', 'Support', 'Planning'], rows: [
    { label: 'Mon', Delivery: 12, Support: 6, Planning: 2 },
    { label: 'Tue', Delivery: 8, Support: 4, Planning: 4 },
    { label: 'Wed', Delivery: 10, Support: 2, Planning: 8 },
    { label: 'Thu', Delivery: 6, Support: 8, Planning: 6 },
    { label: 'Fri', Delivery: 8, Support: 8, Planning: 2 },
  ] },
  area: { unit: 'Requests', series: ['Direct', 'Partner', 'Organic'], rows: [
    ['2026-05-01', 18, 10, 13], ['2026-05-03', 24, 17, 14], ['2026-05-04', 26, 13, 19],
    ['2026-05-06', 31, 19, 18], ['2026-05-08', 30, 23, 22], ['2026-05-10', 35, 25, 28],
  ].map(([date, Direct, Partner, Organic]) => ({date, Direct, Partner, Organic})) },
  'mixed-time': { unit: 'Requests', rows: [
    ['2026-05-01', '2026-05-02', 19, 27], ['2026-05-02', '2026-05-04', 35, 31],
    ['2026-05-04', '2026-05-05', 26, 28], ['2026-05-07', '2026-05-10', 44, 34],
    ['2026-05-10', '2026-05-12', 32, 36], ['2026-05-12', '2026-05-13', 38, 36],
  ].map(([start, end, value, target]) => ({start, end, value, target})) },
  marimekko: { unit: 'Orders', series: ['Direct', 'Partner', 'Organic'], rows: [
    { label: 'North', Direct: 74, Partner: 25, Organic: 31 },
    { label: 'Central', Direct: 24, Partner: 65, Organic: 15 },
    { label: 'South', Direct: 23, Partner: 17, Organic: 46 },
  ] },
  distribution: { unit: 'Minutes', samples: [
    4, 5, 7, 8, 8, 9, 10, 10, 10, 11, 11, 11, 12, 12, 12, 12, 13,
    13, 13, 13, 13, 14, 14, 14, 14, 15, 15, 15, 16, 16, 16, 17, 18,
    18, 19, 20, 21, 22, 23, 26, 28, 30, 35, 38, 41,
  ], bins: [{ start: 0, end: 10, count: 6 }, { start: 10, end: 20, count: 29 },
    { start: 20, end: 30, count: 6 }, { start: 30, end: 45, count: 4 }] },
  scatter: { xUnit: 'Distance (km)', yUnit: 'Duration (min)', rows: [
    ...observations.slice(0, 27).map((row, index) => ({
      ...row, y: +(row.x * 0.65 + row.y * 0.25 + (index % 5 - 2) * 3).toFixed(1),
    })), { id: 'O-28', x: 52, y: 82, group: 'South' },
  ] },
  density: { xUnit: 'Easting', yUnit: 'Northing', rows: observations },
  matrix: { unit: 'Exceptions', rows: [
    ['Receiving', 'Mon', 3], ['Receiving', 'Tue', 8], ['Receiving', 'Wed', null],
    ['Receiving', 'Thu', 2], ['Receiving', 'Fri', 5], ['Packing', 'Mon', 0],
    ['Packing', 'Tue', 11], ['Packing', 'Wed', 7], ['Packing', 'Thu', 5], ['Packing', 'Fri', 6],
    ['Dispatch', 'Mon', 4], ['Dispatch', 'Tue', 8], ['Dispatch', 'Wed', 6],
    ['Dispatch', 'Thu', 3], ['Dispatch', 'Fri', 0],
  ].map(([row, column, value]) => ({row, column, value})) },
  facets: { unit: 'Orders', rows: [
    [24, 31, 26, 38, 33, 42], [18, 16, 24, 25, 21, 28], [12, 22, 16, 30, 28, 32],
  ].flatMap((values, index) => values.map((value, day) => ({
    region: ['North', 'Central', 'South'][index], date: '2026-05-0' + (day + 1), value,
  }))) },
  'custom-marks': { unit: 'Orders', rows: trend.filter(row => row.value !== null).map((row, index) => ({
    ...row, target: 24 + index,
  })) },
  box: { unit: 'Latency (ms)', groups: [
    { label: 'Standard', samples: [17, 19, 21, 21, 22, 23, 23, 25, 27, 28, 30, 31, 52] },
    { label: 'Priority', samples: [10, 12, 14, 15, 16, 16, 17, 19, 19, 20, 24, 35] },
  ], summaries: [
    { label: 'Standard', low: 17, q1: 21, median: 23, q3: 28, high: 31, count: 13, outliers: [52] },
    { label: 'Priority', low: 10, q1: 14.75, median: 16.5, q3: 19.25, high: 24, count: 12, outliers: [35] },
  ] },
  funnel: { unit: 'People', rows: [
    { label: 'Visited', value: 1200 }, { label: 'Started', value: 800 },
    { label: 'Qualified', value: null }, { label: 'Invited', value: 420 },
    { label: 'Returned', value: 450 }, { label: 'Waitlisted', value: 0 },
    { label: 'Onboarded', value: 0 },
  ] },
  pie: { unit: 'Orders', rows: [
    { label: 'Direct', value: 23 }, { label: 'Partner', value: 31 }, { label: 'Direct', value: 22 },
    { label: 'Organic', value: 19 }, { label: 'Referral', value: 5 },
  ] },
  sankey: { unit: 'Requests', rows: [
    { source: 'Direct', target: 'Review', value: 32 }, { source: 'Direct', target: 'Self-service', value: 13 },
    { source: 'Partner', target: 'Review', value: 20 }, { source: 'Partner', target: 'Self-service', value: 10 },
    { source: 'Review', target: 'Resolved', value: 37 }, { source: 'Review', target: 'Pending', value: 15 },
    { source: 'Self-service', target: 'Resolved', value: 18 }, { source: 'Self-service', target: 'Pending', value: 5 },
    { source: 'Partner', target: 'Pending', value: 0 },
  ], matrix: {
    labels: ['Direct', 'Partner', 'Review', 'Self-service', 'Resolved', 'Pending'],
    values: [
      [0, 0, 32, 13, 0, 0], [0, 0, 20, 10, 0, 0], [0, 0, 0, 0, 37, 15],
      [0, 0, 0, 0, 18, 5], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0],
    ],
  } },
  waterfall: { unit: 'Thousands of USD', opening: 10, ending: 16, rows: [
    { label: 'Revenue', value: 8 }, { label: 'Operating costs', value: -2 },
  ] },
  'paired-change': { unit: 'Minutes', rows: [
    { label: 'Receiving', before: 42, after: 27 }, { label: 'Packing', before: 31, after: 37 },
    { label: 'Dispatch', before: 28, after: 28 }, { label: 'Returns', before: 48, after: 32 },
  ] },
  agreement: { unit: 'Thousands of USD', rows: [
    { label: 'North', a: 27, b: 29 }, { label: 'Central', a: 34, b: 31 },
    { label: 'South', a: 42, b: 42 }, { label: 'West', a: 37, b: 48 },
    { label: 'Coastal', a: 51, b: 50 }, { label: 'Mountain', a: 23, b: 24 },
  ] },
  uncertainty: { unit: 'Conversion', successes: 78, sampleSize: 160, sensitivity: [
    { label: 'Conservative classification', successes: 66, sampleSize: 160 },
    { label: 'Inclusive classification', successes: 90, sampleSize: 160 },
  ] },
  frontier: { unit: 'Thousands of USD', rows: [
    { label: 'Maintain', cost: 12, benefit: 25 }, { label: 'Automate', cost: 25, benefit: 58 },
    { label: 'Outsource', cost: 27, benefit: 42 }, { label: 'Expand', cost: 44, benefit: 71 },
    { label: 'Rebuild', cost: 57, benefit: 86 },
  ] },
  'linked-tracks': { series: ['Lane 1', 'Lane 2', 'Lane 3'], rows: [
    [0, [1, 2, 3], [12, 13, 11]], [15, [1, 3, 2], [13, 11, 14]],
    [30, [2, 3, 1], [12, 12, 15]], [45, [2, 1, 3], [14, 16, 12]],
    [60, [1, 2, 3], [16, 15, 13]], [75, [2, 1, 3], [15, 17, 14]],
  ].map(([minute, position, pace]) => ({
    minute, drivers: position.map((rank, index) => ({
      driver: 'Lane ' + (index + 1), position: rank, pace: pace[index],
    })),
  })) },
  'mix-shift': { unit: 'Conversions', rows: [
    { label: 'Returning', before: { successes: 72, total: 90 }, after: { successes: 17, total: 20 } },
    { label: 'New', before: { successes: 3, total: 10 }, after: { successes: 28, total: 80 } },
  ] },
  'stock-flow': { unit: 'Items', opening: 4, rows: [
    { label: '08:00', arrivals: 8 }, { label: '09:00', arrivals: 12 },
    { label: '10:00', arrivals: 4 }, { label: '11:00', arrivals: 14 },
    { label: '12:00', arrivals: 5 }, { label: '13:00', arrivals: 0 },
  ] },
};

function requireThat(ok, message) {
  if (!ok) throw new Error(message);
}
const object = value => !!value && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
const num = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e12;
const natural = value => Number.isSafeInteger(value) && value >= 0 && num(value);
const nonnegative = value => num(value) && value >= 0;
const nullable = check => value => value === null || check(value);
const day = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const has = Object.hasOwn;

function array(value, name, check, minimum = 1, maximum = 600) {
  requireThat(Array.isArray(value) && value.length >= minimum && value.length <= maximum &&
    value.every(check), 'Invalid ' + name + '.');
  return value;
}
function fields(value, name, spec) {
  requireThat(object(value), 'Invalid ' + name + '.');
  for (const [key, check] of Object.entries(spec)) {
    requireThat(has(value, key) && check(value[key]), 'Invalid ' + name + ' ' + key + '.');
  }
  return value;
}
function unique(items, key, name) {
  requireThat(new Set(items.map(key)).size === items.length, 'Duplicate ' + name + '.');
  return items;
}
function rows(data, spec, key) {
  const items = array(data.rows, 'rows', object);
  items.forEach((row, index) => fields(row, 'row ' + (index + 1), spec));
  if (key) unique(items, key, 'row identifiers');
  return items;
}
function series(data, key, check, minimum = 1) {
  const keys = unique(array(data.series, 'series', value => text(value) && value !== key, minimum, 12), value => value, 'series labels');
  const spec = Object.fromEntries([[key, key === 'date' ? day : text], ...keys.map(value => [value, check])]);
  return rows(data, spec, row => row[key]);
}
function sampleCount(record) {
  fields(record, 'count', {successes: natural, sampleSize: value => natural(value) && value > 0});
  requireThat(record.successes <= record.sampleSize, 'Successes cannot exceed sample size.');
}
function flowRows(items) {
  const active = items.filter(row => row.value > 0);
  requireThat(active.length > 0, 'Add a positive flow.');
  const next = new Map();
  const degrees = new Map();
  for (const row of active) {
    if (!next.has(row.source)) next.set(row.source, []);
    next.get(row.source).push(row.target);
    if (!degrees.has(row.source)) degrees.set(row.source, 0);
    degrees.set(row.target, (degrees.get(row.target) ?? 0) + 1);
  }
  const ready = [...degrees.keys()].filter(id => degrees.get(id) === 0);
  let visited = 0;
  while (ready.length) {
    const id = ready.pop();
    visited++;
    for (const target of next.get(id) ?? []) {
      degrees.set(target, degrees.get(target) - 1);
      if (degrees.get(target) === 0) ready.push(target);
    }
  }
  requireThat(visited === degrees.size, 'Flows must not contain a directed cycle.');
}

export function validate(id, data) {
  requireThat(has(samples, id), 'Unknown analytics template.');
  requireThat(object(data), 'Enter an analytics data object.');
  for (const key of ['unit', 'xUnit', 'yUnit']) {
    if (has(data, key)) requireThat(text(data[key]), 'Invalid ' + key + '.');
  }
  switch (id) {
    case 'trend': rows(data, {date: day, value: nullable(num)}, row => row.date); break;
    case 'difference':
      series(data, 'date', nullable(num), 2);
      requireThat(data.series.length === 2, 'A difference chart compares exactly two series.'); break;
    case 'ranked-bars': rows(data, {id: text, label: text, value: num}, row => row.id); break;
    case 'grouped-bars': series(data, 'label', num, 2); break;
    case 'stacked-allocation': series(data, 'label', nonnegative); break;
    case 'area': series(data, 'date', nonnegative); break;
    case 'mixed-time': {
      const items = rows(data, {start: day, end: day, value: nonnegative, target: nonnegative}, row => row.start);
      requireThat(items.every(row => row.start < row.end), 'Each interval must end after its start.');
      break;
    }
    case 'marimekko': {
      const items = series(data, 'label', nonnegative);
      requireThat(items.some(row => data.series.some(key => row[key] > 0)), 'Add a positive component.');
      break;
    }
    case 'distribution': {
      requireThat(has(data, 'samples') || has(data, 'bins'), 'Add raw samples or pre-counted bins.');
      if (has(data, 'samples')) array(data.samples, 'raw samples', num, 1, 10000);
      if (has(data, 'bins')) {
        const bins = array(data.bins, 'pre-counted bins', object);
        bins.forEach(bin => fields(bin, 'bin', {start: num, end: num, count: natural}));
        const ordered = [...bins].sort((a, b) => a.start - b.start);
        requireThat(ordered.every((bin, i) => bin.start < bin.end && (i === 0 || ordered[i - 1].end <= bin.start)),
          'Bin boundaries must increase without overlapping.');
      }
      break;
    }
    case 'scatter':
    case 'density':
      fields(data, 'axes', {xUnit: text, yUnit: text});
      rows(data, {id: text, x: num, y: num, group: text}, row => row.id);
      break;
    case 'matrix':
      rows(data, {row: text, column: text, value: nullable(nonnegative)}, row => JSON.stringify([row.row, row.column]));
      requireThat(new Set(data.rows.map(row => row.row)).size * new Set(data.rows.map(row => row.column)).size <= 600,
        'The matrix exceeds 600 cells.');
      break;
    case 'facets':
      rows(data, {date: day, region: text, value: num}, row => JSON.stringify([row.region, row.date])); break;
    case 'custom-marks': rows(data, {date: day, value: num, target: num}, row => row.date); break;
    case 'box': {
      requireThat(has(data, 'groups') || has(data, 'summaries'), 'Add raw groups or five-number summaries.');
      if (has(data, 'groups')) {
        const groups = unique(array(data.groups, 'sample groups', object), row => row.label, 'sample group');
        for (const group of groups) {
          fields(group, 'group', {label: text});
          array(group.samples, 'group samples', num, 1, 10000);
        }
      }
      if (has(data, 'summaries')) {
        const summaries = unique(array(data.summaries, 'summaries', object), row => row.label, 'summary label');
        for (const summary of summaries) {
          fields(summary, 'five-number summary', {label: text, low: num, q1: num, median: num, q3: num, high: num});
          const values = ['low', 'q1', 'median', 'q3', 'high'].map(key => summary[key]);
          requireThat(values.every((value, i) => i === 0 || value >= values[i - 1]), 'Summary numbers must be ordered.');
          if (has(summary, 'count')) requireThat(natural(summary.count), 'Invalid summary count.');
          if (has(summary, 'outliers')) array(summary.outliers, 'outliers', num, 0);
        }
      }
      break;
    }
    case 'funnel': rows(data, {label: text, value: nullable(nonnegative)}, row => row.label); break;
    case 'pie': {
      const slices = rows(data, {label: text, value: nonnegative});
      requireThat(slices.some(row => row.value > 0), 'Pie requires a positive total.');
      if (has(data, 'options')) {
        requireThat(object(data.options), 'Invalid pie options.');
        const spec = {innerRadius: value => num(value) && (value === 0 || (value >= 0.15 && value <= 0.85)),
          startAngle: value => num(value) && Math.abs(value) <= 180, sweep: value => num(value) && Math.abs(value) <= 360,
          center: value => Array.isArray(value) && value.length === 2 && value.every(n => num(n) && n >= 0.1 && n <= 0.9)};
        for (const [key, check] of Object.entries(spec)) {
          if (has(data.options, key)) requireThat(check(data.options[key]), 'Invalid pie ' + key + '.');
        }
      }
      break;
    }
    case 'sankey': {
      requireThat(has(data, 'rows') || has(data, 'matrix'), 'Add flow rows or a flow matrix.');
      if (has(data, 'rows')) flowRows(rows(data, {source: text, target: text, value: nonnegative}));
      if (has(data, 'matrix')) {
        requireThat(object(data.matrix), 'Invalid flow matrix.');
        const labels = unique(array(data.matrix.labels, 'matrix labels', text, 2, 40), value => value, 'matrix labels');
        const values = array(data.matrix.values, 'matrix rows', Array.isArray, labels.length, labels.length);
        const links = values.flatMap((row, i) =>
          array(row, 'matrix values', nonnegative, labels.length, labels.length).map((value, j) =>
            ({source: labels[i], target: labels[j], value})));
        flowRows(links);
      }
      break;
    }
    case 'waterfall':
      fields(data, 'balance', {opening: num});
      if (has(data, 'ending')) requireThat(num(data.ending), 'Invalid ending balance.');
      rows(data, {label: text, value: num}); break;
    case 'paired-change': rows(data, {label: text, before: num, after: num}, row => row.label); break;
    case 'agreement': rows(data, {label: text, a: num, b: num}, row => row.label); break;
    case 'uncertainty':
      sampleCount(data);
      for (const item of unique(array(data.sensitivity, 'sensitivity assumptions', object), row => row.label, 'assumptions')) {
        fields(item, 'assumption', {label: value => text(value) && value !== 'Observed'});
        sampleCount(item);
      }
      break;
    case 'frontier': rows(data, {label: text, cost: nonnegative, benefit: num}, row => row.label); break;
    case 'linked-tracks': {
      const names = unique(array(data.series, 'driver names', text, 1, 12), value => value, 'driver names');
      const points = rows(data, {minute: nonnegative, drivers: Array.isArray}, row => row.minute);
      for (const point of points) {
        const drivers = unique(array(point.drivers, 'drivers', object, names.length, names.length), row => row.driver, 'driver');
        for (const driver of drivers) fields(driver, 'driver',
          {driver: value => names.includes(value), position: value => natural(value) && value > 0 && value <= names.length, pace: nonnegative});
        unique(drivers, driver => driver.position, 'driver rank');
      }
      break;
    }
    case 'mix-shift': {
      const segments = rows(data, {label: text, before: object, after: object}, row => row.label);
      for (const row of segments) {
        for (const period of ['before', 'after']) {
          const values = fields(row[period], 'audience segment', {successes: natural, total: value => natural(value) && value > 0});
          requireThat(values.successes <= values.total, 'Conversions cannot exceed audience size.');
        }
      }
      break;
    }
    case 'stock-flow':
      fields(data, 'opening backlog', {opening: natural});
      rows(data, {label: text, arrivals: natural}, row => row.label); break;
  }
}
