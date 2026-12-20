// @ts-check
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  canReplaceDraft, createDraftStore, draftSaveWarning, loadDraft, observeDraft, previousKey, readImport, storageKey,
} from '../../playground/shared.mjs';
import { parsePresentation } from '../../rendering-engine/index.mjs';
import {
  createPresentationSession, editDelay, errorMessage, exampleWidth, narrowPreviewQuery, preferredWidth, renderDraft,
} from '../../studio/session.mjs';
import { catalog, exampleSource } from './catalog.js';
import { createUnfinishedSlot, recoverySource } from './draftStorage.js';

/** @import { Evaluation, Source, View } from '../../studio/session.mjs' */
/** @typedef {Evaluation & { source: Source, document: NonNullable<Evaluation['document']>, last: NonNullable<Evaluation['last']> }} CurrentEvaluation */
/** @typedef {{ kind: 'error'|'success', message: string }} Notice */
const unfinishedKey = 'visual-presentation-unfinished-v1';
const unfinishedWarning = 'An earlier unfinished edit is waiting for recovery, so this invalid edit is not saved. Export JSON to keep a copy.';

function narrowPreview() {
  return window.matchMedia(narrowPreviewQuery).matches;
}

/** @param {Awaited<ReturnType<typeof import('./catalog.js').initialExample>>} example */
export function useStudio(example) {
  const lastExampleId = useRef(example.entry.id);
  const [source, setSource] = useState(() => ({ raw: example.raw, persist: false, referenceId: example.entry.id, companionId: example.entry.id }));
  const [view, setView] = useState(/** @returns {View} */ () => ({
    theme: 'document', aspect: 'document', slideIndex: example.slideIndex,
    width: example.entry.category === 'reference' ? 'original' : preferredWidth(narrowPreview()),
  }));
  const [savedDraft, setSavedDraft] = useState(loadDraft);
  const [previousDraft, setPreviousDraft] = useState(() => loadDraft(previousKey));
  const [unfinishedSlot] = useState(() => createUnfinishedSlot(unfinishedKey));
  const [unfinished, setUnfinished] = useState(unfinishedSlot.read);
  const [saveFailed, setSaveFailed] = useState(false);
  const [notice, setNotice] = useState(/** @type {Notice | null} */ (example.error
    ? { kind: 'error', message: 'Could not load the selected example. ' + example.error } : null));
  const [drafts] = useState(() => {
    const store = createDraftStore(storageKey, previousKey);
    store.begin(example.raw);
    return store;
  });
  const [session] = useState(() => createPresentationSession(raw => {
    const saved = drafts.save(raw);
    setSaveFailed(!saved);
    if (saved) {
      setSavedDraft(raw);
      setPreviousDraft(loadDraft(previousKey));
    }
    return saved;
  }));
  const [evaluation, setEvaluation] = useState(/** @returns {CurrentEvaluation} */ () => {
    const initial = session.evaluate(source, view);
    if (!initial.document || !initial.last) throw new Error(initial.error);
    return { ...initial, source, document: initial.document, last: initial.last };
  });
  const evaluated = useRef({ source, view });
  const latestSource = useRef(source);
  const revision = useRef(0);
  const noticeRevision = useRef(0);

  const flushDraft = useCallback(() => {
    const current = latestSource.current;
    const outcome = session.flushDraft(current);
    if (current.persist) setUnfinished(unfinishedSlot.keep(outcome === 'ready' ? null : current.raw));
    return outcome;
  }, [session, unfinishedSlot]);
  const canReplace = () => canReplaceDraft(flushDraft, () => unfinishedSlot.read().text === latestSource.current.raw);
  useEffect(() => observeDraft((saved, previous) => {
    setSavedDraft(saved);
    setPreviousDraft(previous);
  }, flushDraft), [flushDraft]);

  useEffect(() => {
    if (evaluated.current.source === source && evaluated.current.view === view) return;
    const timer = setTimeout(() => {
      if (latestSource.current !== source) return;
      const next = session.evaluate(source, view);
      flushDraft();
      const resolvedView = next.error ? view : next.view;
      evaluated.current = { source, view: resolvedView };
      if (resolvedView !== view) setView(current => current === view ? resolvedView : current);
      setEvaluation(previous => ({
        ...next, source, view: resolvedView,
        document: next.document ?? previous.document,
        last: next.last ?? previous.last,
      }));
    }, evaluated.current.source === source ? 0 : editDelay);
    return () => clearTimeout(timer);
  }, [source, view, session, flushDraft]);

  const clearNotice = useCallback(() => {
    setNotice(null);
    return ++noticeRevision.current;
  }, []);

  const edit = useCallback(/** @param {string} raw @param {boolean} [persist] @param {string} [referenceId] @param {string} [companionId] */ (
    raw, persist = true, referenceId = latestSource.current.referenceId,
    companionId = referenceId === latestSource.current.referenceId ? latestSource.current.companionId : referenceId,
  ) => {
    revision.current += 1;
    clearNotice();
    setSaveFailed(false);
    const next = { raw, persist, referenceId, companionId };
    latestSource.current = next;
    setSource(next);
  }, [clearNotice]);

  /** Open another document, so its first save keeps the draft it replaces.
   * @param {string} raw @param {boolean} persist @param {string} [referenceId] @param {string} [companionId] */
  function replaceSource(raw, persist, referenceId = '', companionId = referenceId) {
    drafts.begin(raw);
    setUnfinished(unfinishedSlot.begin(raw));
    edit(raw, persist, referenceId, companionId);
    flushDraft(); // Settle both slots before another action can read them.
  }

  /** @param {Partial<View>} changes */
  function updateView(changes) {
    setView(current => ({ ...current, ...changes }));
  }

  /** @param {string} id @param {number} [slideIndex] */
  async function openExample(id, slideIndex = 0) {
    const request = ++revision.current;
    const noticeRequest = clearNotice();
    try {
      const raw = await exampleSource(id);
      if (request !== revision.current || !canReplace()) return false;
      lastExampleId.current = id;
      const entry = catalog.get(id);
      setView(current => ({
        ...current,
        slideIndex: entry && slideIndex >= 0 && slideIndex < entry.slides ? slideIndex : 0,
        width: exampleWidth(current.width, entry?.category === 'reference', narrowPreview()),
      }));
      replaceSource(raw, false, id);
      return true;
    } catch (error) {
      if (request === revision.current && noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: 'Could not load the selected example. ' + errorMessage(error) });
      }
      return false;
    }
  }

  /** @param {() => void | Promise<void>} action @param {string} [success] */
  async function run(action, success) {
    const request = clearNotice();
    try {
      await action();
      if (success && request === noticeRevision.current) setNotice({ kind: 'success', message: success });
    } catch (error) {
      if (request === noticeRevision.current) setNotice({ kind: 'error', message: errorMessage(error) });
    }
  }

  /** @param {File} file */
  async function importFile(file) {
    const request = ++revision.current;
    const noticeRequest = clearNotice();
    try {
      const raw = await readImport(file);
      if (request !== revision.current || !canReplace()) return;
      updateView({ slideIndex: 0 });
      replaceSource(raw, true);
    } catch (error) {
      if (request === revision.current && noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: errorMessage(error) });
      }
    }
  }

  function restore() {
    if (savedDraft === null || !canReplace()) return;
    updateView({ slideIndex: 0 });
    replaceSource(savedDraft, false);
  }

  function reset() {
    return openExample(lastExampleId.current);
  }

  const recovery = recoverySource(unfinished, previousDraft);
  function recover() {
    if (!recovery || !canReplace()) return;
    // Saving a pending edit can change which draft is the previous one.
    const raw = recovery === 'previous' ? loadDraft(previousKey) : unfinished.text;
    if (raw === null) return;
    updateView({ slideIndex: 0 });
    replaceSource(raw, true);
  }

  /** @param {string} raw @param {(current: string) => Promise<boolean>} confirm */
  async function openSnapshot(raw, confirm) {
    const request = ++revision.current;
    const noticeRequest = clearNotice();
    try {
      const snapshot = parsePresentation(raw);
      snapshot.slides.forEach((_, slideIndex) => renderDraft(snapshot, { width: preferredWidth(narrowPreview()), slideIndex }));
      if (latestSource.current.persist && !await confirm(latestSource.current.raw)) return false;
      if (request !== revision.current) return false;
      flushDraft();
      lastExampleId.current = 'bindings';
      updateView({ slideIndex: 0, width: preferredWidth(narrowPreview()) });
      replaceSource(raw, true, '', 'bindings');
      return true;
    } catch (error) {
      if (noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: errorMessage(error) });
      }
      return false;
    }
  }

  function suspend() {
    revision.current += 1;
    noticeRevision.current += 1;
    flushDraft();
  }

  const pending = evaluation.source !== source || evaluation.view !== view;
  const error = pending ? '' : evaluation.error;
  const sourceInvalid = !pending && evaluation.sourceInvalid;
  const unfinishedUnsaved = sourceInvalid && source.persist && unfinished.text !== source.raw;
  // Without another buffer's text in the slot, the browser itself refused this edit.
  const unfinishedBlocked = unfinishedUnsaved && unfinished.text !== null && !unfinished.own;
  return {
    raw: source.raw, view, templateId: source.referenceId, companionId: source.companionId,
    notice, draftWarning: unfinishedBlocked ? unfinishedWarning : saveFailed || unfinishedUnsaved ? draftSaveWarning : '',
    error, pending, last: evaluation.last,
    document: evaluation.document, referenceId: evaluation.referenceId,
    sourceInvalid, canRestore: savedDraft !== null, recovery,
    edit, updateView, openExample, importFile, restore, reset, recover, openSnapshot, suspend, run,
  };
}
