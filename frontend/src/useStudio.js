// @ts-check
import { useCallback, useEffect, useRef, useState } from 'react';
import { parsePresentation } from '../../rendering-engine/index.mjs';
import { loadDraft, observeDraft, readImport, renderDraft, resetDraft, saveDraft } from '../../playground/shared.mjs';
import { exampleSource, templates } from './catalog.js';

/** @typedef {{ raw: string, persist: boolean }} Source */
/** @typedef {'document'|'light'|'dark'} Theme */
/** @typedef {NonNullable<import('../../playground/shared.mjs').PreviewOptions['aspect']>} Aspect */
/** @typedef {{ width: number, theme: Theme, aspect: Aspect, slideIndex: number }} View */
/** @typedef {ReturnType<typeof renderDraft>} Rendered */
/** @typedef {{ source: Source, view: View, document: Document, last: Rendered, error: string, sourceInvalid: boolean }} Evaluation */
/** @typedef {ReturnType<typeof parsePresentation>} Document */
/** @typedef {{ kind: 'error'|'success', message: string }} Notice */

export const previewWidths = [360, 768, 840, 1280];
/** @type {Theme[]} */
export const previewThemes = ['document', 'light', 'dark'];
/** @type {Aspect[]} */
export const previewAspects = ['document', 'auto', '16:9', '4:3', '1:1'];

/** @type {View} */
const initialView = { width: 840, theme: 'document', aspect: 'document', slideIndex: 0 };
const initialTemplateId = templates[0].id;
const editDelay = 160;

/** @param {unknown} error */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

/** @param {Document} doc @param {View} view */
function renderView(doc, view) {
  return renderDraft(doc, {
    width: view.width,
    theme: view.theme === 'document' ? undefined : view.theme,
    aspect: view.aspect,
    slideIndex: view.slideIndex,
  });
}

/** Own the editor source, the requested view and the last successful rendering. */
export function useStudio() {
  const [templateId, setTemplateId] = useState(initialTemplateId);
  const [source, setSource] = useState(() => ({ raw: exampleSource(initialTemplateId), persist: false }));
  const [view, setView] = useState(() => ({
    ...initialView,
    width: window.matchMedia('(max-width: 36rem)').matches ? 360 : initialView.width,
  }));
  const [savedDraft, setSavedDraft] = useState(loadDraft);
  const [notice, setNotice] = useState(/** @type {Notice | null} */ (null));
  const [evaluation, setEvaluation] = useState(/** @returns {Evaluation} */ () => {
    const document = parsePresentation(source.raw);
    return { source, view, document, last: renderView(document, view), error: '', sourceInvalid: false };
  });
  const evaluated = useRef({ source, view });
  const parsed = useRef({ source, doc: evaluation.document });
  const latestSource = useRef(source);
  const persistedSource = useRef(/** @type {Source | null} */ (null));
  const revision = useRef(0);
  const noticeRevision = useRef(0);

  useEffect(() => observeDraft(setSavedDraft), []);

  const parseAndSave = useCallback(/** @param {Source} snapshot */ (snapshot) => {
    if (parsed.current.source !== snapshot) {
      parsed.current = { source: snapshot, doc: parsePresentation(snapshot.raw) };
    }
    if (snapshot.persist && persistedSource.current !== snapshot) {
      saveDraft(snapshot.raw);
      persistedSource.current = snapshot;
      setSavedDraft(snapshot.raw);
    }
    return parsed.current.doc;
  }, []);

  useEffect(() => {
    function flushDraft() {
      const snapshot = latestSource.current;
      if (!snapshot.persist || persistedSource.current === snapshot) return;
      try {
        parseAndSave(snapshot);
      } catch { /* Invalid input leaves the preceding valid draft in storage. */ }
    }
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') flushDraft();
    }
    window.addEventListener('pagehide', flushDraft);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushDraft);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [parseAndSave]);

  useEffect(() => {
    if (evaluated.current.source === source && evaluated.current.view === view) return;
    const timer = setTimeout(() => {
      if (latestSource.current !== source) return;
      evaluated.current = { source, view };
      try {
        const document = parseAndSave(source);
        const last = renderView(document, view);
        const resolvedView = last.slideIndex === view.slideIndex ? view : { ...view, slideIndex: last.slideIndex };
        if (resolvedView !== view) {
          evaluated.current = { source, view: resolvedView };
          setView(current => current === view ? resolvedView : current);
        }
        setEvaluation({ source, view: resolvedView, document, last, error: '', sourceInvalid: false });
      } catch (error) {
        const document = parsed.current.doc;
        const sourceInvalid = parsed.current.source !== source;
        setEvaluation(previous => ({ source, view, document, last: previous.last, error: errorMessage(error), sourceInvalid }));
      }
    }, evaluated.current.source === source ? 0 : editDelay);
    return () => clearTimeout(timer);
  }, [source, view, parseAndSave]);

  const clearNotice = useCallback(() => {
    setNotice(null);
    return ++noticeRevision.current;
  }, []);

  const edit = useCallback(/** @param {string} raw @param {boolean} [persist] */ (raw, persist = true) => {
    revision.current += 1;
    clearNotice();
    const next = { raw, persist };
    latestSource.current = next;
    setSource(next);
  }, [clearNotice]);

  /** @param {Partial<View>} changes */
  function updateView(changes) {
    setView(current => ({ ...current, ...changes }));
  }

  /** @param {string} id */
  function openExample(id) {
    setTemplateId(id);
    updateView({ slideIndex: 0 });
    edit(exampleSource(id), false);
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
      edit(raw);
    } catch (error) {
      if (request === revision.current && noticeRequest === noticeRevision.current) {
        setNotice({ kind: 'error', message: errorMessage(error) });
      }
    }
  }

  function restore() {
    if (savedDraft === null) return;
    updateView({ slideIndex: 0 });
    edit(savedDraft, false);
  }

  function reset() {
    resetDraft();
    setSavedDraft(null);
    openExample(templateId);
  }

  const pending = evaluation.source !== source || evaluation.view !== view;
  const error = pending ? '' : evaluation.error;
  return {
    raw: source.raw, view, templateId, notice, error, pending, last: evaluation.last,
    document: evaluation.document,
    sourceInvalid: !pending && evaluation.sourceInvalid,
    canRestore: savedDraft !== null,
    edit, updateView, openExample, importFile, restore, reset, run,
  };
}
