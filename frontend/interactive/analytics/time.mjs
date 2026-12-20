import { area as areaPath, line, sum } from 'd3';
import { axes, band, color, date, guide, html, label, measured, number, point, range, rect, rule, signed, svg, timeScale, unit, utcDate } from './plot.mjs';

const byDate = rows => rows.map(row => ({...row, instant: utcDate(row.date)})).sort((a, b) => a.instant - b.instant);
const stepDay = 86400000;
const visible = (view, series) => {
  const enabled = view.get('series', series);
  return Array.isArray(enabled) ? series.filter(key => enabled.includes(key)) : series;
};

function trace(root, rows, x, y, get, attrs) {
  return svg('path', root, {
    d: line().defined(row => get(row) !== null).x(row => x(row.instant)).y(row => y(get(row)))(rows),
    fill: 'none', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', ...attrs,
  });
}

export function trend(view, data) {
  const rows = byDate(data.rows);
  view.select('window', 'Moving average', [['0', 'Off'], ['3', '3 calendar days'], ['7', '7 calendar days']], '3');
  return view.draw(() => {
    const days = +view.get('window', '3');
    const values = rows.map(row => {
      // Use recorded values in the trailing calendar window. The explicit missing day breaks both lines.
      const history = rows.filter(other => other.value !== null && other.instant <= row.instant &&
        row.instant - other.instant < days * stepDay);
      return {...row, average: row.value === null || !history.length ? null : sum(history, item => item.value) / history.length};
    });
    const selected = values.find(row => row.date === view.get('selected')) ?? values.find(row => row.value !== null) ?? values[0];
    const choose = key => view.set('selected', key);
    const chart = view.chart('Orders by date and trailing moving average');
    const x = timeScale(rows.map(row => row.instant)).range([chart.left, chart.right]);
    const y = range(rows.map(row => row.value).filter(value => value !== null)).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: date});
    guide(chart.root, x(selected.instant), chart.top, chart.bottom);
    if (days) trace(chart.root, values, x, y, row => row.average, {stroke: color(1), 'stroke-dasharray': '1 5'});
    trace(chart.root, values, x, y, row => row.value, {stroke: color(0)});
    for (const row of values) {
      const missing = row.value === null;
      const dot = point(chart.root, x(row.instant), y(row.value ?? 0),
        {fill: missing ? 'var(--surface)' : color(0), stroke: missing ? 'var(--muted)' : undefined, r: 4});
      view.mark(dot, row.date, date(row.instant) + ', ' + measured(row.value), selected.date, choose);
    }
    view.legend([['Daily value', color(0), 'line'], ...(days ? [[days + '-day average', color(1), 'dash']] : []), ['Unmeasured day', 'var(--surface)', 'missing']]);
    view.detail(date(selected.instant) + ' · ' + measured(selected.value) + ' ' + unit(data).toLowerCase() +
      (days ? ' · Average ' + measured(selected.average) : ''));
    view.table('Daily observations', ['Date', unit(data), ...(days ? ['Moving average'] : [])],
      values.map(row => [row.date, row.date, measured(row.value), ...(days ? [measured(row.average)] : [])]), selected.date, choose);
  });
}

