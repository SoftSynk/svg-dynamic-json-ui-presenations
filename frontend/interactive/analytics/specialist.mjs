import { arc, extent, pie as layoutPie, quantileSorted, scaleBand, sum } from 'd3';
import { sankey as layoutSankey, sankeyLinkHorizontal } from 'd3-sankey';
import { axes, band, color, label, list, measured, number, percent, point, range, rect, rule, signed, svg, unit } from './plot.mjs';

function summarize(group, method) {
  const values = [...group.samples].sort((a, b) => a - b);
  const [q1, median, q3] = [0.25, 0.5, 0.75].map(q => quantileSorted(values, q));
  const margin = 1.5 * (q3 - q1);
  const limits = method === 'all' ? extent(values) : method === 'percentile' ?
    [quantileSorted(values, 0.05), quantileSorted(values, 0.95)]
    : extent(values.filter(value => value >= q1 - margin && value <= q3 + margin));
  return {label: group.label, q1, median, q3, low: limits[0], high: limits[1], count: values.length,
    outliers: values.filter(value => value < limits[0] || value > limits[1])};
}

export function box(view, data) {
  const hasRaw = !!data.groups?.length;
  if (hasRaw && data.summaries?.length) view.select('source', 'Input', [['raw', 'Raw samples'], ['summary', 'Supplied summaries']]);
  if (hasRaw) view.select('whiskers', 'Raw whiskers', [['tukey', 'Tukey (1.5 × IQR)'], ['all', 'Minimum and maximum'],
    ['percentile', '5th and 95th percentiles']]);
  return view.draw(() => {
    const supplied = !hasRaw || view.get('source') === 'summary';
    const method = view.get('whiskers', 'tukey');
    const rows = supplied ? data.summaries : data.groups.map(group => summarize(group, method));
    const selected = rows.find(row => row.label === view.get('group')) ?? rows[0];
    const selectedOutlier = view.get('outlier');
    const choose = group => view.update({group, outlier: null});
    const chart = view.chart('Grouped box and whisker plot', 105 + rows.length * 56,
      {left: Math.min(view.width * 0.34, 145), bottom: 51});
    const x = range(rows.flatMap(row => [row.low, row.high, ...(row.outliers ?? [])]), {zero: false})
      .range([chart.left, chart.right]);
    const y = scaleBand(rows.map(row => row.label), [chart.top, chart.bottom]).padding(0.42);
    band(chart.root, 0, y(selected.label) - y.step() * 0.16, chart.width, y.bandwidth() + y.step() * 0.32);
    axes(chart.root, x, null, chart, {xText: unit(data)});
    rows.forEach((row, index) => {
      const mid = y(row.label) + y.bandwidth() / 2;
      svg('text', chart.root, {x: chart.left - 8, y: mid, 'text-anchor': 'end', 'dominant-baseline': 'middle',
        class: 'ana-label'}, label(row.label, chart.left - 10));
      const tip = svg('g', chart.root, {class: 'ana-banded'});
      const style = {stroke: color(index), 'stroke-width': 1.5};
      rule(tip, x(row.low), mid, x(row.high), mid, style);
      for (const value of [row.low, row.high]) rule(tip, x(value), mid - 7, x(value), mid + 7, style);
      rect(tip, x(row.q1), y(row.label), Math.max(2, x(row.q3) - x(row.q1)), y.bandwidth(),
        {fill: 'var(--surface)', rx: 4});
      rect(tip, x(row.q1), y(row.label), Math.max(2, x(row.q3) - x(row.q1)), y.bandwidth(),
        {fill: color(index), 'fill-opacity': 0.24, stroke: color(index), 'stroke-width': 1.5, rx: 4});
      rule(tip, x(row.median), y(row.label), x(row.median), y(row.label) + y.bandwidth(),
        {stroke: color(index), 'stroke-width': 3.5});
      view.mark(tip, row.label, row.label + ', median ' + number(row.median) + ', sample size ' +
        (row.count ?? 'unavailable'), selected.label, choose);
      for (const [i, value] of (row.outliers ?? []).entries()) {
        const id = JSON.stringify([row.label, i]);
        view.mark(point(chart.root, x(value), mid, {class: 'ana-hollow', stroke: color(index)}), id,
          row.label + ' outlier ' + number(value), selectedOutlier, key => view.update({group: row.label, outlier: key}));
      }
    });
    const outlier = rows.flatMap(row => (row.outliers ?? []).map((value, i) => ({row, value, id: JSON.stringify([row.label, i])})))
      .find(item => item.id === selectedOutlier);
    view.detail((outlier ? outlier.row.label + ' · Outlier ' + number(outlier.value) + ' · ' : '') +
      selected.label + ' · Median ' + number(selected.median) + ' · Quartiles ' + number(selected.q1) + '–' +
      number(selected.q3) + ' · Whiskers ' + number(selected.low) + '–' + number(selected.high) +
      ' · n = ' + (selected.count ?? 'unavailable'));
    view.note(supplied ? 'Whiskers and quartiles are supplied with the data.' :
      'Quartiles use linear interpolation. Markers beyond the whisker caps are individual observations.');
    view.table('Group summaries', ['Group', 'Low', 'Q1', 'Median', 'Q3', 'High', 'Count', 'Outliers'], rows.map(row => [
      row.label, row.label, ...[row.low, row.q1, row.median, row.q3, row.high].map(number), row.count ?? '—',
      row.outliers?.length ? row.outliers.map(number).join(', ') : '—',
    ]), selected.label, choose);
  });
}

