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

/**
 * Identify JSON tokens for a text-only syntax overlay.
 * @param {string} raw
 * @returns {Array<['plain'|'key'|'string'|'literal'|'number', string]>}
 */
export function highlightJson(raw) {
  const pattern = /("(?:\\.|[^"\\])*"\s*:|"(?:\\.|[^"\\])*"|-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b|\b(?:true|false|null)\b)/g;
  const result = [];
  let position = 0;
  for (const match of raw.matchAll(pattern)) {
    if (match.index > position) result.push(['plain', raw.slice(position, match.index)]);
    const token = match[0];
    const kind = token.startsWith('"')
      ? (token.trimEnd().endsWith(':') ? 'key' : 'string')
      : (/^(true|false|null)$/.test(token) ? 'literal' : 'number');
    result.push([kind, token]);
    position = match.index + token.length;
  }
  if (position < raw.length) result.push(['plain', raw.slice(position)]);
  return result;
}
