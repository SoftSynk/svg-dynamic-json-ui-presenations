import { parsePresentation, renderNormalized } from '../rendering-engine/index.mjs';
import { transcript } from '../rendering-engine/transcript.mjs';
import { limits } from '../rendering-engine/validate.mjs';

export const storageKey = 'visual-presentation-draft-v1';

/**
 * @typedef {Object} PreviewOptions
 * @property {number} [width]
 * @property {'light'|'dark'} [theme]
 * @property {number} [slideIndex]
 * @property {'document'|'auto'|'16:9'|'4:3'|'1:1'} [aspect]
 */

/**
 * Render a view of a previously validated document.
 * @param {ReturnType<typeof parsePresentation>} doc
 * @param {PreviewOptions} [opts]
 */
export function renderDraft(doc, opts = {}) {
  const requestedIndex = opts.slideIndex ?? 0;
  const index = Number.isInteger(requestedIndex) ? requestedIndex : 0;
  const slideIndex = Math.max(0, Math.min(index, doc.slides.length - 1));
  let renderDoc = doc;
  if (opts.aspect && opts.aspect !== 'document') {
    const slides = doc.slides.slice();
    slides[slideIndex] = { ...slides[slideIndex], aspect: opts.aspect };
    renderDoc = { ...doc, slides };
  }
  const output = renderNormalized(renderDoc, { width: opts.width, theme: opts.theme, slideIndex });
  return { doc, output, slideIndex, transcript: transcript(doc, slideIndex) };
}

/**
 * Validate an editor snapshot and render its selected view.
 * @param {string} raw
 * @param {PreviewOptions} [opts]
 */
export function evaluate(raw, opts = {}) {
  return renderDraft(parsePresentation(raw), opts);
}

/** @param {string} raw */
export function saveDraft(raw) {
  try { localStorage.setItem(storageKey, raw); } catch { /* Storage may be unavailable on file origins. */ }
}

export function loadDraft() {
  try { return localStorage.getItem(storageKey); } catch { return null; }
}

/**
 * Report the current stored draft when another same-origin tab changes the slot.
 * @param {(draft: string | null) => void} onChange
 */
export function observeDraft(onChange) {
  /** @param {Storage | null} [area] */
  function reportCurrentDraft(area) {
    let draft;
    try {
      const storage = window.localStorage;
      if (area !== undefined && area !== storage) return;
      draft = storage.getItem(storageKey);
    } catch { return; }
    onChange(draft);
  }

  /** @param {StorageEvent} event */
  function onStorage(event) {
    if (event.key === storageKey || event.key === null) reportCurrentDraft(event.storageArea);
  }

  window.addEventListener('storage', onStorage);
  reportCurrentDraft();
  return () => window.removeEventListener('storage', onStorage);
}

export function resetDraft() {
  try { localStorage.removeItem(storageKey); } catch { /* Storage may be unavailable on file origins. */ }
}

/**
 * @param {Blob} blob
 * @param {string} name
 */
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/**
 * @param {BlobPart} content
 * @param {string} name
 * @param {string} type
 */
export function download(content, name, type) {
  saveBlob(new Blob([content], { type }), name);
}

/**
 * Rasterize trusted SVG at up to 2× while bounding canvas allocation.
 * @param {string} svg
 * @param {number} width
 * @param {number} height
 */
export async function exportPng(svg, width, height) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('PNG dimensions must be positive and finite');
  }
  const scale = Math.min(2, 4096 / width, 4096 / height, Math.sqrt(16_000_000 / width / height));
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(width * scale));
    canvas.height = Math.max(1, Math.floor(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas unavailable');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    /** @type {Blob} */
    const png = await new Promise((resolve, reject) => {
      canvas.toBlob(result => {
        if (result) resolve(result);
        else reject(new Error('PNG encoding failed'));
      }, 'image/png');
    });
    saveBlob(png, 'presentation.png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** @param {File | undefined} file */
export async function readImport(file) {
  if (!file) throw new Error('Choose a JSON file');
  if (file.size > limits.bytes) throw new Error('JSON exceeds 256 KiB');

  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('JSON files must use UTF-8 text encoding');
  }
}

/** @param {string} url */
export async function fetchJson(url) {
  if (url.startsWith('embedded:')) {
    const value = globalThis.__studioAssets?.[url.slice(9)];
    if (value === undefined) throw new Error('Missing embedded asset');
    return structuredClone(value);
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load ${url}`);
  return response.json();
}

/** @param {string} raw @param {number} start */
function afterString(raw, start) {
  for (let index = start + 1; index < raw.length; index++) {
    if (raw[index] === '\\') index++;
    else if (raw[index] === '"') return index + 1;
  }
  return -1;
}

/** @typedef {Array<['plain'|'key'|'string'|'literal'|'number', string]>} HighlightPieces */
/** @param {string} raw @param {number} limit @returns {HighlightPieces | null} */
function scanHighlight(raw, limit) {
  const scalar = /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b(?:true|false|null)\b/y;
  const result = [];
  let index = 0;
  let plainStart = 0;
  while (index < raw.length) {
    let end;
    let kind;
    if (raw[index] === '"') {
      const closing = afterString(raw, index);
      end = closing === -1 ? raw.length : closing;
      kind = 'string';
      if (closing !== -1) {
        let next = closing;
        while (next < raw.length && /\s/.test(raw[next])) next++;
        if (raw[next] === ':') {
          kind = 'key';
          end = next + 1;
        }
      }
    } else {
      scalar.lastIndex = index;
      const match = scalar.exec(raw);
      if (!match) {
        index++;
        continue;
      }
      end = scalar.lastIndex;
      kind = match[0] === 'true' || match[0] === 'false' || match[0] === 'null' ? 'literal' : 'number';
    }
    const hasPlain = index > plainStart;
    if (result.length + (hasPlain ? 2 : 1) > limit) return null;
    if (hasPlain) result.push(['plain', raw.slice(plainStart, index)]);
    result.push([kind, raw.slice(index, end)]);
    index = end;
    plainStart = end;
  }
  if (plainStart < raw.length) {
    if (result.length === limit) return null;
    result.push(['plain', raw.slice(plainStart)]);
  }
  return result;
}

/**
 * Identify JSON tokens without changing the original source text.
 * @param {string} raw
 * @returns {HighlightPieces}
 */
export function highlightJson(raw) {
  return scanHighlight(raw, Infinity) ?? [];
}

/**
 * Return overlay fragments, or null to keep the native textarea visible.
 * @param {string} raw
 * @returns {HighlightPieces | null}
 */
export function highlightEditorJson(raw) {
  if (raw.length > 40_000) return null;
  return scanHighlight(raw + '\n', 4_000);
}
