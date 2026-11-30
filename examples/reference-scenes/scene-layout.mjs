import { glyphs } from './scene-glyphs.mjs';

export const colors = Object.freeze({
  canvas: '#ffffff', ink: '#0d0d0d', muted: '#5e6264', border: '#ececec',
  track: '#f2f3f4', slate: '#64758b', connector: '#94a3b8',
  green: '#17a34a', blue: '#3c82f6', teal: '#0d9488', orange: '#d97708',
});

export const rect = (x, y, width, height, options = {}) => ({ type: 'rect', x, y, width, height, ...options });
export const card = (x, y, width, height, options = {}) =>
  rect(x, y, width, height, { radius: 24, fill: colors.canvas, stroke: colors.border, strokeWidth: 2, ...options });
export const text = (x, y, value, size = 28, options = {}) =>
  ({ type: 'text', x, y, text: String(value), size, fill: colors.ink, font: 'inter', ...options });
export const centered = (x, y, value, size, options = {}) => text(x, y, value, size, { anchor: 'middle', ...options });
export const line = (x1, y1, x2, y2, stroke = colors.border, strokeWidth = 2, options = {}) =>
  ({ type: 'line', x1, y1, x2, y2, stroke, strokeWidth, ...options });
export const circle = (cx, cy, r, options = {}) => ({ type: 'circle', cx, cy, r, ...options });
export const path = (d, stroke = 'none', strokeWidth = 0, fill = 'none') => ({ type: 'path', d, fill, stroke, strokeWidth });

export function scene(id, title, width, height, elements, options = {}) {
  return { id, title, width, height, background: colors.canvas, elements, ...options };
}

export function bar(x, y, width, height, value, max, { fill = colors.green, track = colors.track, end = 'round' } = {}) {
  if (!Number.isFinite(value) || !Number.isFinite(max) || max <= 0 || value < 0 || value > max)
    throw new RangeError('Bar values must be between zero and the positive maximum');
  const radius = height / 2;
  const base = rect(x, y, width, height, { radius, fill: track });
  if (!value) return [base];
  const length = width * value / max;
  if (end === 'round' || value === max) return [base, rect(x, y, length, height, { radius, fill })];
  const arc = Math.min(radius, length);
  const d = `M${x + arc} ${y}H${x + length}V${y + height}H${x + arc}Q${x} ${y + height} ${x} ${y + radius}Q${x} ${y} ${x + arc} ${y}Z`;
  return [base, path(d, 'none', 0, fill)];
}

const commandArity = { A: 7, C: 6, H: 1, L: 2, M: 2, Q: 4, S: 4, T: 2, V: 1, Z: 0 };
const round = value => Math.round(value * 1000) / 1000;

// Lucide's checked-in, local paths use ordinary coordinate arguments and separated arc flags.
function placePath(d, x, y, scale) {
  return [...d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)].map(([, verb, raw], commandIndex) => {
    const command = verb.toUpperCase();
    const arity = commandArity[command];
    const coordinates = (raw.match(/-?(?:[0-9]*\.[0-9]+|[0-9]+)/g) || []).map(Number);
    const placed = coordinates.map((value, index) => {
      const axis = index % arity;
      if (command === 'A' && axis >= 2 && axis <= 4) return value;
      const origin = verb === command || (verb === 'm' && commandIndex === 0 && index < 2);
      const endpoint = command !== 'A' || axis >= 5;
      const vertical = command === 'V' || (command !== 'H' && axis % 2 === 1 && command !== 'A') ||
        (command === 'A' && axis === 6);
      return round(value * scale + (origin && endpoint ? (vertical ? y : x) : 0));
    });
    return verb + (placed.length ? placed.join(' ') : '');
  }).join(' ');
}

const aliases = { filter: 'funnel' };

export function glyph(name, x, y, size, color = colors.ink, units = 2) {
  const outlines = glyphs[aliases[name] ?? name];
  if (!outlines) throw new Error('Unknown scene icon: ' + name);
  const scale = size / 24;
  const strokeWidth = round(scale * units);
  const xx = value => round(x + value * scale);
  const yy = value => round(y + value * scale);
  const dimension = value => round(value * scale);
  const paint = { fill: 'none', stroke: color, strokeWidth };
  return outlines.map(([type, shape]) => {
    switch (type) {
      case 'path': return path(placePath(shape.d, x, y, scale), color, strokeWidth);
      case 'rect': return rect(xx(shape.x), yy(shape.y), dimension(shape.width), dimension(shape.height),
        { radius: dimension(shape.rx ?? 0), ...paint });
      case 'line': return line(xx(shape.x1), yy(shape.y1), xx(shape.x2), yy(shape.y2), color, strokeWidth);
      case 'circle': return circle(xx(shape.cx), yy(shape.cy), dimension(shape.r), paint);
      case 'ellipse': {
        const left = xx(Number(shape.cx) - Number(shape.rx));
        const right = xx(Number(shape.cx) + Number(shape.rx));
        const middle = yy(shape.cy);
        const arc = `A${dimension(shape.rx)} ${dimension(shape.ry)} 0 1 0`;
        return path(`M${left} ${middle} ${arc} ${right} ${middle} ${arc} ${left} ${middle}`, color, strokeWidth);
      }
      case 'polyline':
      case 'polygon': {
        const points = shape.points.trim().split(/[ ,]+/).map(Number);
        const commands = points.flatMap((value, index) => index % 2 ? [yy(value)] : [index ? 'L' : 'M', xx(value)]);
        if (type === 'polygon') commands.push('Z');
        return path(commands.join(' '), color, strokeWidth);
      }
      default: throw new Error('Unknown scene icon primitive: ' + type);
    }
  });
}
