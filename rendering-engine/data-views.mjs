import { assertLayoutHeight, circle, esc, g, line, mixColor, num, path, rect, stack, textBlock, textWidth } from './primitives.mjs';
import { cardInset, panel } from './blocks.mjs';

function* tableFields(row, columns, width, ctx) {
  for (const [index, value] of row.entries()) {
    yield stack(
      [
        textBlock(columns[index], width, ctx, {
          size: 12,
          weight: 600,
          color: ctx.c.muted,
        }),
        textBlock(String(value ?? '—'), width, ctx, { size: 14, weight: typeof value === 'number' ? 600 : 400 }),
      ],
      2,
      ctx.nodeId,
    );
  }
}
function tableGrid(p, w, ctx) {
  const cw = w / p.columns.length;
  const numeric = p.columns.map((_, index) =>
    p.rows.some(row => typeof row[index] === 'number') &&
    p.rows.every(row => row[index] == null || typeof row[index] === 'number'),
  );
  let y = 0;
  let svg = '';
  for (const [ri, row] of [p.columns, ...p.rows].entries()) {
    const header = ri === 0;
    const blocks = row.map((value, index) =>
      textBlock(String(value ?? '—'), cw - 20, ctx, {
        size: 13,
        weight: header || typeof value === 'number' ? 700 : 400,
        align: numeric[index] ? 'end' : 'start',
        color: header ? ctx.c.muted : ctx.c.text,
      }),
    );
    const height = Math.max(...blocks.map((block) => block.height)) + 22;
    const end = y + height;
    assertLayoutHeight(end, ctx.nodeId);
    if (header) svg += rect(0, y, w, height, ctx.c.surface, 'none', 8);
    for (const [index, block] of blocks.entries())
      svg += g(index * cw + 10, y + 11, block.svg);
    if (!header) svg += line(0, end, w, end, ctx.c.border);
    y = end;
  }
  return { height: y, svg };
}
function* tableBlocks(p, w, ctx) {
  const mobile = w < Math.max(420, p.columns.length * 96);
  if (mobile) {
    for (const row of p.rows) {
      const body = stack(
        tableFields(row, p.columns, w - 24, ctx),
        9,
        ctx.nodeId,
      );
      yield panel(w, ctx, body, {
        padding: 12,
        fill: ctx.c.canvas,
      });
    }
    if (!p.rows.length)
      yield textBlock(p.columns.join(' • '), w, ctx, { weight: 600 });
  } else {
    yield tableGrid(p, w, ctx);
  }
  if (p.caption) yield textBlock(p.caption, w, ctx, { size: 12, color: ctx.c.muted });
}
export function table(p, w, ctx) {
  return stack(tableBlocks(p, w, ctx), 8, ctx.nodeId);
}
function chartLegend(items, width, ctx, gap) {
  return stack(
    items.map(({ label, color }) => {
      const block = textBlock(label, width - 18, ctx, { size: 12, color: ctx.c.muted });
      return {
        height: block.height,
        svg: circle(5, 8.5, 4, color) + g(18, 0, block.svg),
      };
    }),
    gap,
    ctx.nodeId,
  );
}

function pieChart(p, width, ctx) {
  const categories = p.data.map((point, index) => ({
    label: point.label,
    value: point.values[p.series[0].key],
    color: ctx.c.chart[index],
  }));
  const total = categories.reduce((sum, point) => sum + point.value, 0);
  const radius = Math.min(95, (width - 12) / 2);
  const cx = width / 2;
  const cy = radius + 10;
  let start = -Math.PI / 2;
  let svg = '';
  for (const { value, color } of categories) {
    const fraction = value / total;
    if (fraction <= 0) continue;
    if (fraction === 1) {
      svg += circle(cx, cy, radius, color);
      continue;
    }
    const end = start + fraction * Math.PI * 2;
    const x1 = cx + radius * Math.cos(start);
    const y1 = cy + radius * Math.sin(start);
    const x2 = cx + radius * Math.cos(end);
    const y2 = cy + radius * Math.sin(end);
    const first = `${num(x1)} ${num(y1)}`;
    const last = `${num(x2)} ${num(y2)}`;
    // SVG omits an arc whose endpoints coincide at the serialized precision.
    if (fraction > 0.5 && first === last) {
      svg += circle(cx, cy, radius, color);
    } else {
      svg += path(
        `M${num(cx)} ${num(cy)}L${first}A${num(radius)} ${num(radius)} 0 ${fraction > 0.5 ? 1 : 0} 1 ${last}Z`,
        ctx.c.canvas,
        1.5,
        color,
      );
    }
    start = end;
  }
  const legend = categories.map(({ label, value, color }) => ({
    label: `${label} · ${value} (${((100 * value) / total).toFixed(1)}%)`,
    color,
  }));
  return [
    { height: 2 * radius + 20, svg },
    p.unit ? textBlock(p.unit, width, ctx, { size: 12, color: ctx.c.muted }) : null,
    chartLegend(legend, width, ctx, 5),
  ];
}

