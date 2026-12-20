import { limits } from '../rendering-engine/validate.mjs';

export const storageKey = 'visual-presentation-draft-v1';
export const previousKey = 'visual-presentation-draft-previous-v1';
export const draftSaveWarning = 'Browser storage could not save this edit. Export JSON to keep a copy, or free storage and retry.';

/**
 * Save one draft per format. When a save would replace a different document, including one written by
 * another tab, move that document to a single previous slot first. Later saves of the same buffer keep it there.
 * @param {string} key
 * @param {string} backupKey
 * @param {(value: string) => string | null} [textOf] Source text of a stored value, or null when it holds no user work.
 */
export function createDraftStore(key, backupKey, textOf = value => value) {
  /** @type {string | null} Text this buffer opened with or last saved. */
  let own = null;
  return {
    /** @param {string} text */
    begin(text) { own = text; },
    /** @param {string} value */
    save(value) {
      try {
        const current = localStorage.getItem(key);
        const text = textOf(value);
        const displaced = current === null ? null : textOf(current);
        if (current !== null && displaced !== null && displaced !== own && displaced !== text) {
          const backup = localStorage.getItem(backupKey);
          localStorage.setItem(backupKey, current);
          try {
            localStorage.setItem(key, value);
          } catch (error) {
            // The draft is still in place, so keep the older backup as well.
            if (backup === null) localStorage.removeItem(backupKey);
            else localStorage.setItem(backupKey, backup);
            throw error;
          }
        } else if (current !== value) localStorage.setItem(key, value);
        own = text;
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** @param {string} [key] */
export function loadDraft(key = storageKey) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/**
 * @param {() => import('../studio/session.mjs').DraftFlush} flushDraft
 * @param {() => boolean} [isRecoverable] Whether the unsaved text is kept elsewhere after the flush.
 */
export function canReplaceDraft(flushDraft, isRecoverable = () => false) {
  const result = flushDraft();
  if (result === 'ready') return true;
  const recoverable = isRecoverable();
  const reason = result === 'storage-unavailable' ? 'Browser storage could not save this edit as a draft.'
    : recoverable ? 'The current JSON is invalid.' : 'The current JSON is invalid and could not be saved for recovery.';
  return window.confirm(reason + (recoverable ? ' Recover unfinished edit will keep a copy in this tab.' : '')
    + ' Discard the edit and continue? Choose Cancel to keep editing or export JSON.');
}

/**
 * Observe same-origin drafts and flush a pending edit when the page is hidden.
 * @param {(draft: string | null, previous: string | null) => void} onChange
 * @param {() => void} flush
 */
export function observeDraft(onChange, flush) {
  /** @param {Storage | null} [area] */
  function reportCurrentDraft(area) {
    let draft;
    let previous;
    try {
      const storage = window.localStorage;
      if (area !== undefined && area !== storage) return;
      draft = storage.getItem(storageKey);
      previous = storage.getItem(previousKey);
    } catch { return; }
    onChange(draft, previous);
  }

  /** @param {StorageEvent} event */
  function onStorage(event) {
    if (event.key === storageKey || event.key === previousKey || event.key === null) reportCurrentDraft(event.storageArea);
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') flush();
  }

  window.addEventListener('storage', onStorage);
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', onVisibilityChange);
  reportCurrentDraft();
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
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
 * @param {string} svg Self-contained SVG, with any font dependencies already embedded.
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
function embeddedAsset(url) {
  const value = globalThis.__studioAssets?.[url.slice(9)];
  if (value === undefined) throw new Error('Missing embedded asset');
  return value;
}

/** @param {string} url */
async function fetchAsset(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load ${url}`);
  return response;
}

/** @param {string} url */
export async function fetchJson(url) {
  return url.startsWith('embedded:') ? structuredClone(embeddedAsset(url)) : (await fetchAsset(url)).json();
}

/** @param {string} url */
export async function fetchText(url) {
  return url.startsWith('embedded:') ? embeddedAsset(url) : (await fetchAsset(url)).text();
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
 * Return overlay fragments, or null to keep the native textarea visible.
 * @param {string} raw
 * @returns {HighlightPieces | null}
 */
export function highlightEditorJson(raw) {
  if (raw.length > 40_000) return null;
  return scanHighlight(raw + '\n', 4_000);
}
