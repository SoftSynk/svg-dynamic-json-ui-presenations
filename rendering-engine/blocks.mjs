import { tokens } from './contract.generated.mjs';
import { assertLayoutHeight, circle, g, icon, line, mixColor, readableTint, rect, stack, textBlock, textWidth, tone } from './primitives.mjs';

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
    radius = tokens.radius.container,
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
    const size = 32;
    const x =
      p.align === 'center' ? (w - size) / 2 : p.align === 'end' ? w - size : 0;
    const color = p.tone === 'neutral' || !p.tone ? ctx.c.muted : tone(ctx, p.tone);
    yield {
      height: size,
      svg: g(x, 0, rect(0, 0, size, size, mixColor(ctx.c.canvas, color, 0.1), 'none', 10) +
        icon(p.icon, 7, 7, 18, color)),
    };
  }
  yield textBlock(p.title, w, ctx, { weight: 700, size: T.card + 1, align: p.align });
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
  const accent = p.tone && p.tone !== 'neutral' ? tone(ctx, p.tone) : null;
  return panel(w, ctx, body, accent ? {
    fill: readableTint(ctx.c.canvas, accent, 0.045, ctx.c.text, ctx.c.muted, accent),
    border: mixColor(ctx.c.border, accent, 0.27),
  } : undefined);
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
      const color = detailed && item.tone && item.tone !== 'neutral' ? tone(ctx, item.tone) : ctx.c.muted;
      const marker = p.ordered
        ? textBlock(`${i + 1}.`, markerWidth, ctx, { color, size: markerSize, weight: 600 }).svg
        : circle(4, 9, detailed ? 3.25 : 2.5, color);
      yield {
        height: body.height,
        svg: marker + g(offset, 0, body.svg),
      };
    }
  }
  return stack(items(), 10, ctx.nodeId);
}
