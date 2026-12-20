import { density as contour, dot, hexbin, plot } from '@observablehq/plot';
import { extent, line, sum } from 'd3';
import { axes, band, color, list, number, point, range, rect, rule, svg, unit } from './plot.mjs';

export function distribution(view, data) {
  const raw = data.samples ?? [];
  const stored = data.bins ?? [];
  const span = raw.length ? Math.max(1, extent(raw)[1] - extent(raw)[0]) : 1;
  if (raw.length && stored.length) view.select('source', 'Source', [['raw', 'Raw observations'], ['stored', 'Pre-counted bins']]);
  if (raw.length) view.select('resolution', 'Raw bin width', [6, 12, 4].map(count =>
    [String(count), number(span / count) + ' ' + unit(data).toLowerCase()]));
  view.select('curve', 'Frequency curve', [['show', 'Show'], ['hide', 'Hide']]);
  return view.draw(() => {
    const preCounted = !raw.length || view.get('source') === 'stored';
    const count = +view.get('resolution', '6');
    const low = raw.length ? extent(raw)[0] : 0;
    const width = span / count;
    const bins = preCounted ? [...stored].sort((a, b) => a.start - b.start) : Array.from({length: count}, (_, i) =>
      ({start: low + i * width, end: low + (i + 1) * width, count: 0}));
    if (!preCounted) {
      for (const value of raw) bins[Math.min(count - 1, Math.max(0, Math.floor((value - low) / width)))].count++;
    }
    const key = bin => JSON.stringify([bin.start, bin.end]);
    const selected = bins.find(bin => key(bin) === view.get('selected')) ?? bins.reduce((a, b) => a.count >= b.count ? a : b);
    const choose = item => view.set('selected', item);
    const chart = view.chart('Histogram and frequency curve');
    const x = range(bins.flatMap(bin => [bin.start, bin.end]), {zero: false, nice: false}).range([chart.left, chart.right]);
    const y = range(bins.map(bin => bin.count)).range([chart.bottom, chart.top]);
    band(chart.root, x(selected.start), chart.top, x(selected.end) - x(selected.start), chart.bottom - chart.top);
    axes(chart.root, x, y, chart, {xText: unit(data), yText: 'Observations'});
    for (const bin of bins) {
      const bar = rect(chart.root, x(bin.start) + 1, y(bin.count) - (bin.count === 0 ? 2 : 0),
        Math.max(2, x(bin.end) - x(bin.start) - 2), Math.max(2, y(0) - y(bin.count)),
        {class: 'ana-banded', fill: color(0), rx: 3});
      view.mark(bar, key(bin), number(bin.start) + ' to ' + number(bin.end) + ', ' + number(bin.count) +
        ' observations', key(selected), choose);
    }
    if (view.get('curve') === 'show') {
      const curve = line().x(bin => x((bin.start + bin.end) / 2)).y(bin => y(bin.count))(bins);
      svg('path', chart.root, {d: curve, class: 'ana-halo', 'stroke-width': 6});
      svg('path', chart.root, {d: curve, fill: 'none', 'stroke-linejoin': 'round', stroke: color(1), 'stroke-width': 2.5, 'pointer-events': 'none'});
      for (const bin of bins) point(chart.root, x((bin.start + bin.end) / 2), y(bin.count),
        {r: 4, fill: color(1), stroke: 'var(--surface)', 'stroke-width': 1.5, 'pointer-events': 'none'});
    }
    view.legend([['Bin count', color(0)], ...(view.get('curve') === 'show' ? [['Frequency curve', color(1), 'line']] : [])]);
    view.detail(number(selected.start) + '–' + number(selected.end) + ' ' + unit(data).toLowerCase() + ' · ' +
      number(selected.count) + ' in bin · ' + number(sum(bins, bin => bin.count)) + ' observations total');
    view.note(preCounted ? 'Pre-counted intervals retain their supplied boundaries and counts.' :
      'Each bin includes its lower boundary. The final bin also includes the maximum observation.');
    view.table('Histogram bins', ['Interval', 'Count'], bins.map(bin =>
      [key(bin), number(bin.start) + '–' + number(bin.end), number(bin.count)]), key(selected), choose);
  });
}