export function funnel(view, data) {
  const rows = data.rows.map((row, i) => {
    const previous = data.rows[i - 1]?.value;
    return {...row, conversion: previous > 0 && row.value !== null ? row.value / previous : null,
      difference: typeof previous === 'number' && row.value !== null ? row.value - previous : null};
  });
  const max = Math.max(1, ...rows.map(row => row.value ?? 0));
  const rate = value => value === null ? 'Unavailable' : percent(value);
  view.select('label', 'Bar labels', [['count', 'Entrants'], ['rate', 'Step conversion']]);
  return view.draw(() => {
    const selected = rows.find(row => row.label === view.get('selected')) ?? rows[1] ?? rows[0];
    const choose = key => view.set('selected', key);
    const chart = view.chart('Stages in the order they were measured', 45 + rows.length * 42,
      {left: Math.min(view.width * 0.34, 137), right: 25, top: 15, bottom: 30});
    const y = scaleBand(rows.map(row => row.label), [chart.top, chart.bottom]).padding(0.22);
    band(chart.root, 0, y(selected.label) - y.step() * 0.09, chart.width, y.bandwidth() + y.step() * 0.18);
    const middle = (chart.left + chart.right) / 2;
    for (const row of rows) {
      const mid = y(row.label) + y.bandwidth() / 2;
      const width = (chart.right - chart.left) * (row.value ?? 0) / max;
      svg('text', chart.root, {x: chart.left - 8, y: mid, 'text-anchor': 'end', 'dominant-baseline': 'middle',
        class: 'ana-label'}, label(row.label, chart.left - 10));
      const mark = rect(chart.root, middle - Math.max(3, width) / 2, y(row.label), Math.max(3, width), y.bandwidth(), {
        rx: 5, fill: row.difference > 0 ? color(1) : color(0), class: 'ana-banded' + (row.value === null ? ' ana-missing' : ''),
      });
      view.mark(mark, row.label, row.label + ', ' + measured(row.value) + ', conversion ' + rate(row.conversion), selected.label, choose);
      const text = view.get('label') === 'rate' ? rate(row.conversion) : measured(row.value);
      // A label that would spill over a narrow bar sits beside it instead.
      const inside = width > text.length * 7 + 14;
      svg('text', chart.root, {x: inside ? middle : middle + Math.max(3, width) / 2 + 8, y: mid,
        'text-anchor': inside ? 'middle' : 'start', 'dominant-baseline': 'middle',
        class: 'ana-label ana-node-text ' + (inside ? 'ana-on-fill' : 'ana-strong')}, text);
    }
    view.legend([['Entrants', color(0)], ['Increase from prior stage', color(1)], ['Unmeasured', 'var(--surface)', 'missing']]);
    view.detail(selected.label + ' · ' + measured(selected.value) + ' · Conversion ' + rate(selected.conversion) +
      ' · Change ' + (selected.difference === null ? 'unavailable' : signed(selected.difference)));
    view.table('Funnel stages', ['Stage', unit(data), 'Step conversion', 'Change'], rows.map(row =>
      [row.label, row.label, measured(row.value), rate(row.conversion), row.difference === null ? '—' : signed(row.difference)]),
    selected.label, choose);
  });
}