export function area(view, data) {
  const rows = byDate(data.rows);
  view.select('mode', 'View', [['total', 'Visible total'], ['stack', 'Stacked components']], 'total');
  view.checks('series', 'Include', data.series);
  return view.draw(() => {
    const keys = visible(view, data.series);
    const selected = rows.find(row => row.date === view.get('selected')) ?? rows.at(-1);
    const choose = key => view.set('selected', key);
    const totalOnly = view.get('mode') === 'total';
    const total = row => sum(keys, key => row[key]);
    const chart = view.chart('Volume and its components over time');
    const x = timeScale(rows.map(row => row.instant)).range([chart.left, chart.right]);
    const y = range(rows.map(total)).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: date});
    const groups = totalOnly ? ['Total'] : keys;
    groups.forEach((key, index) => {
      const lower = row => totalOnly ? 0 : sum(keys.slice(0, index), item => row[item]);
      const upper = row => totalOnly ? total(row) : lower(row) + row[key];
      svg('path', chart.root, {
        d: areaPath().x(row => x(row.instant)).y0(row => y(lower(row))).y1(row => y(upper(row)))(rows),
        fill: totalOnly ? color(0) : color(data.series.indexOf(key)), 'fill-opacity': totalOnly ? 0.14 : 0.85,
        stroke: totalOnly ? undefined : 'var(--surface)', 'stroke-width': 1.5,
      });
    });
    const outline = totalOnly ? color(0) : 'var(--ink)';
    guide(chart.root, x(selected.instant), chart.top, chart.bottom);
    if (keys.length) trace(chart.root, rows, x, y, total, {stroke: outline, 'stroke-width': totalOnly ? 2.25 : 1.5});
    for (const row of rows) {
      const dot = point(chart.root, x(row.instant), y(total(row)), {class: 'ana-hollow', stroke: outline, r: 4});
      view.mark(dot, row.date, date(row.instant) + ', ' + number(total(row)), selected.date, choose);
    }
    if (groups.length) view.legend(groups.map(key => [key, totalOnly ? color(0) : color(data.series.indexOf(key))]));
    view.detail(keys.length ? date(selected.instant) + ' · ' + number(total(selected)) + ' ' + unit(data).toLowerCase() +
      ' across ' + keys.join(', ') : 'Choose a component to include in the total.');
    view.table('Period totals', ['Date', ...keys, 'Visible total'], rows.map(row => [
      row.date, row.date, ...keys.map(key => number(row[key])), number(total(row)),
    ]), selected.date, choose);
  });
}

/** Split two series into runs with one leader. Crossings use the same linear interpolation as the drawn lines. */
function leadRuns(rows, gap) {
  const runs = [], crossings = [];
  let last;
  for (let index = 1; index < rows.length; index++) {
    const from = rows[index - 1], to = rows[index];
    const before = gap(from), after = gap(to);
    if (before === null || after === null) {
      last = undefined;
      continue;
    }
    const steps = [from, to];
    if (before * after < 0) {
      const share = before / (before - after);
      const value = from.a + (to.a - from.a) * share;
      steps.splice(1, 0, {instant: new Date(+from.instant + (to.instant - from.instant) * share), a: value, b: value});
    }
    for (let step = 1; step < steps.length; step++) {
      const start = steps[step - 1], end = steps[step];
      const sign = Math.sign(gap(start) || gap(end));
      if (!sign) continue;
      if (last?.sign === sign && last.points.at(-1) === start) last.points.push(end);
      else {
        if (last && last.sign !== sign) crossings.push(start);
        runs.push(last = {sign, points: [start, end]});
      }
    }
  }
  return {runs, crossings};
}

let hatches = 0;

