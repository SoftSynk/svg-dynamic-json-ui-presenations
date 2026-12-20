import { line, scaleBand, scaleLinear, sum } from 'd3';
import { axes, band, color, label, number, percent, point, range, rect, rule, signed, svg, unit } from './plot.mjs';

const num = values => values.map(number);
const diff = (a, b) => b - a;
const percentages = values => values.map(percent);

export function paired(view, data) {
  const change = row => diff(row.before, row.after);
  view.select('sort', 'Order', [['input', 'As recorded'], ['change', 'Largest change first']]);
  return view.draw(() => {
    const rows = [...data.rows];
    if (view.get('sort') === 'change') rows.sort((a, b) => Math.abs(change(b)) - Math.abs(change(a)));
    const selected = rows.find(row => row.label === view.get('selected')) ?? rows[0];
    const choose = key => view.set('selected', key);
    const chart = view.chart('Before and after on a shared scale', 91 + rows.length * 42,
      {left: Math.min(view.width * 0.34, 135), right: 52, top: 23, bottom: 48});
    const x = range(rows.flatMap(row => [row.before, row.after]), {zero: false}).range([chart.left, chart.right]);
    const y = scaleBand(rows.map(row => row.label), [chart.top, chart.bottom]);
    band(chart.root, 0, y(selected.label) + 3, chart.width, y.bandwidth() - 6);
    axes(chart.root, x, null, chart, {xText: unit(data)});
    svg('text', chart.root, {x: chart.width - 8, y: 13, 'text-anchor': 'end', class: 'ana-unit'}, 'Change');
    for (const row of rows) {
      const mid = y(row.label) + y.bandwidth() / 2;
      const mark = svg('g', chart.root, {class: 'ana-banded'});
      svg('text', chart.root, {x: chart.left - 8, y: mid, 'dominant-baseline': 'middle', 'text-anchor': 'end',
        class: 'ana-label'}, label(row.label, chart.left - 10));
      svg('text', chart.root, {x: chart.width - 8, y: mid, 'dominant-baseline': 'middle', 'text-anchor': 'end',
        class: 'ana-label ana-strong'}, signed(change(row)));
      rule(mark, x(row.before), mid, x(row.after), mid, {class: 'ana-connector'});
      point(mark, x(row.before), mid, {fill: color(0), r: 6});
      rect(mark, x(row.after) - 5, mid - 5, 10, 10, {fill: color(1), rx: 2});
      view.mark(mark, row.label, row.label + ', before ' + number(row.before) + ', after ' + number(row.after) +
        ', change ' + signed(change(row)), selected.label, choose);
    }
    view.legend([['Before · circle', color(0), 'dot'], ['After · square', color(1)]]);
    view.detail(selected.label + ' · ' + number(selected.before) + ' → ' + number(selected.after) +
      ' ' + unit(data).toLowerCase() + ' · Change ' + signed(change(selected)));
    view.table('Paired observations', ['Category', 'Before', 'After', 'Change'], rows.map(row =>
      [row.label, row.label, ...num([row.before, row.after]), signed(change(row))]), selected.label, choose);
  });
}

