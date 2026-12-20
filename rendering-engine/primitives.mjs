import { tokens } from './contract.generated.mjs';
import { glyphs } from './icons.mjs';
import { contrast, InputError, limits } from './validate.mjs';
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
export function assertLayoutHeight(height, path = '$slide') {
  if (!Number.isFinite(height) || height < 0 || height > limits.maxHeight)
    throw new InputError(path, 'layout height exceeds limit');
}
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
// Use hundredths of an em so layout can sum widths without floating-point drift.
const gapAdvance = 35;
const graphemes = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : undefined;

function glyphAdvance(character, mono, conservativeWidth) {
  const codePoint = character.codePointAt(0);
  if (codePoint > 127 && /[\p{Mark}\u200d]/u.test(character)) return 0;
  // Tight UI labels need room for wide ligatures and scripts in fallback fonts.
  if (conservativeWidth) {
    if (codePoint > 127) return 140;
    if (!mono && (character === 'm' || character === 'w')) return 96;
  }
  if (codePoint > 0x2e80) return mono ? 134 : 115;
  if (mono) return 67;
  if (/[ilI.,:;'!|` ]/.test(character)) return gapAdvance;
  if (/[MW@%#&]/.test(character)) return 96;
  return /[A-Z]/.test(character) ? 76 : 62;
}

function textAdvance(text, mono, conservativeWidth) {
  let advance = 0;
  for (const character of text) advance += glyphAdvance(character, mono, conservativeWidth);
  return advance;
}

export function textWidth(str, size, mono = false, conservativeWidth = false) {
  return (textAdvance(str, mono, conservativeWidth) * size) / 100;
}

function* wrapUnits(text) {
  if (!graphemes || /^[\x00-\x7f]*$/.test(text)) {
    yield* text;
  } else {
    for (const { segment } of graphemes.segment(text)) yield segment;
  }
}

export function wrapText(str, width, size, mono = false, conservativeWidth = false) {
  const maxAdvance = (Math.max(1, width - 3) * 100) / size;
  const rows = [];
  const splitLongWord = (text) => {
    let advance = 0;
    let start = 0;
    let position = 0;
    for (const unit of wrapUnits(text)) {
      const nextAdvance = textAdvance(unit, mono, conservativeWidth);
      if (position > start && advance + nextAdvance > maxAdvance) {
        rows.push(text.slice(start, position));
        start = position;
        advance = 0;
      }
      position += unit.length;
      advance += nextAdvance;
    }
    return { tail: text.slice(start), advance };
  };
  for (const raw of String(str ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')) {
    if (mono) {
      rows.push(splitLongWord(raw.replaceAll('\t', '    ')).tail);
      continue;
    }
    const words = raw.trim().split(/\s+/);
    let row = '';
    let advance = 0;
    for (const word of words) {
      if (!word) continue;
      const wordAdvance = textAdvance(word, mono, conservativeWidth);
      if (row && advance + gapAdvance + wordAdvance > maxAdvance) {
        rows.push(row);
        row = '';
        advance = 0;
      }
      if (wordAdvance > maxAdvance) {
        const result = splitLongWord(word);
        row = result.tail;
        advance = result.advance;
      } else {
        advance += wordAdvance + (row ? gapAdvance : 0);
        row += (row ? ' ' : '') + word;
      }
    }
    rows.push(row);
  }
  return rows.length ? rows : [''];
}
export function textBlock(str, w, ctx, opt = {}) {
  const {
    size = tokens.type.body,
    weight = 400,
    color = ctx.c.text,
    align = 'start',
    mono = false,
    conservativeWidth = false,
    lh = tokens.type.lineHeight,
  } = opt;
  const lines = wrapText(str, w, size, mono, conservativeWidth);
  const height = Math.ceil(lines.length * size * lh);
  assertLayoutHeight(height, ctx.nodeId);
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
export function stack(blocks, gap = tokens.space.normal, path = '$slide') {
  let y = 0,
    svg = '';
  for (const b of blocks) {
    if (!b || !b.height) continue;
    if (y) y += gap;
    const end = y + b.height;
    assertLayoutHeight(end, path);
    svg += g(0, y, b.svg);
    y = end;
  }
  return { height: y, svg };
}
export function columns(
  items,
  width,
  desired,
  gap,
  make,
  {
    align = 'start',
    minWidth = tokens.breakpoints.minColumn,
    path = '$slide',
  } = {},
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
    if (!h) continue;
    if (y) y += gap;
    const end = y + h;
    assertLayoutHeight(end, path);
    row.forEach((b, j) => {
      const oy =
        align === 'center'
          ? (h - b.height) / 2
          : align === 'end'
            ? h - b.height
            : 0;
      svg += g(j * (cw + gap), y + oy, b.svg);
    });
    y = end;
  }
  return { height: y, svg };
}
// Mix the validated palette colors before serialization so raster export, SVG
// viewers and browser playback use the same paint.
export function mixColor(base, accent, amount) {
  const start = Number.parseInt(base.slice(1), 16);
  const end = Number.parseInt(accent.slice(1), 16);
  const channel = (shift) => {
    const from = (start >> shift) & 255;
    const to = (end >> shift) & 255;
    return Math.round(from + (to - from) * amount).toString(16).padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}
// Theme overrides can be close to the contrast floor on the base canvas.
export function readableTint(canvas, accent, amount, ...inks) {
  for (const strength of [amount, amount / 2, amount / 4]) {
    const fill = mixColor(canvas, accent, strength);
    if (inks.every(ink => contrast(ink, fill) >= 4.5)) return fill;
  }
  return canvas;
}
export const tone = (ctx, name) =>
  name && name !== 'neutral' ? ctx.c[name] : ctx.c.text;
export const space = (name) => tokens.space[name] || tokens.space.normal;
export function arrowHead(x, y, dir, color) {
  const d =
    dir === 'down'
      ? `M${x - 5} ${y - 6}L${x} ${y}L${x + 5} ${y - 6}`
      : `M${x - 6} ${y - 5}L${x} ${y}L${x - 6} ${y + 5}`;
  return path(d, color, 1.5);
}
