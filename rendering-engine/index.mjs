import {
  normalize,
  parsePresentation,
  resolveTheme,
  limits,
  InputError,
} from './validate.mjs';
import { minimumComponentWidth, renderers } from './components.mjs';
import { tokens } from './contract.generated.mjs';
import { esc, g, rect, textBlock, stack } from './primitives.mjs';
export { normalize, parsePresentation, InputError, limits };

/** @import { NormalizedNode, NormalizedPresentation, Theme } from './validate.mjs' */
/** @typedef {{ width?: number, theme?: Theme, slideIndex?: number }} RenderOptions */
/** @typedef {{ svg: string, width: number, height: number, slideId: string }} RenderedSlide */
/** @typedef {{ c: ReturnType<typeof resolveTheme> }} RenderContext */

/** @param {NormalizedNode} node @param {number} width @param {RenderContext} ctx */
function renderNode(node, width, ctx) {
  if (width < minimumComponentWidth(node.type))
    throw new InputError(node.id, 'container too narrow; reduce nested cards');
  const fn = renderers[node.type];
  if (!fn) throw new InputError(node.id, 'renderer missing');
  const block = fn(node.props, width, ctx, node.children || [], renderNode);
  if (
    !Number.isFinite(block.height) ||
    block.height < 0 ||
    block.height > limits.maxHeight
  )
    throw new InputError(node.id, 'layout height exceeds limit');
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
  { width = 840, theme, slideIndex = 0 } = {},
) {
  if (
    !Number.isInteger(width) ||
    width < tokens.breakpoints.minWidth ||
    width > tokens.breakpoints.maxWidth
  )
    throw new InputError('$width', 'expected integer 320–1440');
  const slide = Number.isInteger(slideIndex)
    ? doc.slides[slideIndex]
    : undefined;
  if (!slide) throw new InputError('$slide', 'unknown slide');
  const c = resolveTheme(doc, theme),
    ctx = { c };
  const padding = width < 480 ? 16 : 24,
    w = width - padding * 2;
  const title = slide.title || (!slideIndex ? doc.title : '');
  const content = stack(
    [
      title ? textBlock(title, w, ctx, { size: 26, weight: 600 }) : null,
      slide.subtitle
        ? textBlock(slide.subtitle, w, ctx, { size: 13, color: c.muted })
        : null,
      renderNode(slide.root, w, ctx),
    ],
    16,
  );
  const ratio = { '16:9': 9 / 16, '4:3': 3 / 4, '1:1': 1 }[slide.aspect] || 0;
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
