// @ts-check
import { useCallback, useEffect, useRef, useState } from 'react';
import { createDraftStore, download } from '../../playground/shared.mjs';
import { editDelay, errorMessage } from '../../studio/session.mjs';
import { byteLength, maxSourceBytes, maxStateBytes } from '../interactive/source-json.mjs';
import { createUnfinishedSlot, readStored, recoverySource, watchSavedDraft, writeStored } from './draftStorage.js';

/** @typedef {typeof import('../interactive/studio.mjs')} InteractiveApi */
/** @typedef {ReturnType<InteractiveApi['parseHtml']>} InteractiveDocument */
/**
 * The recovery slot is shared by every tab. `pristine` marks an untouched template kept only for its view,
 * which any tab may replace; other records contain user work.
 * @typedef {{version: 1, raw: string, revision: string, pristine?: boolean}} StoredDraft
 */
/** @typedef {{record: StoredDraft, doc: InteractiveDocument, generation: number}} ReadyPreview */
/** @typedef {{kind: 'success'|'error', message: string}} Feedback */
/** @typedef {(raw: string) => Promise<boolean>} ConfirmReplace */
/** @typedef {'selected'|'all'} PlayerScope */

export const htmlDefault = 'request-volume';
const draftKey = 'visual-html-draft-v1';
const previousKey = 'visual-html-draft-previous-v1';
const viewKey = 'visual-html-view-v1';
const unfinishedKey = 'visual-html-unfinished-v1';
const htmlWarning = 'Browser storage could not save this edit. Download the source to keep a copy.';
const unfinishedWarning = 'An earlier unfinished edit is waiting for recovery, so this edit is not saved. Download the source to keep a copy.';
export const interactiveApi = () => import('../interactive/studio.mjs');

/** @param {string | null} value @returns {StoredDraft | null} */
function readDraft(value) {
  if (value === null) return null;
  try {
    const record = JSON.parse(value);
    // Keep text from older recovery records editable even if its UTF-8 size exceeds the parser limit.
    if (record?.version === 1 && typeof record.raw === 'string' && record.raw.length <= maxSourceBytes
      && typeof record.revision === 'string' && record.revision.length <= 100) return record;
  } catch { /* Obsolete or damaged recovery slot. */ }
  return null;
}

/** @param {string} value An untouched template or damaged record needs no backup. */
function draftText(value) {
  const record = readDraft(value);
  return record && !record.pristine ? record.raw : null;
}

/** @param {string} revision @returns {object | null} */
function restoredView(revision) {
  const raw = readStored('localStorage', viewKey);
  if (raw === null || raw.length > maxStateBytes + 120) return null;
  try {
    const view = JSON.parse(raw);
    if (view?.version === 1 && view.revision === revision && view.state && typeof view.state === 'object'
      && !Array.isArray(view.state) && byteLength(JSON.stringify(view.state)) < maxStateBytes) return view.state;
  } catch { /* Optional view state. */ }
  return null;
}

/** @param {string} raw @param {StoredDraft | null} previous @param {boolean} [pristine] @returns {StoredDraft} */
function sourceRecord(raw, previous, pristine = false) {
  if (previous?.raw === raw) return previous;
  const record = /** @type {StoredDraft} */ ({ version: 1, raw, revision: crypto.randomUUID() });
  return pristine ? { ...record, pristine } : record;
}

/** @param {string} raw @param {boolean} valid */
export function downloadHtmlSource(raw, valid) {
  download(raw, valid ? 'interactive-source.html' : 'interactive-source.html.txt', 'text/plain;charset=utf-8');
}

