import { tokens } from './contract.generated.mjs';
import {
  esc,
  num,
  g,
  rect,
  line,
  path,
  circle,
  icon,
  textBlock,
  stack,
  columns,
  tone,
  space,
  arrowHead,
  textWidth,
  assertLayoutHeight,
} from './primitives.mjs';
const tb = textBlock;
const T = tokens.type;
const cardInset = tokens.space.card * 2;
const componentMinWidths = Object.freeze({ chart: 200, flow: 160 });

export const minimumComponentWidth = (type) => componentMinWidths[type] ?? 96;

function minimumLayoutWidth(node) {
  const inset = node.type === 'card' ? cardInset : 0;
  const widths = (node.children ?? []).map(
    (child) => minimumLayoutWidth(child) + inset,
  );
  return Math.max(minimumComponentWidth(node.type), ...widths);
}

function nodeColumns(
  children,
  width,
  count,
  gap,
  ctx,
  render,
  align = 'start',
) {
  const minimum = Math.max(
    tokens.breakpoints.minColumn,
    ...children.map(minimumLayoutWidth),
  );
  return columns(
    children,
    width,
    count,
    gap,
    (node, w) => render(node, w, ctx),
    { align, minWidth: minimum, path: ctx.nodeId },
  );
}

function panel(
  w,
  ctx,
  body,
  {
    padding = tokens.space.card,
    border = ctx.c.border,
    fill = ctx.c.canvas,
    radius = tokens.radius.card,
  } = {},
) {
  const height = body.height + padding * 2;
  assertLayoutHeight(height, ctx.nodeId);
  return {
    height,
    svg:
      rect(0, 0, w, height, fill, border, radius) +
      g(padding, padding, body.svg),
  };
}
function* childBlocks(children, width, ctx, render) {
  for (const child of children) yield render(child, width, ctx);
}
function* sectionBlocks(p, w, ctx, children, render) {
  yield tb(p.title, w, ctx, { size: T.section, weight: 600 });
  if (p.description)
    yield tb(p.description, w, ctx, { size: T.caption, color: ctx.c.muted });
  yield* childBlocks(children, w, ctx, render);
}
function* cardBlocks(p, w, ctx, children) {
  if (p.icon) {
    const x =
      p.align === 'center' ? (w - 24) / 2 : p.align === 'end' ? w - 24 : 0;
    yield { height: 24, svg: icon(p.icon, x, 0, 24, tone(ctx, p.tone)) };
  }
  yield tb(p.title, w, ctx, { weight: 600, size: T.card, align: p.align });
  if (p.description)
    yield tb(p.description, w, ctx, {
      size: T.caption,
      color: ctx.c.muted,
      align: p.align,
    });
  yield* children;
}
/** @param {Iterable<{height: number, svg: string}>} [children] */
function card(p, w, ctx, children = []) {
  const body = stack(
    cardBlocks(p, w - cardInset, ctx, children),
    7,
    ctx.nodeId,
  );
  return panel(w, ctx, body, {
    border: p.tone && p.tone !== 'neutral' ? tone(ctx, p.tone) : ctx.c.border,
  });
}
function list(p, w, ctx) {
  const markerSize = 14;
  const markerWidth = p.ordered
    ? Math.max(23, Math.ceil(textWidth(`${p.items.length}.`, markerSize) + 3))
    : 23;
  const indent = markerWidth + 4;
  function* items() {
    for (const [i, s] of p.items.entries()) {
      const mark = p.ordered ? `${i + 1}.` : '•';
      const b = tb(s, w - indent, ctx);
      yield {
        height: b.height,
        svg:
          g(
            0,
            0,
            tb(mark, markerWidth, ctx, { color: ctx.c.muted, size: markerSize })
              .svg,
          ) + g(indent, 0, b.svg),
      };
    }
  }
  return stack(items(), 8, ctx.nodeId);
}
function* tableFields(row, columns, width, ctx) {
  for (const [index, value] of row.entries()) {
    yield stack(
      [
        tb(columns[index], width, ctx, {
          size: 12,
          weight: 600,
          color: ctx.c.muted,
        }),
        tb(String(value ?? '—'), width, ctx, { size: 14 }),
      ],
      2,
      ctx.nodeId,
    );
  }
}
function tableGrid(p, w, ctx) {
  const cw = w / p.columns.length;
  let y = 0;
  let svg = '';
  for (const [ri, row] of [p.columns, ...p.rows].entries()) {
    const header = ri === 0;
    const blocks = row.map((value) =>
      tb(String(value ?? '—'), cw - 20, ctx, {
        size: 13,
        weight: header ? 600 : 400,
        color: header ? ctx.c.muted : ctx.c.text,
      }),
    );
    const height = Math.max(...blocks.map((block) => block.height)) + 20;
    const end = y + height;
    assertLayoutHeight(end, ctx.nodeId);
    svg += rect(0, y, w, height, header ? ctx.c.surface : ctx.c.canvas);
    for (const [index, block] of blocks.entries())
      svg += g(index * cw + 10, y + 10, block.svg);
    svg += line(0, end, w, end, ctx.c.border);
    y = end;
  }
  return { height: y, svg };
}
function* tableBlocks(p, w, ctx) {
  const mobile = w < Math.max(420, p.columns.length * 96);
  if (mobile) {
    for (const [index, row] of p.rows.entries()) {
      const body = stack(
        tableFields(row, p.columns, w - 24, ctx),
        9,
        ctx.nodeId,
      );
      yield panel(w, ctx, body, {
        padding: 12,
        fill: index % 2 ? ctx.c.surface : ctx.c.canvas,
      });
    }
    if (!p.rows.length)
      yield tb(p.columns.join(' • '), w, ctx, { weight: 600 });
  } else {
    yield tableGrid(p, w, ctx);
  }
  if (p.caption) yield tb(p.caption, w, ctx, { size: 12, color: ctx.c.muted });
}
function table(p, w, ctx) {
  return stack(tableBlocks(p, w, ctx), 8, ctx.nodeId);
}
function chartLegend(items, width, ctx, gap) {
  return stack(
    items.map(({ label, color }) => {
      const block = tb(label, width - 20, ctx, { size: 12 });
      return {
        height: block.height,
        svg: rect(0, 4, 10, 10, color, 'none', 2) + g(20, 0, block.svg),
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
    svg += path(
      `M${num(cx)} ${num(cy)}L${num(x1)} ${num(y1)}A${num(radius)} ${num(radius)} 0 ${fraction > 0.5 ? 1 : 0} 1 ${num(x2)} ${num(y2)}Z`,
      ctx.c.canvas,
      1,
      color,
    );
    start = end;
  }
  svg += circle(cx, cy, radius * 0.57, ctx.c.canvas);
  const legend = categories.map(({ label, value, color }) => ({
    label: `${label} · ${value} (${((100 * value) / total).toFixed(1)}%)`,
    color,
  }));
  return [
    { height: 2 * radius + 20, svg },
    p.unit ? tb(p.unit, width, ctx, { size: 12, color: ctx.c.muted }) : null,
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
        line(left, y, left + plotWidth, y, ctx.c.border) +
        g(
          0,
          y - 8,
          tb(label, left - 5, ctx, {
            size: 10,
            align: 'end',
            color: ctx.c.muted,
          }).svg,
        ),
    )
    .join('');
  svg += line(left, zero, left + plotWidth, zero, ctx.c.muted);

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
          Math.min(2, band / 4),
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
    svg += path(dataPath, color, 2);
    if (points.length <= 25)
      for (const [x, y] of points) svg += circle(x, y, 2.7, color);
  });

  const labelCount = Math.max(1, Math.floor(plotWidth / 64));
  const interval = Math.ceil(p.data.length / labelCount);
  const labelWidth = Math.min(64, Math.max(step * interval, 25));
  let labelHeight = 14;
  for (let i = 0; i < p.data.length; i += interval) {
    const label = tb(p.data[i].label, labelWidth, ctx, {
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
    p.unit ? tb(p.unit, width, ctx, { size: 12, color: ctx.c.muted }) : null,
    chartLegend(legend, width, ctx, 4),
  ];
}

function chart(p, w, ctx) {
  const width = w - cardInset;
  const title = p.title ? tb(p.title, width, ctx, { weight: 600 }) : null;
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
function flow(p, w, ctx) {
  const nodes = p.nodes,
    edges = p.edges;
  const ranks = new Map(nodes.map((n) => [n.id, 0])),
    indeg = new Map(nodes.map((n) => [n.id, 0])),
    adj = new Map(nodes.map((n) => [n.id, []]));
  for (const e of edges) {
    indeg.set(e.target, indeg.get(e.target) + 1);
    adj.get(e.source).push(e.target);
  }
  let q = nodes.filter((n) => indeg.get(n.id) === 0).map((n) => n.id);
  while (q.length) {
    const id = q.shift();
    for (const t of adj.get(id)) {
      ranks.set(t, Math.max(ranks.get(t), ranks.get(id) + 1));
      indeg.set(t, indeg.get(t) - 1);
      if (!indeg.get(t)) q.push(t);
    }
  }
  const rows = Array.from(
    { length: Math.max(...ranks.values()) + 1 },
    () => [],
  );
  nodes.forEach((n) => rows[ranks.get(n.id)].push(n));
  const max = Math.max(...rows.map((r) => r.length));
  const horizontal =
    p.direction === 'right' && w >= rows.length * 190 + (rows.length - 1) * 42;
  const simple =
    edges.every((e) => ranks.get(e.target) - ranks.get(e.source) === 1) &&
    edges.length <= nodes.length + 3 &&
    nodes.length <= 14 &&
    max <= 4;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  let result;
  if (
    !simple ||
    (!horizontal && w < max * 160 + (max - 1) * 12) ||
    edges.some((e) => e.label) ||
    rows.some((r, i) => i > 0 && r.length > 1 && rows[i - 1].length > 1)
  ) {
    // Dense/labelled graphs use readable topology list, retaining all edge semantics without ambiguous crossings.
    function* fallbackCards() {
      for (const n of rows.flat()) {
        const incoming = edges
          .filter((e) => e.target === n.id)
          .map(
            (e) =>
              `${byId.get(e.source).title} → ${n.title}${e.label ? ` (${e.label})` : ''}`,
          );
        yield card(
          { ...n, align: 'start' },
          w,
          ctx,
          incoming.length
            ? [
                tb(incoming.join('\n'), w - cardInset, ctx, {
                  size: 12,
                  color: ctx.c.muted,
                }),
              ]
            : [],
        );
      }
    }
    result = stack(fallbackCards(), 10, ctx.nodeId);
  } else {
    const geom = new Map(),
      rowEnds = new Map();
    let svg = '',
      h = 0;
    const gap = horizontal ? 42 : 12;
    if (horizontal) {
      const cw = (w - (rows.length - 1) * gap) / rows.length;
      const blocks = rows.map((r) =>
        r.map((n) => card({ ...n, align: 'center' }, cw, ctx)),
      );
      h = Math.max(
        ...blocks.map(
          (r) => r.reduce((a, b) => a + b.height, 0) + (r.length - 1) * 12,
        ),
      );
      rows.forEach((r, i) => {
        const hs =
          blocks[i].reduce((a, b) => a + b.height, 0) + (r.length - 1) * 12;
        let y = (h - hs) / 2;
        r.forEach((n, j) => {
          const b = blocks[i][j],
            x = i * (cw + gap);
          geom.set(n.id, { x, y, w: cw, h: b.height });
          svg += g(x, y, b.svg);
          y += b.height + 12;
        });
      });
    } else {
      let y = 0;
      rows.forEach((r, rank) => {
        const cw = Math.min(330, (w - (r.length - 1) * gap) / r.length),
          blocks = r.map((n) => card({ ...n, align: 'center' }, cw, ctx));
        const mh = Math.max(...blocks.map((b) => b.height)),
          total = r.length * cw + (r.length - 1) * gap;
        r.forEach((n, i) => {
          const x = (w - total) / 2 + i * (cw + gap);
          const b = blocks[i];
          geom.set(n.id, { x, y, w: cw, h: b.height });
          svg += g(x, y, b.svg);
        });
        rowEnds.set(rank, y + mh);
        y += mh + 42;
      });
      h = y - 42;
    }
    let connections = '';
    for (const e of edges) {
      const a = geom.get(e.source),
        b = geom.get(e.target);
      if (horizontal) {
        const x1 = a.x + a.w,
          y1 = a.y + a.h / 2,
          x2 = b.x,
          y2 = b.y + b.h / 2,
          mid = (x1 + x2) / 2;
        connections +=
          path(
            `M${num(x1)} ${num(y1)}H${num(mid)}V${num(y2)}H${num(x2 - 3)}`,
            ctx.c.muted,
          ) + arrowHead(x2 - 3, y2, 'right', ctx.c.muted);
      } else {
        const x1 = a.x + a.w / 2,
          y1 = a.y + a.h,
          x2 = b.x + b.w / 2,
          y2 = b.y,
          mid = (rowEnds.get(ranks.get(e.source)) + y2) / 2;
        connections +=
          path(
            `M${num(x1)} ${num(y1)}V${num(mid)}H${num(x2)}V${num(y2 - 3)}`,
            ctx.c.muted,
          ) + arrowHead(x2, y2 - 3, 'down', ctx.c.muted);
      }
    }
    result = { height: h, svg: connections + svg };
  }
  return stack(
    [p.title ? tb(p.title, w, ctx, { size: 20, weight: 600 }) : null, result],
    12,
    ctx.nodeId,
  );
}
function timeline(p, w, ctx) {
  let y = 0,
    svg = '',
    points = [];
  for (const item of p.items) {
    const body = stack(
      [
        item.time
          ? tb(item.time, w - 30, ctx, { size: 12, color: ctx.c.muted })
          : null,
        tb(item.title, w - 30, ctx, { size: 15, weight: 600 }),
        item.description
          ? tb(item.description, w - 30, ctx, { size: 13, color: ctx.c.muted })
          : null,
      ],
      4,
      ctx.nodeId,
    );
    const end = y + body.height;
    assertLayoutHeight(end, ctx.nodeId);
    points.push({ y: y + 8, color: tone(ctx, item.tone) });
    svg += g(30, y, body.svg);
    y = end + 16;
  }
  return {
    height: y - 16,
    svg:
      line(8, points[0].y, 8, points.at(-1).y, ctx.c.border, 2) +
      points.map((p) => circle(8, p.y, 4, p.color)).join('') +
      svg,
  };
}
function tree(p, w, ctx) {
  const children = new Map();
  for (const n of p.items) {
    if (!children.has(n.parent)) children.set(n.parent, []);
    children.get(n.parent).push(n);
  }
  let y = 0,
    svg = '';
  function walk(n, depth) {
    const x = Math.min(depth * 20, Math.max(0, w - 110));
    const label = tb(n.label, w - x - 28, ctx, { size: 13, mono: true });
    const end = y + label.height;
    assertLayoutHeight(end, ctx.nodeId);
    svg +=
      icon(
        n.icon || ((children.get(n.id) || []).length ? 'folder' : 'file'),
        x,
        y + 1,
        16,
        ctx.c.muted,
      ) + g(x + 25, y, label.svg);
    y = end + 7;
    for (const c of children.get(n.id) || []) walk(c, depth + 1);
  }
  for (const n of children.get(null) || []) walk(n, 0);
  return { height: y - 7, svg };
}
function* markdownBlocks(text, w, ctx) {
  for (const source of text.split(/\r?\n/)) {
    if (!source.trim()) continue;
    const heading = source.match(/^#{1,6}\s+(.*)$/);
    const bullet = source.match(/^[-*]\s+(.*)$/);
    if (heading) yield tb(heading[1], w, ctx, { size: 18, weight: 600 });
    else if (bullet) yield list({ items: [bullet[1]], ordered: false }, w, ctx);
    else yield tb(source, w, ctx);
  }
}
export const renderers = Object.freeze({
  stack: (p, w, c, children, render) =>
    stack(childBlocks(children, w, c, render), space(p.gap), c.nodeId),
  row: (p, w, c, children, render) =>
    nodeColumns(
      children,
      w,
      Math.min(4, children.length),
      space(p.gap),
      c,
      render,
      p.align,
    ),
  grid: (p, w, c, children, render) =>
    nodeColumns(children, w, p.columns, space(p.gap), c, render),
  section: (p, w, c, children, render) =>
    stack(sectionBlocks(p, w, c, children, render), space(p.gap), c.nodeId),
  card: (p, w, c, children, render) =>
    card(p, w, c, childBlocks(children, w - cardInset, c, render)),
  text: (p, w, c) =>
    tb(p.text, w, c, {
      size: {
        body: T.body,
        heading: T.section,
        caption: T.caption,
        title: T.title,
      }[p.variant],
      weight: ['title', 'heading'].includes(p.variant) ? 600 : 400,
      color:
        p.variant === 'caption' && p.tone === 'neutral'
          ? c.c.muted
          : tone(c, p.tone),
      align: p.align,
    }),
  icon: (p, w, c) => {
    const size = { sm: 16, md: 20, lg: 24, xl: 32 }[p.size];
    return { height: size, svg: icon(p.name, 0, 0, size, tone(c, p.tone)) };
  },
  badge: (p, w, c) => {
    const b = tb(p.label, Math.min(w - 16, textWidth(p.label, 12) + 5), c, {
      size: 12,
      weight: 600,
      color: tone(c, p.tone),
    });
    return {
      height: b.height + 10,
      svg:
        rect(
          0,
          0,
          Math.min(w, Math.max(40, textWidth(p.label, 12) + 21)),
          b.height + 10,
          c.c.surface,
          p.tone === 'neutral' ? c.c.border : tone(c, p.tone),
          8,
        ) + g(8, 5, b.svg),
    };
  },
  divider: (p, w, c) => ({ height: 1, svg: line(0, 0.5, w, 0.5, c.c.border) }),
  arrow: (p, w, c) => ({
    height: 22,
    svg: icon(`arrow-${p.direction}`, (w - 22) / 2, 0, 22, c.c.muted),
  }),
  metric: (p, w, c) =>
    panel(
      w,
      c,
      stack(
        [
          tb(p.label, w - cardInset, c, { size: 13, color: c.c.muted }),
          tb(String(p.value), w - cardInset, c, { size: 32, weight: 600 }),
          p.change
            ? tb(p.change, w - cardInset, c, {
                size: 13,
                color: tone(c, p.tone),
              })
            : null,
        ],
        4,
        c.nodeId,
      ),
    ),
  progress: (p, w, c) => {
    const label = tb(`${p.label} · ${p.value}%`, w, c, {
      size: 13,
      weight: 600,
    });
    return {
      height: label.height + 18,
      svg:
        label.svg +
        rect(0, label.height + 7, w, 8, c.c.surface, c.c.border, 4) +
        rect(
          0,
          label.height + 7,
          (w * p.value) / 100,
          8,
          tone(c, p.tone),
          'none',
          4,
        ),
    };
  },
  table,
  chart,
  flow,
  timeline,
  tree,
  callout: (p, w, c) =>
    panel(
      w,
      c,
      stack(
        [
          p.title
            ? tb(p.title, w - cardInset, c, {
                weight: 600,
                color: tone(c, p.tone),
              })
            : null,
          tb(p.text, w - cardInset, c),
        ],
        5,
        c.nodeId,
      ),
      {
        border: p.tone === 'neutral' ? c.c.border : tone(c, p.tone),
        fill: c.c.surface,
      },
    ),
  list,
  markdown: (p, w, c) => stack(markdownBlocks(p.text, w, c), 8, c.nodeId),
  code: (p, w, c) =>
    panel(
      w,
      c,
      stack(
        [
          tb(p.language, w - cardInset, c, { size: 12, color: c.c.muted }),
          tb(p.code, w - cardInset, c, { size: 12, mono: true }),
        ],
        8,
        c.nodeId,
      ),
      { fill: c.c.surface },
    ),
  hero: (p, w, c) => {
    const parts = [];
    if (p.icon)
      parts.push({
        height: 32,
        svg: icon(
          p.icon,
          p.align === 'center' ? (w - 32) / 2 : p.align === 'end' ? w - 32 : 0,
          0,
          32,
          c.c.muted,
        ),
      });
    if (p.eyebrow)
      parts.push(
        tb(p.eyebrow, w, c, {
          size: 12,
          weight: 600,
          color: c.c.muted,
          align: p.align,
        }),
      );
    parts.push(tb(p.title, w, c, { size: 32, weight: 600, align: p.align }));
    if (p.description)
      parts.push(
        tb(p.description, w, c, { size: 16, color: c.c.muted, align: p.align }),
      );
    return stack(parts, 10, c.nodeId);
  },
  comparison: (p, w, c) =>
    columns(
      p.items,
      w,
      p.items.length,
      12,
      (item, cw) =>
        card(
          { ...item, align: 'start' },
          cw,
          c,
          item.points.length
            ? [list({ items: item.points, ordered: false }, cw - cardInset, c)]
            : [],
        ),
      { path: c.nodeId },
    ),
  connector: (p, w, c) => {
    if (w < p.branches * 220 + (p.branches - 1) * 12)
      return {
        height: 22,
        svg: icon('arrow-down', (w - 22) / 2, 0, 22, c.c.muted),
      };
    const cw = (w - (p.branches - 1) * 12) / p.branches;
    let svg = '';
    for (let i = 0; i < p.branches; i++) {
      const x = cw / 2 + i * (cw + 12);
      svg +=
        path(`M${num(w / 2)} 0V15H${num(x)}V30`, c.c.muted) +
        arrowHead(x, 30, 'down', c.c.muted);
    }
    return { height: 34, svg };
  },
});
