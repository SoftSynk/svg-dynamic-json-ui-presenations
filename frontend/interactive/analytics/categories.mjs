import { scaleBand, scaleLinear, sum } from 'd3';
import { axes, band, color, heat, label, measured, number, percent, range, rect, rule, signed, svg, unit } from './plot.mjs';

export function rankedBars(view, data) {
  view.select('order', 'Sort by', [['high', 'Highest first'], ['low', 'Lowest first'], ['name', 'Category name']]);
  return view.draw(() => {
    const compare = {high: (a, b) => b.value - a.value, low: (a, b) => a.value - b.value,
      name: (a, b) => a.label.localeCompare(b.label)};
    const rows = [...data.rows].sort(compare[view.get('order')]);
    const selected = rows.find(row => row.id === view.get('selected')) ?? rows[0];
    const choose = id => view.set('selected', id);
    const chart = view.chart('Categories and signed values', 69 + rows.length * 37,
      {left: Math.min(view.width * 0.42, 224), right: 27, top: 16, bottom: 48});
    const x = range(rows.map(row => row.value)).range([chart.left, chart.right]);
    const y = scaleBand(rows.map(row => row.id), [chart.top, chart.bottom]).padding(0.42);
    band(chart.root, 0, y(selected.id) - y.step() * 0.18, chart.width, y.bandwidth() + y.step() * 0.36);
    axes(chart.root, x, null, chart, {xText: unit(data)});
    rule(chart.root, x(0), chart.top, x(0), chart.bottom, {class: 'ana-zero'});
    for (const row of rows) {
      const middle = y(row.id) + y.bandwidth() / 2;
      const line = svg('text', chart.root, {x: chart.left - 9, y: middle, 'dominant-baseline': 'middle',
        'text-anchor': 'end', class: 'ana-label'}, label(row.label, chart.left - 12));
      svg('title', line, {}, row.label);
      const bar = rect(chart.root, Math.min(x(0), x(row.value)), y(row.id),
        Math.max(2, Math.abs(x(0) - x(row.value))), y.bandwidth(), {class: 'ana-banded', rx: 3, fill: row.value < 0 ? color(4) : color(0)});
      view.mark(bar, row.id, row.label + ', ' + signed(row.value), selected.id, choose);
    }
    view.legend([['Positive', color(0)], ['Negative', color(4)]]);
    view.detail(selected.label + ' · ' + signed(selected.value) + ' ' + unit(data).toLowerCase());
    view.table('Category values', ['Category', unit(data)], rows.map(row => [row.id, row.label, signed(row.value)]),
      selected.id, choose);
  });
}

export function groupedBars(view, data) {
  view.select('scale', 'Display', [['amount', 'Actual and target'], ['gap', 'Difference from first series']]);
  return view.draw(() => {
    const gap = view.get('scale') === 'gap';
    const keys = gap ? data.series.slice(1) : data.series;
    const value = (row, key) => gap ? row[key] - row[data.series[0]] : row[key];
    const selected = data.rows.find(row => row.label === view.get('selected')) ?? data.rows[0];
    const choose = name => view.set('selected', name);
    const chart = view.chart(gap ? 'Signed differences' : 'Clustered comparisons');
    const x = scaleBand(data.rows.map(row => row.label), [chart.left, chart.right]).padding(0.32);
    const inner = scaleBand(keys, [0, x.bandwidth()]).paddingInner(0.08);
    const y = range(data.rows.flatMap(row => keys.map(key => value(row, key)))).range([chart.bottom, chart.top]);
    band(chart.root, x(selected.label) - x.step() * 0.12, chart.top, x.bandwidth() + x.step() * 0.24, chart.bottom - chart.top);
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: name => label(name, x.step() - 4)});
    rule(chart.root, chart.left, y(0), chart.right, y(0), {class: 'ana-zero'});
    for (const row of data.rows) {
      const group = svg('g', chart.root, {class: 'ana-banded'});
      for (const key of keys) {
        const location = y(value(row, key));
        rect(group, x(row.label) + inner(key), Math.min(location, y(0)), inner.bandwidth(),
          Math.max(2, Math.abs(location - y(0))), {fill: color(data.series.indexOf(key)), rx: 3});
      }
      view.mark(group, row.label, row.label + ', ' + keys.map(key => key + ' ' + number(value(row, key))).join(', '),
        selected.label, choose);
    }
    view.legend(keys.map(key => [gap ? key + ' minus ' + data.series[0] : key, color(data.series.indexOf(key))]));
    view.detail(selected.label + ' · ' + keys.map(key => key + ' ' + (gap ? signed : number)(value(selected, key))).join(' · '));
    view.table(gap ? 'Differences' : 'Comparison values', ['Category', ...keys], data.rows.map(row => [
      row.label, row.label, ...keys.map(key => (gap ? signed : number)(value(row, key))),
    ]), selected.label, choose);
  });
}

