import { tokens } from './contract.generated.mjs';
import { glyphs } from './icons.mjs';
export const esc = (x) =>
  String(x ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
export const num = (n) => {
  if (!Number.isFinite(n)) throw new Error('non-finite geometry');
  return String(Math.round(n * 100) / 100);
};
export const g = (x, y, body, attrs = '') =>
  `<g transform="translate(${num(x)} ${num(y)})"${attrs}>${body}</g>`;
export const rect = (x, y, w, h, fill, stroke = 'none', r = 0, sw = 1) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(Math.max(0, w))}" height="${num(Math.max(0, h))}" rx="${num(r)}" fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${num(sw)}"/>`;
export const line = (x1, y1, x2, y2, color, sw = 1) =>
  `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}" stroke="${esc(color)}" stroke-width="${num(sw)}" stroke-linecap="round"/>`;
export const path = (d, color, sw = 1.5, fill = 'none') =>
  `<path d="${esc(d)}" fill="${esc(fill)}" stroke="${esc(color)}" stroke-width="${num(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
export const circle = (x, y, r, fill, stroke = 'none') =>
  `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}" fill="${esc(fill)}" stroke="${esc(stroke)}"/>`;
export const icon = (name, x, y, size, color) =>
  g(
    x,
    y,
    `<g transform="scale(${num(size / 24)})">${path(glyphs[name] || glyphs.circle, color, tokens.iconStroke)}</g>`,
    ' aria-hidden="true"',
  );
// Conservative deterministic width estimation; no DOM/font metrics needed. Character wrap fallback for long tokens.
export function textWidth(str, size, mono = false) {
  let total = 0;
  for (const c of str) {
    const cp = c.codePointAt(0);
    total += mono
      ? 0.67
      : /[\p{Mark}\u200d\ufe0f]/u.test(c)
        ? 0
        : /[ilI.,:;'!|` ]/.test(c)
          ? 0.35
          : /[MW@%#&]/.test(c)
            ? 0.96
            : cp > 0x2e80
              ? 1.15
              : /[A-Z]/.test(c)
                ? 0.76
                : 0.62;
  }
  return total * size;
}
export function wrapText(str, width, size, mono = false) {
  const max = Math.max(1, width - 3);
  const rows = [];
  const push = (segment) => {
    let row = '';
    for (const ch of segment) {
      if (row && textWidth(row + ch, size, mono) > max) {
        rows.push(row);
        row = '';
      }
      row += ch;
    }
    return row;
  };
  for (const raw of String(str ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')) {
    if (mono) {
      rows.push(push(raw.replaceAll('\t', '    ')));
      continue;
    }
    const words = raw.trim().split(/\s+/);
    let row = '';
    for (const word of words) {
      if (!word) continue;
      if (row && textWidth(row + ' ' + word, size) > max) {
        rows.push(row);
        row = '';
      }
      if (textWidth(word, size) > max) {
        row = push(word);
      } else row += (row ? ' ' : '') + word;
    }
    rows.push(row);
  }
  return rows.length ? rows : [''];
}
export function textBlock(str, w, ctx, opt = {}) {
  const {
    size = 15,
    weight = 400,
    color = ctx.c.text,
    align = 'start',
    mono = false,
    lh = tokens.type.lineHeight,
  } = opt;
  const lines = wrapText(str, w, size, mono);
  const height = Math.ceil(lines.length * size * lh);
  const x = align === 'center' ? w / 2 : align === 'end' ? w : 0;
  const anchor =
    align === 'center' ? 'middle' : align === 'end' ? 'end' : 'start';
  return {
    height,
    svg: lines
      .map(
        (s, i) =>
          `<text x="${num(x)}" y="${num(size + i * size * lh)}" text-anchor="${anchor}" fill="${esc(color)}" font-size="${num(size)}" font-weight="${weight}"${mono ? ' font-family="monospace"' : ''} xml:space="preserve">${esc(s)}</text>`,
      )
      .join(''),
  };
}
export const empty = () => ({ height: 0, svg: '' });
export function stack(blocks, gap = 12) {
  let y = 0,
    svg = '';
  for (const b of blocks) {
    if (!b || !b.height) continue;
    if (y) y += gap;
    svg += g(0, y, b.svg);
    y += b.height;
  }
  return { height: y, svg };
}
export function columns(
  items,
  width,
  desired,
  gap,
  make,
  align = 'start',
  minWidth = tokens.breakpoints.minColumn,
) {
  if (!items.length) return empty();
  const cols = Math.max(
    1,
    Math.min(
      desired,
      items.length,
      Math.floor((width + gap) / (minWidth + gap)),
    ),
  );
  const cw = (width - gap * (cols - 1)) / cols;
  let y = 0,
    svg = '';
  for (let i = 0; i < items.length; i += cols) {
    const row = items.slice(i, i + cols).map((a) => make(a, cw));
    const h = Math.max(...row.map((b) => b.height));
    row.forEach((b, j) => {
      const oy =
        align === 'center'
          ? (h - b.height) / 2
          : align === 'end'
            ? h - b.height
            : 0;
      svg += g(j * (cw + gap), y + oy, b.svg);
    });
    y += h + (i + cols < items.length ? gap : 0);
  }
  return { height: y, svg };
}
export const tone = (ctx, name) =>
  name && name !== 'neutral' ? ctx.c[name] : ctx.c.text;
export const space = (name) => tokens.space[name] || 12;
export function arrowHead(x, y, dir, color) {
  const d =
    dir === 'down'
      ? `M${x - 5} ${y - 6}L${x} ${y}L${x + 5} ${y - 6}`
      : `M${x - 6} ${y - 5}L${x} ${y}L${x - 6} ${y + 5}`;
  return path(d, color, 1.5);
}