export function scatter(view, data) {
  const groups = list(data.rows.map(row => row.group));
  view.select('group', 'Group', [['*', 'All groups'], ...groups.map((name, index) => [String(index), name])]);
  return view.draw(() => {
    const group = groups[Number(view.get('group'))];
    const shown = group === undefined ? data.rows : data.rows.filter(row => row.group === group);
    const selected = shown.find(row => row.id === view.get('selected')) ?? shown.reduce((a, b) => a.y > b.y ? a : b);
    const choose = id => view.set('selected', id);
    const chart = view.chart('Individual observations and selected crosshair');
    const x = range(data.rows.map(row => row.x), {zero: false}).range([chart.left, chart.right]);
    const y = range(data.rows.map(row => row.y), {zero: false}).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xText: data.xUnit, yText: data.yUnit});
    const crosshair = {class: 'ana-guide', 'stroke-dasharray': '2 3'};
    rule(chart.root, x(selected.x), chart.top, x(selected.x), chart.bottom, crosshair);
    rule(chart.root, chart.left, y(selected.y), chart.right, y(selected.y), crosshair);
    for (const row of [...shown.filter(item => item !== selected), selected]) {
      const dot = point(chart.root, x(row.x), y(row.y), {fill: color(groups.indexOf(row.group)), r: row === selected ? 7 : 5});
      view.mark(dot, row.id, row.id + ', ' + row.group + ', ' + number(row.x) + ' and ' + number(row.y), selected.id, choose);
    }
    view.legend(groups.map((name, index) => [name, color(index), 'dot']));
    view.detail(selected.id + ' · ' + selected.group + ' · ' + data.xUnit + ' ' + number(selected.x) +
      ' · ' + data.yUnit + ' ' + number(selected.y));
    view.table('Observations', ['ID', 'Group', data.xUnit, data.yUnit], shown.map(row =>
      [row.id, row.id, row.group, number(row.x), number(row.y)]), selected.id, choose);
  });
}

export function density(view, data) {
  view.select('mode', 'Display', [['dots', 'Dots'], ['hex', 'Hexagon counts'], ['density', 'Density contours']]);
  const xDomain = range(data.rows.map(row => row.x), {zero: false}).domain();
  const yDomain = range(data.rows.map(row => row.y), {zero: false}).domain();
  const regions = ['West', 'Center', 'East'];
  const width = (xDomain[1] - xDomain[0]) / regions.length;
  const count = region => data.rows.filter(row => Math.min(regions.length - 1,
    Math.floor((row.x - xDomain[0]) / width)) === region).length;
  return view.draw(() => {
    const mode = view.get('mode');
    const selected = Number(view.get('region', 1));
    const current = regions[selected] ? selected : 1;
    const choose = region => view.set('region', region);
    const chart = view.chart('Observation concentration and selectable regions');
    const x = range(xDomain, {zero: false, nice: false}).range([chart.left, chart.right]);
    const y = range(yDomain, {zero: false, nice: false}).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xText: data.xUnit, yText: data.yUnit});
    const options = {x: 'x', y: 'y'};
    const mark = mode === 'hex' ? dot(data.rows, hexbin({r: 'count'}, {...options, symbol: 'hexagon',
      fill: color(0), fillOpacity: 0.75, stroke: 'var(--surface)', binWidth: 25, clip: true}))
      : mode === 'density' ? contour(data.rows, {...options, stroke: color(0), fill: color(0), strokeOpacity: 0.48,
        fillOpacity: 0.13, bandwidth: 19, thresholds: 7, clip: true})
      : dot(data.rows, {...options, r: 3.4, fill: color(0), fillOpacity: 0.7, clip: true});
    const layer = plot({width: chart.width, height: chart.height, marginLeft: chart.left,
      marginRight: chart.width - chart.right, marginTop: chart.top, marginBottom: chart.height - chart.bottom,
      x: {axis: null, domain: xDomain}, y: {axis: null, domain: yDomain}, r: {range: [0, 13]}, marks: [mark]});
    layer.querySelectorAll('style').forEach(style => style.remove());
    layer.removeAttribute('style');
    layer.querySelectorAll('[style]').forEach(element => element.removeAttribute('style'));
    layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('class', 'ana-plot-layer');
    chart.root.append(layer);
    for (const [index, region] of regions.entries()) {
      const left = x(xDomain[0] + index * width);
      const boundary = x(xDomain[0] + (index + 1) * width);
      const mark = rect(chart.root, left, chart.top, boundary - left, chart.bottom - chart.top, {
        class: 'ana-region', fill: current === index ? 'var(--accent)' : 'transparent', 'fill-opacity': 0.07,
      });
      view.mark(mark, index, region + ', ' + number(count(index)) + ' observations', current, choose);
      svg('text', chart.root, {x: (left + boundary) / 2, y: chart.top - 9, 'text-anchor': 'middle',
        class: 'ana-label ana-node-text' + (current === index ? ' ana-strong' : '')}, region);
    }
    view.legend([[mode === 'hex' ? 'Larger hexagons contain more observations' : mode === 'density' ?
      'More contours indicate higher estimated density' : 'One dot per observation', color(0), mode === 'density' ? undefined : 'dot']]);
    view.detail(regions[current] + ' · ' + number(count(current)) + ' of ' + number(data.rows.length) + ' observations');
    view.table('Region counts', ['Region', 'Observations'], regions.map((region, index) =>
      [index, region, number(count(index))]), current, choose);
  });
}