export function stacked(view, data) {
  view.select('mode', 'Scale', [['absolute', 'Absolute hours'], ['visible', 'Share of visible total'],
    ['fixed', 'Share of original total']]);
  view.checks('series', 'Include', data.series);
  return view.draw(() => {
    const mode = view.get('mode');
    const checked = view.get('series', data.series);
    const keys = Array.isArray(checked) ? data.series.filter(key => checked.includes(key)) : data.series;
    const selected = data.rows.find(row => row.label === view.get('selected')) ?? data.rows[0];
    const choose = name => view.set('selected', name);
    const visibleTotal = row => sum(keys, key => row[key]);
    const original = row => sum(data.series, key => row[key]);
    const divisor = row => mode === 'fixed' ? original(row) : mode === 'visible' ? visibleTotal(row) : 1;
    const format = mode === 'absolute' ? number : percent;
    const chart = view.chart('Stacked allocation by period');
    const x = scaleBand(data.rows.map(row => row.label), [chart.left, chart.right]).padding(0.4);
    const y = (mode === 'absolute' ? range(data.rows.map(visibleTotal)) : scaleLinear([0, 1]))
      .range([chart.bottom, chart.top]);
    band(chart.root, x(selected.label) - x.step() * 0.12, chart.top, x.bandwidth() + x.step() * 0.24, chart.bottom - chart.top);
    axes(chart.root, x, y, chart, {yText: mode === 'absolute' ? unit(data) : 'Share', yTick: format,
      xTick: name => label(name, x.step() - 4)});
    for (const row of data.rows) {
      const div = divisor(row);
      let base = 0;
      const group = svg('g', chart.root, {class: 'ana-banded'});
      for (const key of keys) {
        const value = div ? row[key] / div : 0;
        rect(group, x(row.label), y(base + value), x.bandwidth(), y(base) - y(base + value),
          {fill: color(data.series.indexOf(key)), rx: 2, stroke: 'var(--surface)', 'stroke-width': 1.5});
        base += value;
      }
      if (mode === 'fixed' && div && base < 1) {
        rect(group, x(row.label), y(1), x.bandwidth(), y(base) - y(1),
          {class: 'ana-missing'});
      }
      if (base === 0 && (mode !== 'fixed' || !div)) rect(group, x(row.label), y(0) - 2, x.bandwidth(), 2,
        {fill: 'var(--muted)'});
      view.mark(group, row.label, row.label + ', ' + number(visibleTotal(row)) + ' visible hours', selected.label, choose);
    }
    view.legend([...keys.map(key => [key, color(data.series.indexOf(key))]),
      ...(mode === 'fixed' ? [['Excluded share', 'var(--surface)', 'missing']] : [])]);
    const visible = visibleTotal(selected);
    const total = original(selected);
    view.detail(selected.label + ' · ' + number(visible) + ' visible ' + unit(data).toLowerCase() +
      (mode === 'fixed' ? ' of ' + number(total) + ' original · ' + (total ? percent(1 - visible / total) : 'Unavailable') + ' excluded'
        : mode === 'visible' ? ' · ' + (visible ? '100% of the visible total' : 'Share unavailable for a zero visible total') : ''));
    view.table('Allocation', ['Period', ...keys, 'Visible hours', 'Original hours'], data.rows.map(row => [
      row.label, row.label, ...keys.map(key => divisor(row) ? format(row[key] / divisor(row)) : 'Unavailable'),
      number(visibleTotal(row)), number(original(row)),
    ]), selected.label, choose);
  });
}

