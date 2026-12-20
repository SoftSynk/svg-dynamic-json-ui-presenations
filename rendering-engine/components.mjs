import { tokens } from './contract.generated.mjs';
import { card, cardInset, list, panel } from './blocks.mjs';
import { chart, table } from './data-views.mjs';
import { renderDiagram } from './diagram.mjs';
import { flow, flowMinimumWidth, timeline, tree } from './relationships.mjs';
import { appScreen, recordList, screenInset } from './screens.mjs';
import {
  num,
  mixColor,
  readableTint,
  g,
  rect,
  line,
  path,
  icon,
  textBlock,
  stack,
  columns,
  tone,
  space,
  arrowHead,
  textWidth,
} from './primitives.mjs';
const tb = textBlock;
const T = tokens.type;
const componentMinWidths = Object.freeze({
  chart: 200, flow: flowMinimumWidth, diagram: 1, 'app-screen': 160, 'record-list': 140,
});

export const minimumComponentWidth = (type) => componentMinWidths[type] ?? 96;

function minimumLayoutWidth(node) {
  const inset = node.type === 'card' ? cardInset : node.type === 'app-screen' ? screenInset : 0;
  let minimum = minimumComponentWidth(node.type);
  for (const child of node.children ?? []) {
    minimum = Math.max(minimum, minimumLayoutWidth(child) + inset);
  }
  return minimum;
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
  let minimum = tokens.breakpoints.minColumn;
  for (const child of children) {
    minimum = Math.max(minimum, minimumLayoutWidth(child));
  }
  return columns(
    children,
    width,
    count,
    gap,
    (node, w) => render(node, w, ctx),
    { align, minWidth: minimum, path: ctx.nodeId },
  );
}

