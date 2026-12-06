// @ts-check
import { parsePresentation, renderNormalized } from '../rendering-engine/index.mjs';
import { transcript } from '../rendering-engine/transcript.mjs';

/** @typedef {'document'|'light'|'dark'} Theme */
/** @typedef {'document'|'auto'|'16:9'|'4:3'|'1:1'} Aspect */
/** @typedef {{ width: number|'original', theme: Theme, aspect: Aspect, slideIndex: number }} View */
/** @typedef {{ raw: string, persist: boolean, referenceId: string }} Source */
/** @typedef {ReturnType<typeof parsePresentation>} Document */
/** @typedef {ReturnType<typeof renderDraft>} Rendered */
/** @typedef {{ view: View, document: Document | undefined, last: Rendered | undefined, referenceId: string, error: string, sourceInvalid: boolean }} Evaluation */
/** @typedef {'ready'|'invalid-source'|'storage-unavailable'} DraftFlush */

export const editDelay = 160;
export const narrowPreviewQuery = '(max-width: 36rem)';
export const previewWidths = Object.freeze([360, 768, 840, 1280]);

/** @param {ReadonlyArray<{width: number, height: number}>} checks @param {number} width @param {number} height @param {boolean} touch */
export function needsCheckList(checks, width, height, touch) {
  const minimum = touch ? 44 : 24;
  return checks.some(check => check.width * width < minimum || check.height * height < minimum);
}
/** @type {readonly Theme[]} */
export const previewThemes = Object.freeze(['document', 'light', 'dark']);
/** @type {readonly Aspect[]} */
export const previewAspects = Object.freeze(['document', 'auto', '16:9', '4:3', '1:1']);

/** @param {Theme | Aspect} option */
export function viewOptionLabel(option) {
  return option === 'document' ? 'Default' : option[0].toUpperCase() + option.slice(1);
}

/** @param {boolean} narrow */
export function preferredWidth(narrow) {
  return narrow ? 360 : 840;
}

/** @param {View['width']} width @param {boolean} isReference @param {boolean} narrow */
export function exampleWidth(width, isReference, narrow) {
  return isReference ? 'original' : width === 'original' ? preferredWidth(narrow) : width;
}

/** @param {unknown} error */
export function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * @typedef {Object} PreviewOptions
 * @property {View['width']} [width]
 * @property {'light'|'dark'} [theme]
 * @property {number} [slideIndex]
 * @property {Aspect} [aspect]
 * @property {ReadonlySet<string>} [toggled]
 */

/** @param {Document} document @param {number} requested */
function clampSlideIndex(document, requested) {
  const index = Number.isInteger(requested) ? requested : 0;
  return Math.max(0, Math.min(index, document.slides.length - 1));
}

/** @param {Document} doc @param {PreviewOptions} [opts] */
export function renderDraft(doc, opts = {}) {
  const slideIndex = clampSlideIndex(doc, opts.slideIndex ?? 0);
  let renderDoc = doc;
  if (opts.aspect && opts.aspect !== 'document') {
    const slides = doc.slides.slice();
    slides[slideIndex] = { ...slides[slideIndex], aspect: opts.aspect };
    renderDoc = { ...doc, slides };
  }
  const output = renderNormalized(renderDoc, { width: opts.width, theme: opts.theme, slideIndex, toggled: opts.toggled });
  return { doc, options: opts, output, slideIndex, transcript: transcript(doc, slideIndex, opts.toggled) };
}

/**
 * Keep validated source and successful layout independently. Each adapter supplies its
 * current source snapshot and decides when to evaluate it or flush the recovery draft.
 * @param {(raw: string) => boolean} save
 */
export function createPresentationSession(save) {
  /** @type {{ source: Source, document: Document } | { source: Source, error: string } | undefined} */
  let parsed;
  /** @type {Document | undefined} */
  let document;
  /** @type {Rendered | undefined} */
  let last;
  /** @type {Source | undefined} */
  let settledDraft;
  let referenceId = '';

  /** @param {Source} source */
  function validate(source) {
    const { raw } = source;
    if (parsed?.source !== source) {
      try {
        parsed = { source, document: parsePresentation(raw) };
      } catch (error) {
        parsed = { source, error: errorMessage(error) };
      }
    }
    if ('document' in parsed) {
      document = parsed.document;
      if (source.persist && settledDraft !== source && save(raw)) settledDraft = source;
    }
    return parsed;
  }

  return {
    /**
     * @param {Source} source
     * @param {View} view
     * @param {(document: Document, slideIndex: number) => ReadonlySet<string> | undefined} [toggles]
     * @returns {Evaluation}
     */
    evaluate(source, view, toggles) {
      const result = validate(source);
      if ('error' in result) {
        return { view, document, last, referenceId, error: result.error, sourceInvalid: true };
      }
      const doc = result.document;
      const slideIndex = clampSlideIndex(doc, view.slideIndex);
      const resolvedView = slideIndex === view.slideIndex ? view : { ...view, slideIndex };
      try {
        last = renderDraft(doc, {
          ...resolvedView,
          theme: view.theme === 'document' ? undefined : view.theme,
          toggled: toggles?.(doc, slideIndex),
        });
        referenceId = source.referenceId;
        return { view: resolvedView, document: doc, last, referenceId, error: '', sourceInvalid: false };
      } catch (error) {
        return { view: resolvedView, document: doc, last, referenceId, error: errorMessage(error), sourceInvalid: false };
      }
    },
    /** @param {Source} source @returns {DraftFlush} */
    flushDraft(source) {
      if (!source.persist || settledDraft === source) return 'ready';
      if ('error' in validate(source)) return 'invalid-source';
      return settledDraft === source ? 'ready' : 'storage-unavailable';
    },
  };
}
