import { tokens } from './contract.generated.mjs';
import { card, cardInset, list, panel } from './blocks.mjs';
import { chart, table } from './data-views.mjs';
import { renderDiagram } from './diagram.mjs';
import { flow, flowMinimumWidth, timeline, tree } from './relationships.mjs';
import {
  num,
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
const componentMinWidths = Object.freeze({ chart: 200, flow: flowMinimumWidth, diagram: 1 });

export const minimumComponentWidth = (type) => componentMinWidths[type] ?? 96;

function minimumLayoutWidth(node) {
  const inset = node.type === 'card' ? cardInset : 0;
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
  yield tb(p.title, w, ctx, { size: T.section, weight: 600 });
  if (p.description)
    yield tb(p.description, w, ctx, { size: T.caption, color: ctx.c.muted });
  yield* childBlocks(children, w, ctx, render);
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
  diagram: renderDiagram,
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
    const labelWidth = textWidth(p.label, T.small);
    const b = tb(p.label, Math.min(w - 16, labelWidth + 5), c, {
      size: T.small,
      weight: 600,
      color: tone(c, p.tone),
    });
    return {
      height: b.height + 10,
      svg:
        rect(
          0,
          0,
          Math.min(w, Math.max(40, labelWidth + 21)),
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
    const gap = tokens.space.normal;
    const gapsWidth = (p.branches - 1) * gap;
    if (w < p.branches * tokens.breakpoints.minColumn + gapsWidth)
      return {
        height: 22,
        svg: icon('arrow-down', (w - 22) / 2, 0, 22, c.c.muted),
      };
    const cw = (w - gapsWidth) / p.branches;
    let svg = '';
    for (let i = 0; i < p.branches; i++) {
      const x = cw / 2 + i * (cw + gap);
      svg +=
        path(`M${num(w / 2)} 0V15H${num(x)}V30`, c.c.muted) +
        arrowHead(x, 30, 'down', c.c.muted);
    }
    return { height: 34, svg };
  },
});