export function agreement(view, data) {
  const largest = data.rows.reduce((a, b) => Math.abs(diff(a.a, a.b)) >= Math.abs(diff(b.a, b.b)) ? a : b);
  const domain = range(data.rows.flatMap(row => [row.a, row.b]), {zero: false}).domain();
  view.select('display', 'Labels', [['largest', 'Largest difference'], ['all', 'All estimates'], ['off', 'Hidden']]);
  return view.draw(() => {
    const selected = data.rows.find(row => row.label === view.get('selected')) ?? largest;
    const choose = key => view.set('selected', key);
    const width = Math.min(view.width, 480);
    const chart = view.chart('Estimates on matched axes', width - 8, {left: 41, right: 17, top: 26, bottom: 50}, view.frame, width);
    chart.root.classList.add('ana-square-plot');
    const x = scaleLinear(domain, [chart.left, chart.right]);
    const y = scaleLinear(domain, [chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xText: 'Estimate A', yText: 'Estimate B',
      xLabels: x.ticks(4), yLabels: x.ticks(4)});
    rule(chart.root, x(domain[0]), y(domain[0]), x(domain[1]), y(domain[1]),
      {stroke: 'var(--muted)', 'stroke-dasharray': '4 4'});
    for (const row of data.rows) {
      if (row === selected) rule(chart.root, x(row.a), y(row.a), x(row.a), y(row.b),
        {stroke: color(4), 'stroke-width': 2});
      view.mark(point(chart.root, x(row.a), y(row.b), {fill: color(0), r: 6}), row.label,
        row.label + ' disagreement ' + signed(diff(row.a, row.b)), selected.label, choose);
      const mode = view.get('display');
      if (mode === 'all' || (mode === 'largest' && row === largest)) {
        const toRight = x(row.a) < chart.right - 75;
        svg('text', chart.root, {x: x(row.a) + (toRight ? 9 : -9), y: y(row.b) - 9,
          'text-anchor': toRight ? 'start' : 'end', class: 'ana-label ana-outlined ana-strong ana-node-text'}, label(row.label, 94));
      }
    }
    view.legend([['Estimate pair', color(0), 'dot'], ['Equality', 'var(--muted)', 'dash']]);
    view.detail(selected.label + ' · A ' + number(selected.a) + ' · B ' + number(selected.b) +
      ' · B − A ' + signed(diff(selected.a, selected.b)) + ' ' + unit(data).toLowerCase() +
      ' · Largest disagreement ' + largest.label + ' (' + number(Math.abs(diff(largest.a, largest.b))) + ')');
    view.table('Estimate pairs', ['Category', 'A', 'B', 'B − A'], data.rows.map(row =>
      [row.label, row.label, ...num([row.a, row.b]), signed(diff(row.a, row.b))]), selected.label, choose);
  });
}

function wilson(successes, n) {
  const z = 1.959963984540054;
  const rate = successes / n;
  const denominator = 1 + z * z / n;
  const center = (rate + z * z / (2 * n)) / denominator;
  const radius = z * Math.sqrt((rate * (1 - rate) + z * z / (4 * n)) / n) / denominator;
  return [Math.max(0, center - radius), Math.min(1, center + radius)];
}

export function uncertainty(view, data) {
  const baseline = {label: 'Observed', successes: data.successes, sampleSize: data.sampleSize};
  const scenarios = [baseline, ...data.sensitivity];
  const observed = data.successes / data.sampleSize;
  const rate = row => row.successes / row.sampleSize;
  view.select('method', 'Interval method', [['wilson', '95% Wilson confidence interval'],
    ['sensitivity', 'Range across assumptions']]);
  return view.draw(() => {
    const sensitivity = view.get('method') === 'sensitivity';
    const rows = sensitivity ? scenarios : [baseline];
    const selected = rows.find(row => row.label === view.get('selected')) ?? baseline;
    const choose = key => view.set('selected', key);
    const interval = sensitivity ? [Math.min(...rows.map(rate)), Math.max(...rows.map(rate))]
      : wilson(data.successes, data.sampleSize);
    const chart = view.chart('Estimate and interval on the conversion scale', 156 + (sensitivity ? data.sensitivity.length * 26 : 0),
      {left: 36, right: 36, top: 40, bottom: 48});
    const x = scaleLinear([0, 1], [chart.left, chart.right]);
    axes(chart.root, x, null, chart, {xText: unit(data), xTick: percent});
    const mid = chart.top + 10;
    rule(chart.root, x(interval[0]), mid, x(interval[1]), mid, {stroke: color(0), 'stroke-width': 12, 'stroke-opacity': 0.24});
    interval.forEach((value, index) => {
      rule(chart.root, x(value), mid - 9, x(value), mid + 9, {stroke: color(0), 'stroke-width': 2});
      svg('text', chart.root, {x: x(value) + (index ? -1 : 1), y: mid - 17, 'text-anchor': index ? 'start' : 'end',
        class: 'ana-label ana-strong'}, percent(value));
    });
    for (const [index, row] of rows.entries()) {
      const y = mid + 26 * index;
      if (index) rule(chart.root, x(rate(row)), mid + 6, x(rate(row)), y, {stroke: 'var(--muted)', 'stroke-dasharray': '3 3'});
      view.mark(point(chart.root, x(rate(row)), y, {fill: color(index), r: 6}), row.label,
        row.label + ', ' + percent(rate(row)), selected.label, choose);
    }
    view.legend(rows.map((row, index) => [row.label, color(index), 'dot']));
    view.detail((sensitivity ? 'Sensitivity range' : '95% Wilson confidence interval') + ' · ' +
      percentages(interval).join('–') + ' · ' + selected.label + ' ' + percent(rate(selected)) + ' · ' +
      number(selected.successes) + ' of ' + number(selected.sampleSize));
    view.note(sensitivity ? 'The range spans the observed rate and all assumption-specific rates.' :
      'For the observed rate of ' + percent(observed) + ', the Wilson interval accounts for binomial sampling uncertainty.');
    view.table('Estimates', ['Assumption', 'Successes', 'Sample size', 'Rate'], rows.map(row =>
      [row.label, row.label, ...num([row.successes, row.sampleSize]), percent(rate(row))]), selected.label, choose);
  });
}