export function difference(view, data) {
  const [first, second] = data.series;
  const rows = byDate(data.rows.map(row => ({date: row.date, a: row[first], b: row[second]})));
  const gap = row => row.a === null || row.b === null ? null : row.a - row.b;
  const gapText = row => gap(row) === null ? 'Unavailable' : signed(gap(row));
  const leader = row => gap(row) === null ? 'Unavailable' : gap(row) > 0 ? first : gap(row) < 0 ? second : 'Equal';
  const {runs, crossings} = leadRuns(rows, gap);
  const hatch = 'ana-hatch-' + ++hatches;
  return view.draw(() => {
    const selected = rows.find(row => row.date === view.get('selected')) ?? rows.findLast(row => gap(row) !== null) ?? rows.at(-1);
    const choose = key => view.set('selected', key);
    const chart = view.chart(first + ' and ' + second + ' with the gap between them', 300);
    const x = timeScale(rows.map(row => row.instant)).range([chart.left, chart.right]);
    const y = range(rows.flatMap(row => [row.a, row.b]).filter(value => value !== null), {zero: false}).range([chart.bottom, chart.top]);
    const pattern = svg('pattern', svg('defs', chart.root), {id: hatch, width: 6, height: 6,
      patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)'});
    rect(pattern, 0, 0, 6, 6, {fill: color(1), 'fill-opacity': 0.12});
    rule(pattern, 1, 0, 1, 6, {stroke: color(1), 'stroke-width': 1.5, 'stroke-opacity': 0.7});
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: date});
    for (const {sign, points} of runs) {
      svg('path', chart.root, {
        d: areaPath().x(row => x(row.instant)).y0(row => y(row.b)).y1(row => y(row.a))(points),
        class: 'ana-plot-layer', 'data-leader': sign > 0 ? first : second,
        ...(sign > 0 ? {fill: color(0), 'fill-opacity': 0.2} : {fill: 'url(#' + hatch + ')'}),
      });
    }
    guide(chart.root, x(selected.instant), chart.top, chart.bottom);
    trace(chart.root, rows, x, y, row => row.b, {stroke: color(1), 'stroke-dasharray': '5 5'});
    trace(chart.root, rows, x, y, row => row.a, {stroke: color(0)});
    for (const row of rows) {
      const mark = svg('g', chart.root), left = x(row.instant);
      if (row === selected && gap(row) !== null) rule(mark, left, y(row.a), left, y(row.b), {stroke: 'var(--ink)', 'stroke-width': 2});
      if (row.a !== null) point(mark, left, y(row.a), {fill: color(0), r: 4});
      if (row.b !== null) rect(mark, left - 4, y(row.b) - 4, 8, 8, {fill: color(1), rx: 1});
      if (gap(row) === null) rect(mark, left - 4, chart.bottom - 4, 8, 8, {class: 'ana-missing'});
      view.mark(mark, row.date, date(row.instant) + ', ' + first + ' ' + measured(row.a) + ', ' + second + ' ' + measured(row.b) +
        ', gap ' + gapText(row), selected.date, choose);
    }
    for (const row of crossings) point(chart.root, x(row.instant), y(row.a),
      {class: 'ana-hollow ana-crossing', stroke: 'var(--ink)', r: 3.5, 'pointer-events': 'none'});
    // Name each leader once, at its widest gap: the first above the pair of lines, the second below.
    for (const sign of [1, -1]) {
      const led = rows.filter(row => gap(row) * sign > 0);
      if (!led.length) continue;
      const widest = led.reduce((best, row) => Math.abs(gap(row)) > Math.abs(gap(best)) ? row : best);
      const caption = label(sign > 0 ? first : second, 94) + ' by ' + number(Math.abs(gap(widest)));
      const half = caption.length * 3.4;
      svg('text', chart.root, {
        x: Math.max(chart.left + half, Math.min(chart.right - half, x(widest.instant))),
        y: sign > 0 ? Math.max(chart.top + 2, y(widest.a) - 11) : Math.min(chart.bottom - 6, y(widest.a) + 20),
        'text-anchor': 'middle', class: 'ana-label ana-outlined ana-strong ana-node-text',
      }, caption);
    }
    const stripes = 'repeating-linear-gradient(135deg, ' + color(1) + ' 0 2px, var(--surface) 2px 4px)';
    view.legend([[first, color(0), 'line'], [second, color(1), 'dash'],
      ...(runs.some(run => run.sign > 0) ? [[first + ' higher', color(0)]] : []),
      ...(runs.some(run => run.sign < 0) ? [[second + ' higher', stripes]] : []),
      ...(crossings.length ? [['Crossing', 'var(--ink)', 'ring']] : []),
      ...(rows.some(row => gap(row) === null) ? [['Gap unavailable', 'var(--surface)', 'missing']] : [])]);
    view.detail(date(selected.instant) + ' · ' + first + ' ' + measured(selected.a) + ' · ' + second + ' ' + measured(selected.b) +
      ' · Gap ' + gapText(selected) + (gap(selected) === null ? '' : ' ' + unit(data).toLowerCase()));
    view.note('Gap is ' + first + ' minus ' + second + '. ' + (crossings.length ? 'Crossings are interpolated between recorded dates.' : 'No crossing appears between recorded dates.'));
    view.table('Paired values', ['Date', first, second, 'Gap', 'Higher'], rows.map(row =>
      [row.date, row.date, measured(row.a), measured(row.b), gapText(row), leader(row)]), selected.date, choose);
  });
}