export function pie(view, data) {
  const labels = list(data.rows.map(row => row.label));
  const rows = labels.map(label => ({label, value: sum(data.rows.filter(row => row.label === label), row => row.value)}));
  const total = sum(rows, row => row.value);
  const radians = degrees => degrees * Math.PI / 180;
  const chartOptions = data.options ?? {};
  view.select('mode', 'Center', [['donut', 'Donut'], ['pie', 'Pie']], chartOptions.innerRadius === 0 ? 'pie' : 'donut');
  view.slider('hole', 'Donut radius', 15, 85, 1, (chartOptions.innerRadius || 0.58) * 100, value => value + '%');
  view.slider('angle', 'Start angle', -180, 180, 1, chartOptions.startAngle ?? 0, value => value + '°');
  view.slider('sweep', 'Signed sweep', -360, 360, 1, chartOptions.sweep ?? 360, value => value + '°');
  return view.draw(() => {
    const selected = rows.find(row => row.label === view.get('selected')) ?? rows.reduce((a, b) => a.value >= b.value ? a : b);
    const choose = key => view.set('selected', key);
    const chart = view.chart('Share of total by category', 278, {top: 10, bottom: 10, left: 10, right: 10});
    const [cx, cy] = chartOptions.center ?? [0.5, 0.5];
    const centerX = chart.width * cx, centerY = chart.height * cy;
    const radius = Math.min(centerX, chart.width - centerX, centerY, chart.height - centerY) - 7;
    const isDonut = view.get('mode') === 'donut';
    const inner = isDonut ? radius * view.get('hole') / 100 : 0;
    const start = radians(view.get('angle'));
    const sweep = radians(view.get('sweep'));
    const segments = layoutPie().sort(null).value(row => row.value)
      .startAngle(start).endAngle(start + sweep).padAngle(0.012)(rows);
    const ring = svg('g', chart.root, {transform: 'translate(' + centerX + ' ' + centerY + ')'});
    // The selected slice extends slightly past the ring.
    const path = arc().innerRadius(inner).outerRadius(segment => radius + (segment.data === selected ? 5 : 0)).cornerRadius(2);
    for (const segment of segments) {
      if (segment.value <= 0 || sweep === 0) continue;
      const item = segment.data;
      const slice = svg('path', ring, {d: path(segment), fill: color(segment.index), stroke: 'var(--surface)', class: 'ana-slice'});
      view.mark(slice, item.label, item.label + ', ' + number(item.value) + ', ' + percent(item.value / total), selected.label, choose);
    }
    if (isDonut && inner >= 27) {
      svg('text', ring, {y: 4, 'text-anchor': 'middle', class: 'ana-total'}, number(total));
      svg('text', ring, {y: 23, 'text-anchor': 'middle', class: 'ana-unit'}, label(unit(data), inner * 1.8));
    }
    if (sweep === 0) view.note('Set a nonzero sweep to display the slices.');
    view.legend(rows.map((row, index) => [row.label, color(index)]));
    view.detail(selected.label + ' · ' + number(selected.value) + ' of ' + number(total) + ' ' +
      unit(data).toLowerCase() + ' · ' + percent(selected.value / total));
    view.table('Composition', ['Category', unit(data), 'Share'], rows.map(row =>
      [row.label, row.label, number(row.value), percent(row.value / total)]), selected.label, choose);
  });
}

export function matrixFlows(matrix) {
  return matrix.values.flatMap((row, i) => row.map((value, j) =>
    ({source: matrix.labels[i], target: matrix.labels[j], value})));
}