export function frontier(view, data) {
  const rows = data.rows;
  const costs = rows.map(row => row.cost);
  const maxCost = Math.max(...costs);
  const ceiling = Math.max(1, Math.ceil(maxCost));
  const targets = rows.filter(row => !rows.some(other => other.cost <= row.cost && other.benefit >= row.benefit &&
    (other.cost < row.cost || other.benefit > row.benefit))).sort((a, b) => a.cost - b.cost);
  view.slider('budget', 'Budget ceiling', 0, ceiling, 0.01, Math.min(ceiling, 28));
  return view.draw(() => {
    const budget = view.get('budget');
    const eligible = rows.filter(row => row.cost <= budget).sort((a, b) => b.benefit - a.benefit || a.cost - b.cost);
    const best = eligible[0];
    const selected = eligible.find(row => row.label === view.get('selected')) ?? best;
    const choose = key => view.set('selected', key);
    const chart = view.chart('Costs, benefits, and the budget ceiling');
    const x = range([ceiling]).range([chart.left, chart.right]);
    const y = range(rows.map(row => row.benefit)).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xText: 'Cost · ' + unit(data), yText: 'Benefit · ' + unit(data)});
    rect(chart.root, x(0), chart.top, x(budget) - x(0), chart.bottom - chart.top,
      {fill: 'var(--accent)', 'fill-opacity': 0.07});
    rule(chart.root, x(budget), chart.top, x(budget), chart.bottom,
      {stroke: 'var(--accent)', 'stroke-dasharray': '5 3'});
    svg('path', chart.root, {d: line().x(row => x(row.cost)).y(row => y(row.benefit))(targets), fill: 'none',
      stroke: color(1), 'stroke-width': 2, 'stroke-linejoin': 'round'});
    for (const row of rows) {
      const item = point(chart.root, x(row.cost), y(row.benefit), {r: row === best ? 7 : 5,
        fill: row.cost <= budget ? color(0) : 'var(--surface)', stroke: color(0), 'stroke-width': 2});
      if (row.cost <= budget) view.mark(item, row.label, row.label + ', benefit ' + number(row.benefit), selected?.label, choose);
      if (row === best) svg('text', chart.root, {x: x(row.cost) + (x(row.cost) > chart.right - 86 ? -9 : 9),
        y: y(row.benefit) - 8, 'text-anchor': x(row.cost) > chart.right - 86 ? 'end' : 'start',
        class: 'ana-label ana-outlined ana-strong ana-node-text'}, label(row.label, 108));
    }
    view.legend([['Eligible', color(0), 'dot'], ['Over budget', color(0), 'ring'], ['Efficient frontier', color(1), 'line']]);
    view.detail(best ? 'Best eligible option · ' + best.label + ' · Benefit ' + number(best.benefit) +
      ' · Cost ' + number(best.cost) + (selected !== best ? ' · Selected ' + selected.label : '') :
      'No eligible option · Budget ' + number(budget) + ' · Lowest cost ' + number(Math.min(...costs)));
    view.table('Options', ['Option', 'Cost', 'Benefit', 'Eligibility'], rows.map(row =>
      [row.label, row.label, ...num([row.cost, row.benefit]), row === best ? 'Best eligible' : row.cost <= budget ? 'Eligible' : 'Over budget']));
    if (eligible.length) view.table('Eligible options', ['Option', 'Cost', 'Benefit'], eligible.map(row =>
      [row.label, row.label, ...num([row.cost, row.benefit])]), selected.label, choose);
  });
}