export function mixedTime(view, data) {
  const rows = data.rows.map(row => ({...row, from: utcDate(row.start), to: utcDate(row.end)})).sort((a, b) => a.from - b.from);
  view.select('benchmark', 'Benchmark', [['show', 'Show target'], ['hide', 'Hide target']]);
  return view.draw(() => {
    const showTarget = view.get('benchmark') === 'show';
    const selected = rows.find(row => row.start === view.get('selected')) ?? rows[1] ?? rows[0];
    const choose = key => view.set('selected', key);
    const chart = view.chart('Request intervals compared with target');
    const x = timeScale(rows.flatMap(row => [row.from, row.to])).range([chart.left, chart.right]);
    const y = range(rows.flatMap(row => [row.value, ...(showTarget ? [row.target] : [])])).range([chart.bottom, chart.top]);
    band(chart.root, x(selected.from), chart.top, x(selected.to) - x(selected.from), chart.bottom - chart.top);
    axes(chart.root, x, y, chart, {yText: unit(data), xTick: date});
    for (const row of rows) {
      const xStart = x(row.from), xEnd = x(row.to);
      const bar = rect(chart.root, xStart, y(row.value), xEnd - xStart, y(0) - y(row.value), {
        class: 'ana-banded', fill: color(0), rx: 3,
      });
      view.mark(bar, row.start, date(row.from) + ' to ' + date(row.to) + ', ' + number(row.value), selected.start, choose);
      if (showTarget) {
        rule(chart.root, xStart, y(row.target), xEnd, y(row.target), {class: 'ana-halo', 'stroke-width': 7});
        rule(chart.root, xStart, y(row.target), xEnd, y(row.target), {
          stroke: color(1), 'stroke-width': 3, 'pointer-events': 'none',
        });
      }
    }
    view.legend([['Volume', color(0)], ...(showTarget ? [['Target', color(1), 'line']] : [])]);
    view.detail(date(selected.from) + ' to ' + date(selected.to) + ' · ' + number((selected.to - selected.from) / stepDay) +
      ' days · ' + number(selected.value) + ' ' + unit(data).toLowerCase() +
      (showTarget ? ' · Target ' + number(selected.target) : ''));
    view.note('The right edge is the exclusive end date. Bar width represents duration.');
    view.table('Intervals', ['Start UTC', 'End UTC', unit(data), ...(showTarget ? ['Target'] : [])],
      rows.map(row => [row.start, row.start, row.end, number(row.value), ...(showTarget ? [number(row.target)] : [])]), selected.start, choose);
  });
}