export function sankey(view, data) {
  if (data.rows?.length && data.matrix) view.select('source', 'Input', [['rows', 'Link rows'], ['matrix', 'Flow matrix']]);
  view.select('paths', 'Links', [['ribbon', 'Ribbons'], ['stroke', 'Strokes']]);
  view.frame.addEventListener('keydown', event => {
    if (event.key === 'Escape') view.set('selected', '');
  });
  return view.draw(() => {
    const useMatrix = !data.rows?.length || view.get('source') === 'matrix';
    const rows = (useMatrix ? matrixFlows(data.matrix) : data.rows).filter(row => row.value > 0);
    const labels = list(rows.flatMap(row => [row.source, row.target]));
    const original = data.rows?.length ? list(data.rows.filter(row => row.value > 0)
      .flatMap(row => [row.source, row.target])) : data.matrix.labels;
    const chart = view.chart('Sankey flows and linked stages', 330, {top: 36, bottom: 24, left: 15, right: 23});
    const layout = layoutSankey().nodeId(node => node.id).nodeWidth(12).nodePadding(25)
      .extent([[chart.left, chart.top], [chart.right, chart.bottom]]);
    const diagram = layout({nodes: labels.map(id => ({id})), links: rows.map((row, index) => ({...row, index}))});
    const getKey = link => JSON.stringify([link.source.id, link.target.id, link.index]);
    const selectedKey = view.get('selected', '');
    const selected = diagram.links.find(link => getKey(link) === selectedKey);
    const choose = key => view.set('selected', key === selectedKey ? '' : key);
    const highlight = new Set(selected ? [selected] : []);
    function trace(node, backward) {
      for (const link of backward ? node.targetLinks : node.sourceLinks) {
        if (highlight.has(link)) continue;
        highlight.add(link);
        trace(backward ? link.source : link.target, backward);
      }
    }
    if (selected) {
      trace(selected.source, true);
      trace(selected.target, false);
    }
    const generator = sankeyLinkHorizontal();
    for (const link of diagram.links) {
      const stroke = color(original.indexOf(link.source.id));
      const ribbon = view.get('paths') === 'ribbon';
      const half = link.width / 2;
      const x0 = link.source.x1, x1 = link.target.x0, mid = (x0 + x1) / 2;
      const upper = [link.y0 - half, link.y1 - half], lower = [link.y0 + half, link.y1 + half];
      const ribbonPath = 'M' + x0 + ',' + upper[0] + 'C' + mid + ',' + upper[0] + ' ' + mid + ',' + upper[1] + ' ' + x1 + ',' + upper[1] +
        'L' + x1 + ',' + lower[1] + 'C' + mid + ',' + lower[1] + ' ' + mid + ',' + lower[0] + ' ' + x0 + ',' + lower[0] + 'Z';
      const mark = svg('path', chart.root, {
        d: ribbon ? ribbonPath : generator(link), fill: ribbon ? stroke : 'none',
        stroke: ribbon ? 'none' : stroke, 'stroke-width': ribbon ? 0 : Math.max(2, link.width),
        opacity: selected && !highlight.has(link) ? 0.1 : selected ? 0.5 : 0.32, class: ribbon ? 'ana-ribbon' : 'ana-flow-stroke',
      });
      view.mark(mark, getKey(link), link.source.id + ' to ' + link.target.id + ', ' + number(link.value), selectedKey, choose);
    }
    for (const node of diagram.nodes) {
      rect(chart.root, node.x0, node.y0, node.x1 - node.x0, node.y1 - node.y0, {rx: 3, fill: color(original.indexOf(node.id))});
      const right = node.x0 > chart.width * 0.75;
      svg('text', chart.root, {x: right ? node.x1 : node.x0, y: node.y0 - 7, 'text-anchor': right ? 'end' : 'start',
        class: 'ana-label ana-outlined ana-strong ana-node-text'}, label(node.id, chart.width / 3));
    }
    const incoming = node => sum(node.targetLinks, link => link.value);
    const outgoing = node => sum(node.sourceLinks, link => link.value);
    view.detail(selected ? selected.source.id + ' → ' + selected.target.id + ' · ' + number(selected.value) + ' ' +
      unit(data).toLowerCase() + ' · ' + selected.target.id + ' totals ' + number(incoming(selected.target)) +
      ' in and ' + number(outgoing(selected.target)) + ' out' : diagram.links.length +
      ' nonzero links · Select a flow to trace upstream and downstream. Escape clears the selection.');
    view.table('Flows', ['Link', unit(data)], diagram.links.map(link =>
      [getKey(link), link.source.id + ' → ' + link.target.id, number(link.value)]), selectedKey, choose);
    view.table('Stage totals', ['Stage', 'Incoming', 'Outgoing'], diagram.nodes.map(node =>
      [node.id, node.id, number(incoming(node)), number(outgoing(node))]));
  });
}