function* childBlocks(children, width, ctx, render) {
  for (const child of children) yield render(child, width, ctx);
}
function* sectionBlocks(p, w, ctx, children, render) {
  yield stack([
    tb(p.title, w, ctx, { size: T.section, weight: 700 }),
    p.description && tb(p.description, w, ctx, { size: T.caption, color: ctx.c.muted }),
  ], 4, ctx.nodeId);
  yield* childBlocks(children, w, ctx, render);
}
function* markdownBlocks(text, w, ctx) {
  for (const source of text.split(/\r?\n/)) {
    if (!source.trim()) continue;
    const heading = source.match(/^#{1,6}\s+(.*)$/);
    const bullet = source.match(/^[-*]\s+(.*)$/);
    if (heading) yield tb(heading[1], w, ctx, { size: 18, weight: 700 });
    else if (bullet) yield list({ items: [bullet[1]], ordered: false }, w, ctx);
    else yield tb(source, w, ctx);
  }
}
export const renderers = Object.freeze({
  diagram: renderDiagram,
  'app-screen': (p, w, ctx, children, render) =>
    appScreen(p, w, ctx, children, render, Math.max(0, ...children.map(minimumLayoutWidth))),
  'record-list': recordList,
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
      weight: ['title', 'heading'].includes(p.variant) ? 700 : 400,
      color:
        p.variant === 'caption' && p.tone === 'neutral'
          ? c.c.muted
          : tone(c, p.tone),
      align: p.align,
    }),
  icon: (p, w, c) => {
    const size = { sm: 16, md: 20, lg: 24, xl: 32 }[p.size];
    const pad = 4;
    const extent = size + pad * 2;
    const ink = tone(c, p.tone);
    return {
      height: extent,
      svg: rect(0, 0, extent, extent, mixColor(c.c.canvas, ink, 0.08), 'none', 8) +
        icon(p.name, pad, pad, size, ink),
    };
  },
  badge: (p, w, c) => {
    const ink = tone(c, p.tone);
    const badgeWidth = Math.min(w, Math.ceil(textWidth(p.label, T.small, false, true) + 24));
    const b = tb(p.label, badgeWidth - 20, c, {
      size: T.small, weight: 700, color: ink, align: 'center', conservativeWidth: true,
    });
    const height = b.height + 8;
    return {
      height,
      svg: rect(0, 0, badgeWidth, height, readableTint(c.c.canvas, ink, 0.1, ink), 'none', height / 2) +
        g(10, 4, b.svg),
    };
  },
  divider: (p, w, c) => ({ height: 1, svg: line(0, 0.5, w, 0.5, mixColor(c.c.canvas, c.c.border, 0.82)) }),
  arrow: (p, w, c) => ({
    height: 28,
    svg: icon(`arrow-${p.direction}`, (w - 24) / 2, 2, 24, c.c.muted),
  }),
  metric: (p, w, c) =>
    panel(
      w,
      c,
      stack(
        [
          tb(p.label, w - cardInset, c, { size: 13, color: c.c.muted }),
          tb(String(p.value), w - cardInset, c, { size: T.metric, weight: 700, lh: 1.3 }),
          p.change
            ? tb(p.change, w - cardInset, c, {
                size: T.caption,
                weight: 600,
                color: p.tone === 'neutral' ? c.c.muted : tone(c, p.tone),
              })
            : null,
        ],
        4,
        c.nodeId,
      ),
    ),
  progress: (p, w, c) => {
    const percentage = `${p.value}%`;
    const valueWidth = Math.ceil(textWidth(percentage, T.caption, false, true) + 4);
    const labelWidth = w - valueWidth - 12;
    const sideBySide = labelWidth >= 64;
    const label = tb(p.label, sideBySide ? labelWidth : w, c, { size: T.caption, weight: 600 });
    const value = tb(percentage, sideBySide ? valueWidth : w, c, {
      size: T.caption, weight: 700, color: tone(c, p.tone), align: sideBySide ? 'end' : 'start',
    });
    const heading = sideBySide
      ? { height: Math.max(label.height, value.height), svg: label.svg + g(w - valueWidth, 0, value.svg) }
      : stack([label, value], 3, c.nodeId);
    const y = heading.height + 6;
    const fill = (w * p.value) / 100;
    return {
      height: y + 7,
      svg: heading.svg +
        rect(0, y, w, 7, mixColor(c.c.canvas, c.c.text, 0.12), 'none', 3.5) +
        (fill ? rect(0, y, fill, 7, tone(c, p.tone), 'none', Math.min(3.5, fill / 2)) : ''),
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
        border: mixColor(c.c.border, tone(c, p.tone), 0.18),
        fill: readableTint(c.c.canvas, tone(c, p.tone), 0.065, c.c.text, tone(c, p.tone)),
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
          tb(p.language, w - cardInset, c, { size: T.small, weight: 700, color: c.c.muted }),
          { height: 1, svg: line(0, 0.5, w - cardInset, 0.5, c.c.border) },
          tb(p.code, w - cardInset, c, { size: 12, mono: true, lh: 1.55 }),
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
        height: 44,
        svg: g(
          p.align === 'center' ? (w - 44) / 2 : p.align === 'end' ? w - 44 : 0, 0,
          rect(0, 0, 44, 44, mixColor(c.c.canvas, c.c.info, 0.09), 'none', 12) +
            icon(p.icon, 10, 10, 24, c.c.info),
        ),
      });
    if (p.eyebrow)
      parts.push(
        tb(p.eyebrow, w, c, {
          size: 12,
          weight: 700,
          color: c.c.info,
          align: p.align,
        }),
      );
    parts.push(tb(p.title, w, c, { size: 34, weight: 700, lh: 1.3, align: p.align }));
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
      16,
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
    const gap = tokens.space.normal;
    const gapsWidth = (p.branches - 1) * gap;
    if (w < p.branches * tokens.breakpoints.minColumn + gapsWidth)
      return {
        height: 28,
        svg: icon('arrow-down', (w - 24) / 2, 2, 24, c.c.muted),
      };
    const cw = (w - gapsWidth) / p.branches;
    const center = w / 2;
    const first = cw / 2;
    const last = w - first;
    const ink = c.c.muted;
    let svg = path(`M${num(center)} 2V15M${num(first)} 19Q${num(first)} 15 ${num(first + 4)} 15H${num(last - 4)}Q${num(last)} 15 ${num(last)} 19`, ink);
    for (let i = 0; i < p.branches; i++) {
      const x = first + i * (cw + gap);
      svg += path(`M${num(x)} ${i === 0 || i === p.branches - 1 ? 19 : 15}V31`, ink) +
        arrowHead(x, 31, 'down', ink);
    }
    return { height: 35, svg };
  },
});