export function marimekko(view, data) {
  const total = row => sum(data.series, key => row[key]);
  const grand = sum(data.rows, total);
  const segments = data.rows.filter(row => total(row) > 0).flatMap(row => data.series.map((key, idx) => ({
    row, key, index: idx, id: JSON.stringify([row.label, key]),
  })));
  view.select('labels', 'Segment labels', [['share', 'Group share'], ['amount', 'Amount'], ['off', 'Hidden']]);
  return view.draw(() => {
    const mode = view.get('labels');
    const selected = segments.find(item => item.id === view.get('selected')) ?? segments.find(item => item.row[item.key] > 0);
    const choose = key => view.set('selected', key);
    const chart = view.chart('Group sizes and segment proportions', 282, {bottom: 36});
    const x = scaleLinear([0, grand], [chart.left, chart.right]);
    const y = scaleLinear([0, 1], [chart.bottom, chart.top]);
    axes(chart.root, null, y, chart, {yText: 'Group composition', yTick: percent});
    let groupStart = 0, outline;
    for (const row of data.rows) {
      const size = total(row);
      if (!size) continue;
      const width = x(groupStart + size) - x(groupStart);
      let base = 0;
      for (const item of segments.filter(entry => entry.row === row)) {
        const amount = row[item.key], share = amount / size;
        const height = y(base) - y(base + share);
        const top = y(base + share);
        if (amount > 0) {
          const mark = rect(chart.root, x(groupStart), top, width, height, {
            fill: color(item.index), stroke: 'var(--surface)', 'stroke-width': 2, rx: 4, class: 'ana-banded',
          });
          if (item === selected) outline = [x(groupStart) + 1, top + 1, width - 2, height - 2];
          view.mark(mark, item.id, row.label + ', ' + item.key + ', ' + number(amount) + ', ' + percent(share) + ' of group',
            selected.id, choose);
          if (mode !== 'off' && width >= 33 && height >= 23) svg('text', chart.root, {
            x: x(groupStart) + width / 2, y: top + height / 2, 'dominant-baseline': 'middle', 'text-anchor': 'middle',
            class: 'ana-label ana-on-fill ana-node-text',
          }, mode === 'share' ? percent(share) : number(amount));
        }
        base += share;
      }
      if (width > 22) svg('text', chart.root, {x: x(groupStart) + width / 2, y: chart.bottom + 19,
        'text-anchor': 'middle', class: 'ana-label'}, label(row.label, width));
      groupStart += size;
    }
    // Neighbouring segments would cover an outline drawn on the mark itself.
    if (outline) rect(chart.root, ...outline, {class: 'ana-outline', rx: 4});
    view.legend(data.series.map((key, index) => [key, color(index)]));
    view.detail(selected.row.label + ' · ' + selected.key + ' · ' + number(selected.row[selected.key]) + ' ' +
      unit(data).toLowerCase() + ' · ' + percent(selected.row[selected.key] / total(selected.row)) + ' of group');
    view.note('Width represents each group’s amount. Height represents each component’s share of its group.');
    view.table('Composition', ['Group and segment', unit(data), 'Group share'], segments.map(item => [
      item.id, item.row.label + ' · ' + item.key, number(item.row[item.key]), percent(item.row[item.key] / total(item.row)),
    ]), selected.id, choose);
  });
}

export function matrix(view, data) {
  const rows = [...new Set(data.rows.map(row => row.row))];
  const columns = [...new Set(data.rows.map(row => row.column))];
  const key = (row, column) => JSON.stringify([row, column]);
  const byKey = new Map(data.rows.map(cell => [key(cell.row, cell.column), cell.value]));
  const cells = rows.flatMap(row => columns.map(column => ({row, column, id: key(row, column),
    value: byKey.get(key(row, column)) ?? null})));
  const max = Math.max(1, ...cells.map(cell => cell.value ?? 0));
  const fill = value => heat(value / max);
  view.select('labels', 'Cell labels', [['value', 'Show values'], ['off', 'Hide values']]);
  return view.draw(() => {
    const selected = cells.find(cell => cell.id === view.get('selected')) ?? cells[0];
    const choose = id => view.set('selected', id);
    const chart = view.chart('Heatmap by category and period', 72 + rows.length * 44,
      {left: Math.min(133, view.width * 0.32), right: 1, top: 30, bottom: 18});
    const x = scaleBand(columns, [chart.left, chart.right]).paddingInner(0.06);
    const y = scaleBand(rows, [chart.top, chart.bottom]).paddingInner(0.06);
    for (const name of rows) svg('text', chart.root, {x: chart.left - 7, y: y(name) + y.bandwidth() / 2,
      'text-anchor': 'end', 'dominant-baseline': 'middle', class: 'ana-label'}, label(name, chart.left - 9));
    for (const name of columns) svg('text', chart.root, {x: x(name) + x.bandwidth() / 2, y: 18,
      'text-anchor': 'middle', class: 'ana-label'}, label(name, x.step()));
    for (const cell of cells) {
      const box = rect(chart.root, x(cell.column), y(cell.row), x.bandwidth(), y.bandwidth(), {
        fill: cell.value === null ? undefined : fill(cell.value), class: cell.value === null ? 'ana-missing' : undefined, rx: 6,
      });
      view.mark(box, cell.id, cell.row + ', ' + cell.column + ', ' + measured(cell.value), selected.id, choose);
      if (view.get('labels') === 'value' && x.bandwidth() >= 22) svg('text', chart.root, {
        x: x(cell.column) + x.bandwidth() / 2, y: y(cell.row) + y.bandwidth() / 2,
        'text-anchor': 'middle', 'dominant-baseline': 'middle', class: 'ana-label ana-strong ana-node-text',
      }, cell.value === null ? '—' : number(cell.value));
    }
    view.legend([['0', fill(0)], [number(max / 2), fill(max / 2)], [number(max), fill(max)],
      ['Unmeasured (dashed)', 'var(--surface)', 'missing']]);
    view.detail(selected.row + ' · ' + selected.column + ' · ' +
      (selected.value === null ? 'Unmeasured' : number(selected.value) + ' ' + unit(data).toLowerCase()));
    view.table('Cell values', ['Category and period', unit(data)], cells.map(cell => [
      cell.id, cell.row + ' · ' + cell.column, measured(cell.value),
    ]), selected.id, choose);
  });
}