function cartesianChart(p, width, ctx) {
  const top = 14;
  const plotHeight = 170;
  const values = p.data.flatMap((point) =>
    p.series.map(({ key }) => point.values[key]),
  );
  const low = Math.min(0, ...values);
  const maximum = Math.max(0, ...values);
  const high = low === maximum ? 1 : maximum;
  const range = high - low;
  const yPosition = (value) =>
    top + plotHeight - ((value - low) / range) * plotHeight;
  const zero = yPosition(0);
  const ticks = Array.from({ length: 5 }, (_, i) => {
    const fraction = i / 4;
    const value = low + range * fraction;
    const rounded = Number(value.toPrecision(3));
    return {
      y: top + plotHeight * (1 - fraction),
      label:
        Math.abs(value) >= 100000 ? rounded.toExponential() : String(rounded),
    };
  });
  const left = Math.max(
    58,
    ...ticks.map(({ label }) => Math.ceil(textWidth(label, 10) + 8)),
  );
  const plotWidth = width - left - 8;
  const step = plotWidth / p.data.length;
  let svg = ticks
    .map(
      ({ y, label }) =>
        line(left, y, left + plotWidth, y, mixColor(ctx.c.canvas, ctx.c.border, 0.78)) +
        g(
          0,
          y - 8,
          textBlock(label, left - 5, ctx, {
            size: 10,
            align: 'end',
            color: ctx.c.muted,
          }).svg,
        ),
    )
    .join('');
  svg += line(left, zero, left + plotWidth, zero, mixColor(ctx.c.border, ctx.c.muted, 0.36));

  const band = (step * 0.78) / p.series.length;
  p.series.forEach(({ key }, seriesIndex) => {
    const color = ctx.c.chart[seriesIndex];
    const points = p.data.map((point, i) => [
      left + step * (i + 0.5),
      yPosition(point.values[key]),
    ]);
    if (p.kind === 'bar') {
      for (const [x, y] of points) {
        const barX = x - (band * p.series.length) / 2 + seriesIndex * band;
        svg += rect(
          barX,
          Math.min(y, zero),
          band * 0.9,
          Math.abs(y - zero),
          color,
          'none',
          Math.min(4, band / 4, Math.abs(y - zero) / 2),
        );
      }
      return;
    }
    const dataPath = points
      .map(([x, y], i) => `${i ? 'L' : 'M'}${num(x)} ${num(y)}`)
      .join('');
    if (p.kind === 'area') {
      const closed = `${dataPath}L${num(points.at(-1)[0])} ${num(zero)}L${num(points[0][0])} ${num(zero)}Z`;
      svg += `<g opacity="0.14">${path(closed, 'none', 0, color)}</g>`;
    }
    svg += path(dataPath, color, 2.35);
    if (points.length <= 25)
      for (const [x, y] of points) svg += circle(x, y, 3.15, color, ctx.c.canvas);
  });

  const labelCount = Math.max(1, Math.floor(plotWidth / 64));
  const interval = Math.ceil(p.data.length / labelCount);
  const labelWidth = Math.min(64, Math.max(step * interval, 25));
  let labelHeight = 14;
  for (let i = 0; i < p.data.length; i += interval) {
    const label = textBlock(p.data[i].label, labelWidth, ctx, {
      size: 10,
      color: ctx.c.muted,
      align: 'center',
    });
    labelHeight = Math.max(labelHeight, label.height);
    const x = Math.min(
      width - labelWidth,
      Math.max(0, left + step * (i + 0.5) - labelWidth / 2),
    );
    svg += g(x, top + plotHeight + 7, label.svg);
  }
  const legend = p.series.map(({ label }, i) => ({
    label,
    color: ctx.c.chart[i],
  }));
  return [
    { height: top + plotHeight + 9 + labelHeight, svg },
    p.unit ? textBlock(p.unit, width, ctx, { size: 12, color: ctx.c.muted }) : null,
    chartLegend(legend, width, ctx, 4),
  ];
}

export function chart(p, w, ctx) {
  const width = w - cardInset;
  const title = p.title ? textBlock(p.title, width, ctx, { size: 16, weight: 700 }) : null;
  const chartBlocks =
    p.kind === 'pie' ? pieChart(p, width, ctx) : cartesianChart(p, width, ctx);
  const body = stack([title, ...chartBlocks], 10, ctx.nodeId);
  const values = p.data
    .map(
      (point) =>
        `${point.label}: ${p.series.map(({ label, key }) => `${label} ${point.values[key]}`).join(', ')}`,
    )
    .join('; ');
  return panel(w, ctx, {
    height: body.height,
    svg: `<desc>${esc(values)}</desc>` + body.svg,
  });
}
