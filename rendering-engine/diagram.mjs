import { esc, num } from './primitives.mjs';
import { tokens } from './contract.generated.mjs';

/** @typedef {{ id: string, label: string, x: number, y: number, width: number, height: number, checked?: boolean }} DiagramCheck */
/** @typedef {{ when?: {check: string, checked: boolean}, type: string, [property: string]: any }} DiagramElement */
/** @typedef {{ width: number, height: number, elements: DiagramElement[], background?: string, fullBleed?: boolean, checks?: DiagramCheck[], description?: string }} Diagram */
/** @typedef {ReturnType<typeof import('./validate.mjs').resolveTheme>} Palette */

const diagramFamily = 'system-ui, Arial, sans-serif';
export const diagramInterFace = 'Presentation Inter';
const diagramFonts = {
  mono: 'Menlo, Consolas, ui-monospace, monospace',
  inter: `${diagramInterFace}, ${diagramFamily}`,
};
const emptyToggleSet = new Set();
const emptyCheckState = Object.freeze({ checks: Object.freeze([]), state: null });

/** @param {string} svg Serialized output from the renderer. */
export function diagramUsesInter(svg) {
  return svg.includes(` font-family="${diagramInterFace},`);
}

/** @param {import('./validate.mjs').NormalizedNode} node */
export function diagramArtboard(node) {
  return node.type === 'diagram' && node.props.fullBleed
    ? /** @type {Diagram} */ (/** @type {unknown} */ (node.props))
    : null;
}

/**
 * Retain authored hues while moving pale fills into the dark surface range.
 * Light artwork uses the literal source colors.
 * @param {string} color @param {Palette} palette @param {boolean} dark @param {'fill'|'stroke'|'text'} use
 */
export function diagramColor(color, palette, dark, use) {
  if (!dark || color === 'none') return color;
  const rgb = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  const low = Math.min(...rgb), high = Math.max(...rgb);
  const chroma = high - low;
  const hue = rgb.map(channel => (channel - low) / Math.max(1, chroma));
  if (use === 'text') {
    if (low >= 230) return palette.text;
    if (chroma < 25) return high < 55 ? palette.text : palette.muted;
    return toHex(hue.map(channel => 150 + channel * 95));
  }
  if (low >= 190) {
    if (chroma < 9 && low >= 244) return palette.canvas;
    const base = use === 'stroke' ? 69 : 34;
    return toHex(rgb.map(channel => base + (255 - low) * .32 + (channel - low) * .5));
  }
  if (chroma >= 25) return toHex(hue.map(channel => 82 + channel * 114));
  if (high < 50) return use === 'stroke' ? palette.text : '#444444';
  return toHex(rgb.map(channel => Math.min(170, 65 + channel * .4)));
}

/** @param {number[]} rgb */
function toHex(rgb) {
  return '#' + rgb.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
}

/** @param {Diagram} diagram @param {ReadonlySet<string>} toggled */
export function diagramState(diagram, toggled) {
  if (!diagram.checks?.length) return emptyCheckState;
  const checks = diagram.checks.map(check => ({
    ...check,
    checked: (check.checked ?? true) !== toggled.has(check.id),
  }));
  const state = new Map(checks.map(check => [check.id, check.checked]));
  state.set('all', checks.every(check => check.checked));
  return { checks, state };
}

/** @param {Diagram} diagram @param {ReadonlySet<string>} toggled */
export function diagramLabels(diagram, toggled) {
  const { checks, state } = diagramState(diagram, toggled);
  const labels = diagram.elements.filter(element =>
    element.type === 'text' && shown(element, state),
  ).map(element => String(element.text));
  if (!checks.length) return labels;

  const remaining = [...checks];
  const describe = check => `${check.label} (${check.checked ? 'checked' : 'unchecked'})`;
  const lines = labels.map(label => {
    const index = remaining.findIndex(check => check.label === label);
    return index < 0 ? label : describe(remaining.splice(index, 1)[0]);
  });
  return [...lines, ...remaining.map(describe)];
}

/** @param {DiagramElement} element @param {ReadonlyMap<string, boolean>|null} state */
function shown(element, state) {
  return !element.when || state?.get(element.when.check) === element.when.checked;
}