export function waterfall(view, data) {
  let balance = data.opening;
  const rows = [{id: 'opening', label: 'Opening balance', from: 0, to: balance, balance, type: 'balance'}];
  for (const [i, row] of data.rows.entries()) {
    const from = balance;
    balance += row.value;
    rows.push({id: 'step/' + i, label: row.label, from, to: balance, balance, value: row.value, type: 'step'});
  }
  const computed = balance;
  const ending = data.ending ?? computed;
  rows.push({id: 'ending', label: 'Ending balance', from: 0, to: ending, balance: ending, type: 'balance'});
  view.select('axis', 'Balance axis', [['zero', 'Include zero'], ['focused', 'Focus on balances']]);
  return view.draw(() => {
    const selected = rows.find(row => row.id === view.get('selected')) ?? rows.at(-1);
    const choose = key => view.set('selected', key);
    const balances = rows.map(row => row.balance);
    const focused = view.get('axis') === 'focused' && (Math.min(...balances) > 0 || Math.max(...balances) < 0);
    const domain = range(balances, {zero: !focused, nice: !focused}).domain();
    const chart = view.chart('Opening balance, contributions and ending balance');
    const y = range(domain, {zero: false, nice: false}).range([chart.bottom, chart.top]);
    const x = scaleBand(rows.map(row => row.id), [chart.left, chart.right]).padding(0.36);
    band(chart.root, x(selected.id) - x.step() * 0.12, chart.top, x.bandwidth() + x.step() * 0.24, chart.bottom - chart.top);
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: id => label(rows.find(row => row.id === id).label, x.step() - 2)});
    for (const [index, row] of rows.entries()) {
      const from = row.type === 'balance' && focused ? (row.to > 0 ? domain[0] : domain[1]) : row.from;
      const top = Math.min(y(from), y(row.to));
      const height = Math.max(2, Math.abs(y(row.to) - y(from)));
      const mark = rect(chart.root, x(row.id), top, x.bandwidth(), height, {
        fill: row.type === 'balance' ? color(0) : row.value < 0 ? color(4) : color(1), rx: 3, class: 'ana-banded',
      });
      view.mark(mark, row.id, row.label + ', balance ' + number(row.balance), selected.id, choose);
      const next = rows[index + 1];
      if (next) rule(chart.root, x(row.id) + x.bandwidth(), y(row.balance), x(next.id), y(row.balance),
        {stroke: 'var(--muted)', 'stroke-dasharray': '2 3'});
    }
    view.legend([['Balance', color(0)], ['Increase', color(1)], ['Decrease', color(4)]]);
    view.detail(selected.label + ' · ' + (selected.type === 'step' ? signed(selected.value) + ' · Balance ' : '') +
      number(selected.balance) + ' ' + unit(data).toLowerCase());
    if (ending !== computed) view.note('Supplied ending ' + number(ending) + ' · Computed ending ' + number(computed) +
      ' · Difference ' + signed(ending - computed));
    if (focused) view.note('The axis starts at a displayed bound. Opening and ending bars extend to that bound.');
    view.table('Balance reconciliation', ['Step', 'Contribution', 'Balance'], rows.map(row =>
      [row.id, row.label, row.type === 'step' ? signed(row.value) : '—', number(row.balance)]), selected.id, choose);
  });
}
