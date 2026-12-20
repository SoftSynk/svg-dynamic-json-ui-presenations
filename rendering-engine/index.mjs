import {
  normalize,
  parsePresentation,
  resolveTheme,
  limits,
  InputError,
} from './validate.mjs';
import { minimumComponentWidth, renderers } from './components.mjs';
import { diagramArtboard, diagramColor, diagramState } from './diagram.mjs';
import { tokens } from './contract.generated.mjs';
import {
  assertLayoutHeight,
  esc,
  g,
  rect,
  textBlock,
  stack,
} from './primitives.mjs';
export { normalize, parsePresentation, InputError, limits };

/** @import { NormalizedNode, NormalizedPresentation, Theme } from './validate.mjs' */
/** @typedef {{ width?: number|'original', theme?: Theme, slideIndex?: number, toggled?: ReadonlySet<string> }} RenderOptions */
/** @typedef {{ id: string, label: string, checked: boolean, x: number, y: number, width: number, height: number }} RenderedCheck */
/** @typedef {{ svg: string, width: number, height: number, slideId: string, checks?: RenderedCheck[] }} RenderedSlide */
/** @typedef {{ c: ReturnType<typeof resolveTheme>, nodeId?: string, dark?: boolean, toggled?: ReadonlySet<string> }} RenderContext */

/** @param {NormalizedNode} node @param {number} width @param {RenderContext} ctx */
function renderNode(node, width, ctx) {
  if (width < minimumComponentWidth(node.type))
    throw new InputError(node.id, 'container too narrow; reduce nested cards');
  const fn = /** @type {(props: any, width: number, context: RenderContext, children: NormalizedNode[], render: typeof renderNode) => {height: number, svg: string}} */ (renderers[node.type]);
  if (!fn) throw new InputError(node.id, 'renderer missing');
  const block = fn(
    node.props,
    width,
    { ...ctx, nodeId: node.id },
    node.children || [],
    renderNode,
  );
  assertLayoutHeight(block.height, node.id);
  return {
    height: block.height,
    svg: `<g data-node="${esc(node.id)}" data-type="${esc(node.type)}">${block.svg}</g>`,
  };
}
/**
 * Render a slide from a document already validated by normalize or parsePresentation.
 * @param {NormalizedPresentation} doc
 * @param {RenderOptions} [options]
 * @returns {RenderedSlide}
 */
export function renderNormalized(
  doc,
  { width: requestedWidth = 840, theme, slideIndex = 0, toggled = new Set() } = {},
) {
  const slide = Number.isInteger(slideIndex) ? doc.slides[slideIndex] : undefined;
  if (!slide) throw new InputError('$slide', 'unknown slide');
  const artboard = diagramArtboard(slide.root);
  const width = requestedWidth === 'original' ? artboard?.width ?? 840 : requestedWidth;
  if (
    requestedWidth !== 'original' &&
    (!Number.isInteger(width) ||
      width < tokens.breakpoints.minWidth ||
      width > tokens.breakpoints.maxWidth)
  )
    throw new InputError('$width', 'expected integer 320–1440');
  const c = resolveTheme(doc, theme),
    ctx = { c, dark: (theme ?? doc.theme) === 'dark', toggled };
  const title = slide.title || (!slideIndex ? doc.title : '');
  const ratio = { '16:9': 9 / 16, '4:3': 3 / 4, '1:1': 1 }[slide.aspect] || 0;
  if (artboard) {
    const viewHeight = Math.max(artboard.height, artboard.width * ratio);
    const height = Math.ceil(viewHeight * width / artboard.width);
    assertLayoutHeight(height);
    const viewportHeight = height * artboard.width / width;
    const background = artboard.background ? diagramColor(artboard.background, c, ctx.dark, 'fill') : c.canvas;
    const { checks } = diagramState(artboard, toggled);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${artboard.width} ${viewportHeight}" role="img" aria-label="${esc(title || doc.title)}"><title>${esc(title || doc.title)}</title><desc>${esc(artboard.description || slide.subtitle || 'Structured visual diagram')}</desc><rect width="${artboard.width}" height="${viewportHeight}" fill="${esc(background)}"/>${renderNode(slide.root, artboard.width, ctx).svg}</svg>`;
    return {
      svg, width, height, slideId: slide.id,
      ...(checks.length ? { checks: checks.map(check => ({
        ...check,
        x: check.x / artboard.width,
        y: check.y / viewportHeight,
        width: check.width / artboard.width,
        height: check.height / viewportHeight,
      })) } : {}),
    };
  }
  const padding = width < 480 ? 16 : 24,
    w = width - padding * 2;
  const content = stack(
    [
      stack([
        title ? textBlock(title, w, ctx, { size: width < 480 ? 26 : 30, weight: 700, lh: 1.32 }) : null,
        slide.subtitle
          ? textBlock(slide.subtitle, w, ctx, { size: 14, color: c.muted })
          : null,
      ], 4),
      renderNode(slide.root, w, ctx),
    ],
    20,
  );
  const height = Math.ceil(
    Math.max(1, content.height + padding * 2, width * ratio),
  );
  if (height > limits.maxHeight)
    throw new InputError('$slide', 'slide too tall');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(title || doc.title)}" font-family="${tokens.type.family}"><title>${esc(title || doc.title)}</title><desc>${esc(slide.subtitle || 'Structured visual presentation')}</desc>${rect(0, 0, width, height, c.canvas)}${g(padding, padding, content.svg)}</svg>`;
  return { svg, width, height, slideId: slide.id };
}
/** @param {unknown} input @param {RenderOptions} [options] @returns {RenderedSlide} */
export function renderPresentation(input, options) {
  return renderNormalized(normalize(input), options);
}
/** @param {string} raw @param {RenderOptions} [options] @returns {RenderedSlide} */
export function renderJSON(raw, options) {
  return renderNormalized(parsePresentation(raw), options);
}
