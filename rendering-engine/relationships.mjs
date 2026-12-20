import { assertLayoutHeight, arrowHead, circle, g, icon, line, mixColor, num, path, rect, stack, textBlock, tone } from './primitives.mjs';
import { card, cardInset } from './blocks.mjs';
import { rankRelationships, relationshipLabel } from './graph.mjs';
import { InputError } from './validate.mjs';

export const flowMinimumWidth = 160;

export function flow(p, w, ctx) {
  const { nodes, edges } = p;
  const { ranks, error } = rankRelationships(nodes.map(node => node.id), edges);
  if (error) throw new InputError(ctx.nodeId, error);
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
  let result;
  if (
    !simple ||
    (!horizontal && w < max * flowMinimumWidth + (max - 1) * 12) ||
    edges.some((e) => e.label) ||
    rows.some((r, i) => i > 0 && r.length > 1 && rows[i - 1].length > 1)
  ) {
    // Dense/labelled graphs use readable topology list, retaining all edge semantics without ambiguous crossings.
    const byId = new Map(nodes.map(node => [node.id, node.title]));
    const incomingById = new Map();
    for (const { source, target, label } of edges) {
      if (!incomingById.has(target)) incomingById.set(target, []);
      incomingById.get(target).push(relationshipLabel(byId.get(source), byId.get(target), label));
    }
    function* fallbackCards() {
      for (const n of rows.flat()) {
        const incoming = incomingById.get(n.id);
        yield card(
          { ...n, align: 'start' },
          w,
          ctx,
          incoming
            ? [
                textBlock(incoming.join('\n'), w - cardInset, ctx, {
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
    [p.title ? textBlock(p.title, w, ctx, { size: 20, weight: 700 }) : null, result],
    12,
    ctx.nodeId,
  );
}
export function timeline(p, w, ctx) {
  let y = 0,
    svg = '',
    points = [];
  for (const item of p.items) {
    const body = stack(
      [
        item.time
          ? textBlock(item.time, w - 30, ctx, { size: 12, color: ctx.c.muted, weight: 600 })
          : null,
        textBlock(item.title, w - 30, ctx, { size: 15, weight: 700 }),
        item.description
          ? textBlock(item.description, w - 30, ctx, { size: 13, color: ctx.c.muted })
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
      line(8, points[0].y, 8, points.at(-1).y, ctx.c.border, 1.5) +
      points.map((p) => circle(8, p.y, 7, mixColor(ctx.c.canvas, p.color, 0.12)) +
        circle(8, p.y, 3.25, p.color)).join('') +
      svg,
  };
}
export function tree(p, w, ctx) {
  const children = new Map();
  for (const n of p.items) {
    if (!children.has(n.parent)) children.set(n.parent, []);
    children.get(n.parent).push(n);
  }
  let y = 0,
    svg = '';
  function walk(n, depth) {
    const x = Math.min(depth * 20, Math.max(0, w - 110));
    const branch = children.has(n.id);
    const label = textBlock(n.label, w - x - 29, ctx, { size: 13, weight: branch ? 700 : 400 });
    const lineHeight = Math.max(22, label.height);
    const end = y + lineHeight;
    assertLayoutHeight(end, ctx.nodeId);
    svg +=
      (branch ? rect(x, y, 22, 22, mixColor(ctx.c.canvas, ctx.c.info, 0.09), 'none', 6) : '') +
      icon(n.icon || (branch ? 'folder' : 'file'), x + 3, y + 3, 16, branch ? ctx.c.info : ctx.c.muted) +
      g(x + 29, y + (lineHeight - label.height) / 2, label.svg);
    y = end + 7;
    for (const c of children.get(n.id) || []) walk(c, depth + 1);
  }
  for (const n of children.get(null) || []) walk(n, 0);
  return { height: y - 7, svg };
}
