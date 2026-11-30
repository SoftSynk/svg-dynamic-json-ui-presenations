import { tokens } from './contract.generated.mjs';
import { assertLayoutHeight, circle, g, icon, line, rect, stack, textBlock, textWidth, tone } from './primitives.mjs';

const T = tokens.type;

export const cardInset = tokens.space.card * 2;

export function panel(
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

function* cardBlocks(p, w, ctx, children) {
  if (p.icon) {
    const x =
      p.align === 'center' ? (w - 24) / 2 : p.align === 'end' ? w - 24 : 0;
    yield { height: 24, svg: icon(p.icon, x, 0, 24, tone(ctx, p.tone)) };
  }
  yield textBlock(p.title, w, ctx, { weight: 600, size: T.card, align: p.align });
  if (p.description)
    yield textBlock(p.description, w, ctx, {
      size: T.caption,
      color: ctx.c.muted,
      align: p.align,
    });
  yield* children;
}
/** @param {Iterable<{height: number, svg: string}>} [children] */
export function card(p, w, ctx, children = []) {
  const body = stack(
    cardBlocks(p, w - cardInset, ctx, children),
    7,
    ctx.nodeId,
  );
  return panel(w, ctx, body, {
    border: p.tone && p.tone !== 'neutral' ? tone(ctx, p.tone) : ctx.c.border,
  });
}
export function list(p, w, ctx) {
  const markerSize = 14;
  const markerWidth = p.ordered
    ? Math.max(23, Math.ceil(textWidth(`${p.items.length}.`, markerSize) + 3))
    : 23;
  const indent = markerWidth + 4;
  function* items() {
    for (const [i, item] of p.items.entries()) {
      const detailed = typeof item === 'object';
      if (detailed && i > 0 && typeof p.items[i - 1] === 'object') {
        yield { height: 1, svg: line(0, 0.5, w, 0.5, ctx.c.border) };
      }
      const offset = detailed && !p.ordered ? tokens.space.card : indent;
      const width = w - offset;
      const body = detailed
        ? stack([
            textBlock(item.title, width, ctx, { size: T.card, weight: 600 }),
            item.description && textBlock(item.description, width, ctx, { size: T.caption, color: ctx.c.muted }),
          ], 4, ctx.nodeId)
        : textBlock(item, width, ctx);
      const mark = p.ordered ? `${i + 1}.` : '•';
      const color = detailed && item.tone && item.tone !== 'neutral' ? tone(ctx, item.tone) : ctx.c.muted;
      const marker = detailed && !p.ordered
        ? circle(4, 9, 4, color)
        : g(0, 0, textBlock(mark, markerWidth, ctx, { color, size: markerSize }).svg);
      yield {
        height: body.height,
        svg: marker + g(offset, 0, body.svg),
      };
    }
  }
  return stack(items(), 8, ctx.nodeId);
}