/** @param {ConfirmReplace} confirmReplace */
export function useHtmlStudio(confirmReplace) {
  const [raw, setRaw] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [preview, setPreview] = useState(/** @type {ReadyPreview | null} */ (null));
  const [width, setWidth] = useState('fit');
  const [theme, setTheme] = useState(/** @type {'interface'|'light'|'dark'} */ ('interface'));
  const [error, setError] = useState('');
  const [runtimeError, setRuntimeError] = useState('');
  const [state, setState] = useState(/** @type {object | null} */ (null));
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(/** @type {Feedback | null} */ (null));
  const [draftWarning, setDraftWarning] = useState('');
  const [savedDraft, setSavedDraft] = useState(() => readDraft(readStored('localStorage', draftKey)));
  const [previousDraft, setPreviousDraft] = useState(() => readDraft(readStored('localStorage', previousKey)));
  const [drafts] = useState(() => createDraftStore(draftKey, previousKey, draftText));
  const [unfinishedSlot] = useState(() => createUnfinishedSlot(unfinishedKey));
  const [unfinished, setUnfinished] = useState(unfinishedSlot.read);
  const api = useRef(/** @type {InteractiveApi | null} */ (null));
  const buffer = useRef({ raw: '', dirty: false, stored: false, templateId: '', opened: false });
  const saved = useRef(savedDraft);
  const lastExample = useRef(htmlDefault);
  const action = useRef(0);
  const exporting = useRef(0);
  const cancelConfirmation = useRef(() => {});
  const generation = useRef(0);
  const currentPreview = useRef(/** @type {ReadyPreview | null} */ (null));
  const viewState = useRef(/** @type {object | null} */ (null));
  const checkTimer = useRef(/** @type {ReturnType<typeof setTimeout> | undefined} */ (undefined));

  const save = useCallback(/** @param {StoredDraft} record @param {StoredDraft | null} [current] */ (
    record, current = saved.current,
  ) => {
    if (current?.revision === record.revision) return true;
    if (!drafts.save(JSON.stringify(record))) return false;
    saved.current = record;
    setSavedDraft(record);
    setPreviousDraft(readDraft(readStored('localStorage', previousKey)));
    return true;
  }, [drafts]);

  const check = useCallback(() => {
    // A stored edit is settled. Saving it again could overwrite a newer draft from another tab.
    if (!buffer.current.dirty || buffer.current.stored) return;
    const source = buffer.current.raw;
    let failure = '';
    try { api.current?.parseHtml(source); } catch (error) { failure = errorMessage(error); }
    const stored = api.current !== null && !failure && save(sourceRecord(source, saved.current));
    buffer.current.stored = stored;
    const kept = unfinishedSlot.keep(stored ? null : source);
    setUnfinished(kept);
    setError(failure);
    const unchecked = Boolean(failure) || api.current === null;
    if (stored || (unchecked && kept.text === source)) setDraftWarning('');
    else setDraftWarning(unchecked && kept.text !== null && !kept.own ? unfinishedWarning : htmlWarning);
  }, [save, unfinishedSlot]);

  useEffect(() => watchSavedDraft(draftKey, value => {
    const previous = saved.current;
    saved.current = readDraft(value);
    setSavedDraft(saved.current);
    if (!previous || previous.pristine || previous.raw !== buffer.current.raw || saved.current?.raw === previous.raw) return;
    // Another tab replaced the stored copy of this buffer. Protect it here and keep a copy for this tab.
    buffer.current = { ...buffer.current, dirty: true, stored: true };
    setUnfinished(unfinishedSlot.keep(previous.raw));
  }), [unfinishedSlot]);
  useEffect(() => watchSavedDraft(previousKey, value => setPreviousDraft(readDraft(value))), []);

  useEffect(() => {
    function onHidden() { if (document.visibilityState === 'hidden') check(); }
    window.addEventListener('pagehide', check);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      clearTimeout(checkTimer.current);
      window.removeEventListener('pagehide', check);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [check]);

  /** @param {StoredDraft} record @param {InteractiveDocument} doc @param {object | null} state */
  function show(record, doc, state) {
    const next = { record, doc, generation: ++generation.current };
    viewState.current = state;
    setState(state);
    currentPreview.current = next;
    setRuntimeError('');
    setPreview(next);
  }

  const edit = useCallback(/** @param {string} source */ (source) => {
    action.current += 1;
    buffer.current = { ...buffer.current, raw: source, dirty: true, stored: false, opened: true };
    setRaw(source);
    setNotice(null);
    setLoading(false);
    clearTimeout(checkTimer.current);
    checkTimer.current = setTimeout(check, editDelay);
  }, [check]);

  /**
   * @param {() => Promise<string>} load
   * @param {{id?: string, persist?: boolean, fresh?: boolean, allowUnverified?: boolean, recovery?: StoredDraft, show?: boolean}} [options]
   */
  async function replace(load, options = {}) {
    const request = ++action.current;
    cancelConfirmation.current();
    setLoading(true);
    setNotice(null);
    try {
      const [source, tools] = await Promise.all([load(), interactiveApi()]);
      if (!api.current) {
        api.current = tools;
        check(); // Validate anything typed while the workspace was loading.
      }
      if (request !== action.current) return false;
      /** @type {InteractiveDocument | null} */
      let parsed = null;
      let invalid = '';
      try { parsed = tools.parseHtml(source); } catch (error) { invalid = errorMessage(error); }
      if (invalid && !options.allowUnverified) throw new Error(invalid);
      if (buffer.current.dirty && buffer.current.raw !== source) {
        // A newer request settles this one, even if its dialog is never answered.
        const superseded = new Promise(/** @param {(confirmed: boolean) => void} resolve */ resolve => {
          cancelConfirmation.current = () => resolve(false);
        });
        if (!await Promise.race([confirmReplace(buffer.current.raw), superseded])) return false;
      }
      if (request !== action.current) return false;
      clearTimeout(checkTimer.current);
      const id = options.id ?? '';
      const record = options.recovery ?? sourceRecord(source, options.fresh ? null : saved.current, !options.persist);
      buffer.current = { raw: source, dirty: Boolean(options.persist), stored: false, templateId: id, opened: true };
      drafts.begin(source);
      setUnfinished(unfinishedSlot.begin(source));
      if (id) lastExample.current = id;
      setTemplateId(id);
      setRaw(source);
      setError(invalid);
      setDraftWarning('');
      if (parsed && options.show !== false) {
        show(record, parsed, restoredView(record.revision));
      } else if (!invalid) {
        currentPreview.current = null;
        viewState.current = null;
        setState(null);
        setRuntimeError('');
        setPreview(null);
      }
      if (options.persist) {
        if (parsed) save(record); // Keep the stored revision equal to the previewed one.
        check();
      }
      return true;
    } catch (error) {
      if (request === action.current) setNotice({ kind: 'error', message: errorMessage(error) });
      return false;
    } finally {
      if (request === action.current) setLoading(false);
    }
  }

  /** @param {string} id */
  function openExample(id) {
    return replace(async () => (await interactiveApi()).htmlSource(id), { id });
  }

  /** @param {() => Promise<string>} load */
  function openCompanion(load) {
    return replace(load, { persist: true, fresh: true });
  }

  function initialize() {
    if (buffer.current.opened) return Promise.resolve(true);
    const record = saved.current;
    return record === null ? openExample(htmlDefault) : replace(async () => record.raw, { recovery: record, allowUnverified: true });
  }

  /** @param {File} file */
  function importFile(file) {
    return replace(async () => {
      if (file.size > maxSourceBytes) throw new Error('HTML exceeds 1,000,000 bytes.');
      const bytes = await file.arrayBuffer();
      if (bytes.byteLength > maxSourceBytes) throw new Error('HTML exceeds 1,000,000 bytes.');
      let source;
      try { source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
      catch { throw new Error('HTML files must use UTF-8 text encoding.'); }
      return (await interactiveApi()).importSource(source);
    }, { allowUnverified: true, persist: true });
  }

  function restore() {
    const record = saved.current;
    return record && replace(async () => record.raw, { recovery: record, allowUnverified: true });
  }

  const recovery = recoverySource(unfinished, previousDraft);
  function recover() {
    if (recovery === 'previous') {
      check(); // Saving a pending edit can change which draft is the previous one.
      const record = readDraft(readStored('localStorage', previousKey));
      return record && replace(async () => record.raw, { recovery: record, allowUnverified: true, persist: true });
    }
    const { text } = unfinished;
    return text !== null && replace(async () => text, { allowUnverified: true, persist: true, show: false });
  }

  function runPreview() {
    const source = buffer.current.raw;
    try {
      if (!api.current) throw new Error('Open a template to initialize the interactive workspace.');
      const doc = api.current.parseHtml(source);
      clearTimeout(checkTimer.current);
      check();
      const active = currentPreview.current;
      const record = sourceRecord(source, saved.current?.raw === source ? saved.current : active?.record ?? null);
      const previousView = active?.record.raw === source ? viewState.current : null;
      setError('');
      setNotice(null);
      show(record, doc, previousView);
      return true;
    } catch (error) {
      setError(errorMessage(error));
      return false;
    }
  }

  /** @param {ReadyPreview} active @param {object} state @param {boolean} persist */
  function updateState(active, state, persist) {
    if (currentPreview.current !== active) return;
    try {
      const rawState = JSON.stringify(state);
      if (!rawState || byteLength(rawState) >= maxStateBytes || !state || Array.isArray(state)) return;
      viewState.current = JSON.parse(rawState);
      setState(viewState.current);
      if (!persist || buffer.current.raw !== active.record.raw) return;
      // A storage notification may still be pending. Check the stored revision before persisting a view.
      const slot = readDraft(readStored('localStorage', draftKey));
      const available = !slot || slot.pristine || slot.revision === active.record.revision;
      if (available && save(active.record, slot)) {
        writeStored('localStorage', viewKey, JSON.stringify({ version: 1, revision: active.record.revision, state: viewState.current }));
      }
    } catch { /* Keep the last compatible view. */ }
  }

  /** @param {ReadyPreview} active @param {string} message */
  function failPreview(active, message) {
    if (currentPreview.current === active) setRuntimeError(message);
  }

  /** @param {PlayerScope | 'inline'} scope */
  async function exportPlayer(scope) {
    const active = currentPreview.current;
    if (!active || active.record.raw !== buffer.current.raw || !api.current || runtimeError) return;
    // Exports use an immutable preview, so they neither cancel a pending load nor depend on later edits.
    const request = ++exporting.current;
    setNotice(null);
    try {
      const content = scope === 'inline' ? await api.current.inlineHtml(active.doc)
        : await api.current.playerHtml(active.doc, viewState.current, scope);
      if (request !== exporting.current || currentPreview.current !== active) return;
      const name = scope === 'inline' ? 'interactive-inline.html' : scope === 'all' ? 'interactive-full.html' : 'interactive.html';
      download(content, name, 'text/html;charset=utf-8');
    } catch (error) {
      if (exporting.current === request) setNotice({ kind: 'error', message: errorMessage(error) });
    }
  }

  function snapshot() {
    const active = currentPreview.current;
    if (api.current && active?.doc.id === htmlDefault && active.record.raw === buffer.current.raw && !runtimeError) {
      return api.current.jsonSnapshot(active.doc, viewState.current);
    }
    throw new Error('Preview the current request-volume source before creating a snapshot.');
  }

  function suspend() {
    action.current += 1;
    clearTimeout(checkTimer.current);
    check();
    setLoading(false);
  }

  function resetView() {
    const active = currentPreview.current;
    if (active) {
      const slot = readDraft(readStored('localStorage', draftKey));
      if (slot?.revision === active.record.revision) writeStored('localStorage', viewKey, null);
      show(active.record, active.doc, null);
    }
  }

  return {
    raw, width, theme, templateId, preview, error, runtimeError, loading, notice, draftWarning, state, viewState,
    canRestore: savedDraft !== null, recovery,
    canExport: Boolean(preview && preview.record.raw === raw && !error && !runtimeError),
    setWidth, setTheme, edit, openExample, openCompanion, initialize, importFile, restore, recover,
    runPreview, updateState, failPreview, exportPlayer, snapshot, suspend, resetView,
    reset: () => openExample(lastExample.current),
  };
}
