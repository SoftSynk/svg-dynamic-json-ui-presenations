// @ts-check
import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDraft, observeDraft, readImport, resetDraft, saveDraft } from '../../playground/shared.mjs';
import {
  createPresentationSession, editDelay, errorMessage, exampleWidth, narrowPreviewQuery, preferredWidth,
} from '../../studio/session.mjs';
import { catalog, exampleSource } from './catalog.js';

/** @import { Evaluation, Source, View } from '../../studio/session.mjs' */
/** @typedef {Evaluation & { source: Source, document: NonNullable<Evaluation['document']>, last: NonNullable<Evaluation['last']> }} CurrentEvaluation */
/** @typedef {{ kind: 'error'|'success', message: string }} Notice */

function narrowPreview() {
  return window.matchMedia(narrowPreviewQuery).matches;
}

/** @param {Awaited<ReturnType<typeof import('./catalog.js').initialExample>>} example */
export function useStudio(example) {
  const lastExampleId = useRef(example.entry.id);
  const [source, setSource] = useState(() => ({ raw: example.raw, persist: false, referenceId: example.entry.id }));
  const [view, setView] = useState(/** @returns {View} */ () => ({
    theme: 'document', aspect: 'document', slideIndex: example.slideIndex,
    width: example.entry.category === 'reference' ? 'original' : preferredWidth(narrowPreview()),
  }));
  const [savedDraft, setSavedDraft] = useState(loadDraft);
  const [notice, setNotice] = useState(/** @type {Notice | null} */ (example.error
    ? { kind: 'error', message: 'Could not load the selected example. ' + example.error } : null));
  const [session] = useState(() => createPresentationSession(raw => {
    saveDraft(raw);
    setSavedDraft(raw);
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

  const flushDraft = useCallback(() => session.flushDraft(latestSource.current), [session]);
  useEffect(() => observeDraft(setSavedDraft, flushDraft), [flushDraft]);

  useEffect(() => {
    if (evaluated.current.source === source && evaluated.current.view === view) return;
    const timer = setTimeout(() => {
      if (latestSource.current !== source) return;
      const next = session.evaluate(source, view);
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
  }, [source, view, session]);

  const clearNotice = useCallback(() => {
    setNotice(null);
    return ++noticeRevision.current;
  }, []);

  const edit = useCallback(/** @param {string} raw @param {boolean} [persist] @param {string} [referenceId] */ (
    raw, persist = true, referenceId = latestSource.current.referenceId,
  ) => {
    revision.current += 1;
    clearNotice();
    const next = { raw, persist, referenceId };
    latestSource.current = next;
    setSource(next);
  }, [clearNotice]);

  /** @param {Partial<View>} changes */
  function updateView(changes) {
    setView(current => ({ ...current, ...changes }));
  }

  /** @param {string} id @param {boolean} [clearDraft] */
  async function openExample(id, clearDraft = false) {
    const request = ++revision.current;
    const noticeRequest = clearNotice();
    try {
      const raw = await exampleSource(id);
      if (request !== revision.current) return;
      if (clearDraft) {
        resetDraft();
        setSavedDraft(null);
      } else {
        flushDraft();
      }
      lastExampleId.current = id;
      const isReference = catalog.get(id)?.category === 'reference';
      setView(current => ({
        ...current,
        slideIndex: 0,
        width: exampleWidth(current.width, isReference, narrowPreview()),
      }));
      edit(raw, false, id);
    } catch (error) {
      if (request === revision.current && noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: 'Could not load the selected example. ' + errorMessage(error) });
      }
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
      if (request !== revision.current) return;
      updateView({ slideIndex: 0 });
      edit(raw, true, '');
    } catch (error) {
      if (request === revision.current && noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: errorMessage(error) });
      }
    }
  }

  function restore() {
    if (savedDraft === null) return;
    updateView({ slideIndex: 0 });
    edit(savedDraft, false, '');
  }

  function reset() {
    void openExample(lastExampleId.current, true);
  }

  const pending = evaluation.source !== source || evaluation.view !== view;
  const error = pending ? '' : evaluation.error;
  return {
    raw: source.raw, view, templateId: source.referenceId, notice, error, pending, last: evaluation.last,
    document: evaluation.document, referenceId: evaluation.referenceId,
    sourceInvalid: !pending && evaluation.sourceInvalid,
    canRestore: savedDraft !== null,
    edit, updateView, openExample, importFile, restore, reset, run,
  };
}