export function facets(view, data) {
  const rows = byDate(data.rows);
  const regions = Array.from(new Set(data.rows.map(row => row.region)));
  view.select('region', 'Region', [['*', 'All regions'], ...regions.map((region, index) => [String(index), region])]);
  return view.draw(() => {
    const filter = view.get('region');
    const selectedRegion = regions[Number(filter)];
    const groups = selectedRegion === undefined ? regions : [selectedRegion];
    const grid = html('div', view.frame, undefined, {class: 'ana-facets'});
    const count = Math.max(1, Math.min(groups.length, Math.floor((view.width + 24) / 244)));
    const width = Math.floor((view.width - (count - 1) * 24) / count);
    const scale = range(rows.map(row => row.value));
    const dateScale = timeScale(rows.map(row => row.instant));
    const key = row => JSON.stringify([row.region, row.date]);
    const shown = rows.filter(row => groups.includes(row.region));
    const selected = shown.find(row => key(row) === view.get('selected')) ?? shown[0];
    const choose = item => view.set('selected', item);
    for (const group of groups) {
      const card = html('div', grid, undefined, {class: 'ana-facet'});
      html('h3', card, group);
      const chart = view.chart(group + ' trend', 172, {left: 30, right: 12, top: 18, bottom: 34}, card, width);
      const x = dateScale.copy().range([chart.left, chart.right]);
      const y = scale.copy().range([chart.bottom, chart.top]);
      const fill = color(regions.indexOf(group));
      const subset = shown.filter(row => row.region === group);
      axes(chart.root, x, y, chart, {xTick: date});
      trace(chart.root, subset, x, y, row => row.value, {stroke: fill});
      for (const row of subset) {
        const dot = point(chart.root, x(row.instant), y(row.value), {fill, r: 4});
        view.mark(dot, key(row), group + ' ' + date(row.instant) + ', ' + number(row.value), key(selected), choose);
      }
    }
    view.detail(selected.region + ' · ' + date(selected.instant) + ' · ' + number(selected.value) + ' ' + unit(data).toLowerCase() + '.');
    view.note('Each panel uses the same dates and value scale. ' + unit(data) + ', range ' + scale.domain().map(number).join(' to ') + '.');
    view.table('Regional observations', ['Region', 'Date', unit(data)], shown.map(row => [key(row), row.region, row.date, number(row.value)]), key(selected), choose);
  });
}

export function customMarks(view, data) {
  const rows = byDate(data.rows);
  const getDeviation = row => row.value - row.target;
  const largest = rows.reduce((best, row) => Math.abs(getDeviation(row)) > Math.abs(getDeviation(best)) ? row : best);
  view.select('annotation', 'Deviation annotation', [['show', 'Show leader'], ['hide', 'Hide leader']]);
  return view.draw(() => {
    const selected = rows.find(row => row.date === view.get('selected')) ?? largest;
    const choose = key => view.set('selected', key);
    const chart = view.chart('Observed volume and target with an annotated deviation', 286, {top: 68});
    const x = timeScale(rows.map(row => row.instant)).range([chart.left, chart.right]);
    const y = range(rows.flatMap(row => [row.value, row.target])).range([chart.bottom, chart.top]);
    axes(chart.root, x, y, chart, {xTick: date});
    trace(chart.root, rows, x, y, row => row.target, {stroke: color(1), 'stroke-dasharray': '5 5'});
    trace(chart.root, rows, x, y, row => row.value, {stroke: color(0)});
    if (view.get('annotation') === 'show') {
      const location = x(largest.instant), tip = y(largest.value);
      const labelX = Math.min(chart.right - 88, Math.max(chart.left, location - 72));
      rule(chart.root, location, y(largest.target), location, tip, {stroke: 'var(--muted)', 'stroke-dasharray': '2 3'});
      svg('path', chart.root, {
        d: 'M' + location + ' ' + tip + ' L' + location + ' 49 L' + labelX + ' 49',
        fill: 'none', stroke: 'var(--muted)', 'pointer-events': 'none',
      });
      const text = svg('text', chart.root, {x: labelX, y: 26, class: 'ana-label ana-outlined ana-strong'});
      svg('tspan', text, {x: labelX}, 'Largest deviation');
      svg('tspan', text, {x: labelX, dy: 14}, signed(getDeviation(largest)) + ' · ' + date(largest.instant));
    }
    for (const row of rows) {
      view.mark(point(chart.root, x(row.instant), y(row.value), {fill: color(0), r: 4}), row.date,
        date(row.instant) + ' deviation ' + signed(getDeviation(row)), selected.date, choose);
    }
    view.legend([['Observed', color(0), 'line'], ['Target', color(1), 'dash']]);
    view.detail(date(selected.instant) + ' · Observed ' + number(selected.value) + ' · Target ' + number(selected.target) +
      ' · Difference ' + signed(getDeviation(selected)) + ' ' + unit(data).toLowerCase());
    view.table('Observed and target', ['Date', 'Observed', 'Target', 'Deviation'],
      rows.map(row => [row.date, row.date, number(row.value), number(row.target), signed(getDeviation(row))]), selected.date, choose);
  });
}