export function linkedTracks(view, data) {
  const rows = [...data.rows].sort((a, b) => a.minute - b.minute);
  const names = data.series;
  const nameColor = name => color(names.indexOf(name));
  const metric = (row, driver, measure) => row.drivers.find(item => item.driver === driver)[measure];
  view.slider('time', 'Time', 0, rows.length - 1, 1, 0, value => number(rows[value].minute) + ' min');
  view.checks('drivers', 'Pace drivers', names);
  return view.draw(() => {
    const selected = rows[view.get('time')];
    const checked = view.get('drivers', names);
    const local = Array.isArray(checked) ? names.filter(name => checked.includes(name)) : names;
    const track = (measure, caption, groups, reverse) => {
      const chart = view.chart(caption, 186, {top: 27, bottom: 47});
      const x = range(rows.map(row => row.minute), {zero: false, nice: false}).range([chart.left, chart.right]);
      const y = range(rows.flatMap(row => row.drivers.map(driver => driver[measure])), {zero: false, nice: !reverse})
        .range(reverse ? [chart.top, chart.bottom] : [chart.bottom, chart.top]);
      axes(chart.root, x, y, chart, {xText: 'Elapsed minutes', yText: caption,
        yLabels: reverse && names.length <= 8 ? Array.from({length: names.length}, (_, i) => i + 1) : undefined});
      rule(chart.root, x(selected.minute), chart.top, x(selected.minute), chart.bottom,
        {stroke: 'var(--muted)', 'stroke-dasharray': '5 3'});
      for (const name of groups) {
        svg('path', chart.root, {d: line().x(row => x(row.minute)).y(row => y(metric(row, name, measure)))(rows),
          fill: 'none', stroke: nameColor(name), 'stroke-width': 2.25, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'});
        point(chart.root, x(selected.minute), y(metric(selected, name, measure)), {
          fill: nameColor(name), stroke: 'var(--surface)', 'stroke-width': 2, r: 6,
        });
      }
    };
    track('position', 'Overall position · rank', names, true);
    track('pace', 'Selected drivers · pace', local, false);
    const leader = selected.drivers.reduce((a, b) => a.position <= b.position ? a : b);
    view.legend(names.map(name => [name, nameColor(name), 'line']));
    view.detail(number(selected.minute) + ' min · Leader ' + leader.driver + ' · ' +
      (local.length ? local.map(name => name + ' pace ' + number(metric(selected, name, 'pace'))).join(' · ') :
        'No drivers selected for the pace track'));
    view.table('Selected time', ['Driver', 'Overall rank', 'Pace'], names.map(name =>
      [name, name, number(metric(selected, name, 'position')), local.includes(name) ? number(metric(selected, name, 'pace')) : 'Hidden']));
  });
}

export function mixShift(view, data) {
  const rows = data.rows;
  const sources = [['before', 'Before mix'], ['after', 'After mix'], ['equal', 'Equal weights'], ['observed', 'Each period’s observed mix']];
  view.select('weights', 'Audience weights', sources);
  const count = (period, key) => sum(rows, row => row[period][key]);
  const rate = (row, period) => row[period].successes / row[period].total;
  return view.draw(() => {
    const mode = view.get('weights');
    const weights = mode === 'observed' ? null : rows.map(row => mode === 'equal' ? 1 / rows.length : row[mode].total / count(mode, 'total'));
    const aggregate = period => weights ? sum(rows, (row, i) => weights[i] * rate(row, period))
      : count(period, 'successes') / count(period, 'total');
    const aggregateLabel = weights ? 'Adjusted overall' : 'Observed overall';
    const values = [...rows.map(row => ({id: row.label, label: row.label, before: rate(row, 'before'), after: rate(row, 'after')})),
      {id: null, label: aggregateLabel, before: aggregate('before'), after: aggregate('after')}];
    const chart = view.chart('Conversion rates within segments and overall', 79 + values.length * 39,
      {left: Math.min(view.width * 0.37, 155), top: 20, bottom: 48});
    const x = scaleLinear([0, 1], [chart.left, chart.right]);
    const y = scaleBand(values.map((_, i) => i), [chart.top, chart.bottom]);
    axes(chart.root, x, null, chart, {xText: 'Conversion rate', xTick: percent});
    rule(chart.root, 0, y(rows.length), chart.width, y(rows.length), {class: 'ana-zero'});
    for (const [i, row] of values.entries()) {
      const mid = y(i) + y.bandwidth() / 2;
      svg('text', chart.root, {x: chart.left - 7, y: mid, 'text-anchor': 'end', 'dominant-baseline': 'middle',
        class: 'ana-label' + (row.id === null ? ' ana-strong' : '')}, label(row.label, chart.left - 8));
      rule(chart.root, x(row.before), mid, x(row.after), mid, {class: 'ana-connector'});
      point(chart.root, x(row.before), mid, {fill: color(0), r: 6});
      rect(chart.root, x(row.after) - 5, mid - 5, 10, 10, {fill: color(1), rx: 2});
    }
    view.legend([['Before · circle', color(0), 'dot'], ['After · square', color(1)]]);
    view.detail(aggregateLabel + ' · ' + percent(aggregate('before')) + ' → ' + percent(aggregate('after')) + ' · ' +
      (weights ? 'Fixed weights sum to ' + percent(sum(weights)) : 'Each period uses its own audience mix'));
    view.table('Segment conversion', ['Segment', 'Before', 'After', ...(weights ? ['Fixed weight'] : ['Before weight', 'After weight'])],
      rows.map((row, i) => [row.label, row.label, ...percentages([rate(row, 'before'), rate(row, 'after')]),
        ...(weights ? [percent(weights[i])] : ['before', 'after'].map(period => percent(row[period].total / count(period, 'total'))))]));
  });
}

export function stockFlow(view, data) {
  const ceiling = Math.max(1, Math.ceil((data.opening + Math.max(...data.rows.map(row => row.arrivals))) * 1.2));
  view.slider('capacity', 'Capacity per interval', 0, ceiling, 1, Math.min(ceiling, 9));
  return view.draw(() => {
    const capacity = view.get('capacity');
    let backlog = data.opening;
    const rows = data.rows.map(row => {
      const opening = backlog;
      const processed = Math.min(capacity, row.arrivals + opening);
      backlog = opening + row.arrivals - processed;
      return {...row, opening, processed, ending: backlog};
    });
    const limited = rows.find(row => row.ending > 0);
    const selected = rows.find(row => row.label === view.get('selected')) ?? limited ?? rows[0];
    const choose = key => view.set('selected', key);
    const chart = view.chart('Arrivals, processed work, and ending backlog');
    const x = scaleBand(rows.map(row => row.label), [chart.left, chart.right]).padding(0.32);
    const y = range(rows.flatMap(row => [row.arrivals, row.processed, row.ending, capacity])).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xTick: value => label(value, x.step() - 4), yText: unit(data)});
    if (limited) rect(chart.root, x(limited.label) - x.step() * 0.12, chart.top, x.bandwidth() + x.step() * 0.24, chart.bottom - chart.top,
      {fill: color(4), 'fill-opacity': 0.12, rx: 6});
    rule(chart.root, chart.left, y(capacity), chart.right, y(capacity), {stroke: 'var(--muted)', 'stroke-dasharray': '5 3'});
    for (const row of rows) {
      const width = x.bandwidth() / 2 - 1;
      rect(chart.root, x(row.label), y(row.arrivals), width, y(0) - y(row.arrivals), {fill: color(0), rx: 3});
      rect(chart.root, x(row.label) + width + 2, y(row.processed), width, y(0) - y(row.processed), {fill: color(1), rx: 3});
    }
    const backlogPath = line().x(row => x(row.label) + x.bandwidth() / 2).y(row => y(row.ending))(rows);
    svg('path', chart.root, {d: backlogPath, class: 'ana-halo', 'stroke-width': 6});
    svg('path', chart.root, {d: backlogPath, fill: 'none', 'stroke-linejoin': 'round', stroke: color(2), 'stroke-width': 2.5});
    for (const row of rows) view.mark(point(chart.root, x(row.label) + x.bandwidth() / 2, y(row.ending), {fill: color(2)}),
      row.label, row.label + ', ending backlog ' + number(row.ending), selected.label, choose);
    view.legend([['Arrivals', color(0)], ['Processed', color(1)], ['Ending backlog', color(2), 'line'],
      ['Capacity', 'var(--muted)', 'dash'], ['First limiting interval', 'color-mix(in srgb, ' + color(4) + ' 18%, var(--surface))']]);
    view.detail(selected.label + ' · ' + number(selected.opening) + ' opening + ' + number(selected.arrivals) + ' arrivals − ' +
      number(selected.processed) + ' processed = ' + number(selected.ending) + ' ending' +
      (limited ? ' · First limiting interval ' + limited.label : ' · Capacity covers all intervals'));
    view.table('Backlog reconciliation', ['Interval', 'Opening', 'Arrivals', 'Processed', 'Ending'], rows.map(row =>
      [row.label, row.label, ...num([row.opening, row.arrivals, row.processed, row.ending])]), selected.label, choose);
  });
}