/** @typedef {'fill'|'stroke'|'text'} PaintUse */

/** @param {Palette} palette @param {boolean} dark @returns {(color: string, use: PaintUse) => string} */
function paletteMapper(palette, dark) {
  if (!dark) return color => color;
  const paints = { fill: new Map(), stroke: new Map(), text: new Map() };
  return (color, use) => {
    const cache = paints[use];
    const cached = cache.get(color);
    if (cached !== undefined) return cached;
    const result = diagramColor(color, palette, true, use);
    cache.set(color, result);
    return result;
  };
}

/** @param {DiagramElement} shape @param {Palette} palette @param {boolean} dark @param {ReturnType<typeof paletteMapper>} mapColor */
function paintElement(shape, palette, dark, mapColor) {
  const { x, y, width, height, x1, y1, x2, y2, cx, cy, r } = shape;
  const text = shape.type === 'text';
  const fill = dark && shape.darkFill !== undefined ? shape.darkFill : shape.fill === undefined
    ? (text ? palette.text : 'none')
    : mapColor(shape.fill, text ? 'text' : 'fill');
  if (text) {
    const family = diagramFonts[shape.font] ?? diagramFamily;
    const rotation = shape.rotate ? ` transform="rotate(${num(shape.rotate)} ${num(x)} ${num(y)})"` : '';
    const spacing = shape.letterSpacing === undefined ? '' : ` letter-spacing="${num(shape.letterSpacing)}"`;
    const fit = shape.textLength === undefined ? '' : ` textLength="${num(shape.textLength)}" lengthAdjust="spacingAndGlyphs"`;
    return `<text x="${num(x)}" y="${num(y)}" font-size="${num(shape.size)}" font-weight="${num(shape.weight ?? 400)}"${rotation}${spacing}${fit} fill="${esc(fill)}" font-family="${family}" text-anchor="${esc(shape.anchor ?? 'start')}" xml:space="preserve">${esc(shape.text)}</text>`;
  }
  const stroke = dark && shape.darkStroke !== undefined ? shape.darkStroke :
    shape.stroke ? mapColor(shape.stroke, 'stroke') : 'none';
  const paint = ` fill="${esc(fill)}" stroke="${esc(stroke)}" stroke-width="${num(shape.strokeWidth ?? 1)}"`
    + (shape.strokeOpacity === undefined ? '' : ` stroke-opacity="${shape.strokeOpacity}"`)
    + (shape.dash ? ` stroke-dasharray="${esc(shape.dash)}"` : '');
  switch (shape.type) {
    case 'rect':
      return `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}" rx="${num(shape.radius ?? 0)}"${paint}/>`;
    case 'line':
      return `<line x1="${num(x1)}" y1="${num(y1)}" x2="${num(x2)}" y2="${num(y2)}"${paint} stroke-linecap="round"/>`;
    case 'circle':
      return `<circle cx="${num(cx)}" cy="${num(cy)}" r="${num(r)}"${paint}/>`;
    case 'path':
      return `<path d="${esc(shape.d)}"${paint} fill-rule="${esc(shape.fillRule ?? 'nonzero')}" stroke-linecap="round" stroke-linejoin="round"/>`;
    default:
      throw new Error('Unrecognized validated diagram element');
  }
}

/** @param {Diagram} diagram @param {number} width @param {{c: Palette, dark?: boolean, toggled?: ReadonlySet<string>}} ctx */
export function renderDiagram(diagram, width, { c, dark = false, toggled = emptyToggleSet }) {
  const scale = width / diagram.width;
  const height = diagram.height * scale;
  const { state } = diagramState(diagram, toggled);
  const mapColor = paletteMapper(c, dark);
  let content = diagram.background && !diagram.fullBleed
    ? `<rect width="${diagram.width}" height="${diagram.height}" fill="${esc(mapColor(diagram.background, 'fill'))}"/>`
    : '';
  for (const element of diagram.elements) {
    if (shown(element, state)) content += paintElement(element, c, dark, mapColor);
  }
  const svg = diagram.fullBleed ? content :
    `<svg width="${width}" height="${height}" viewBox="0 0 ${diagram.width} ${diagram.height}" overflow="hidden">${content}</svg>`;
  return { height, svg };
}
