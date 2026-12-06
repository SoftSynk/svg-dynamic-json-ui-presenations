import { parsePresentation, renderNormalized } from '../rendering-engine/index.mjs';
import { diagramArtboard } from '../rendering-engine/diagram.mjs';
import { transcript } from '../rendering-engine/transcript.mjs';
import { resolveTheme } from '../rendering-engine/validate.mjs';
import { previewHtml } from './preview-html.mjs';

export const inlineWidth = 560;

/** Render a complete offline document from the exact editable JSON source. */
export function renderDeckFile(source, options = {}) {
  const doc = parsePresentation(source);
  const title = doc.title.trim() || 'Presentation';
  function renderSlide(slideIndex, width) {
    try {
      return renderNormalized(doc, { slideIndex, width });
    } catch (error) {
      throw new Error(`Slide ${slideIndex + 1} at ${width}px failed to render. ${error.message}`, { cause: error });
    }
  }
  const opening = renderSlide(0, inlineWidth);
  const slides = doc.slides.map((slide, index) => ({
    title: slide.title?.trim() || (index === 0 ? title : `Slide ${index + 1}`),
    transcript: transcript(doc, index),
    wide: renderSlide(index, 840),
    ...(diagramArtboard(slide.root) ? {} : {
      medium: index === 0 ? opening : renderSlide(index, inlineWidth),
      narrow: renderSlide(index, 360),
    }),
  }));
  const html = previewHtml(title, doc.theme, resolveTheme(doc), slides, source, options);
  return { doc, title, slides, opening, html };
}
