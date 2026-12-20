// @ts-check
import { useEffect, useRef, useState } from 'react';
import { CodeXml, Download, FileCode2, Play, RotateCcw, Upload } from 'lucide-react';
import { windowRows } from '../interactive/board/samples.mjs';
import { downloadHtmlSource, htmlDefault, interactiveApi } from './useHtmlStudio.js';
import { ExportActions, FocusPreview, ViewOptions } from './PreviewTools.jsx';
import { SourceEditor } from './SourceEditor.jsx';
import { Button } from './ui.jsx';
import { ComponentPicker } from './ComponentPicker.jsx';

/** @typedef {ReturnType<typeof import('./useHtmlStudio.js').useHtmlStudio>} Studio */

/** @param {{studio: Studio, showPreview: () => void, openComponents: (opener: HTMLButtonElement) => void}} props */
export function HtmlEditor({ studio, showPreview, openComponents }) {
  const { raw, error, preview, loading, edit, runPreview } = studio;
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null));
  const current = preview?.record.raw === raw;

  function run() {
    if (runPreview()) showPreview();
  }

  return (
    <section id="html-source-panel" className="editor-panel min-w-0" aria-labelledby="html-source-title">
      <div className="panel-heading source-heading">
        <div className="source-heading-title">
          <CodeXml size={18} aria-hidden="true" />
          <h2 id="html-source-title">Interactive HTML</h2>
        </div>
        <span className="validation-status" role="status" data-state={error ? 'invalid' : current ? 'valid' : 'pending'}>
          {loading ? 'Loading' : error ? 'Invalid' : current ? 'Validated' : raw ? 'Edited' : 'Empty'}
        </span>
      </div>
      <div className="source-frame">
        <div className="source-toolbar" role="group" aria-label="HTML actions">
          <Button aria-label="Import HTML" title="Import HTML" onClick={() => fileInput.current?.click()}>
            <Upload size={14} aria-hidden="true" /><span className="source-file-label">Import</span>
          </Button>
          <input ref={fileInput} type="file" accept=".html,.htm,.txt,text/html,text/plain" hidden
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void studio.importFile(file);
            }} />
          <Button aria-label="Download HTML source" title="Download HTML source" disabled={!raw}
            onClick={() => downloadHtmlSource(raw, !error && current)}>
            <Download size={14} aria-hidden="true" /><span className="source-file-label">Download</span>
          </Button>
          <ComponentPicker onOpen={openComponents} />
          <Button variant="primary" aria-label="Run preview" title="Run preview" disabled={!raw || loading} onClick={run}>
            <Play size={14} aria-hidden="true" /><span>Run<span className="source-run-detail"> preview</span></span>
          </Button>
        </div>
        <SourceEditor language="html" raw={raw} edit={edit} error={error} />
      </div>
      {error && <p id="html-source-error" role="alert" className="message source-error" data-kind="error">{error}</p>}
      {studio.runtimeError && <p role="alert" className="message source-error" data-kind="error">{studio.runtimeError}</p>}
    </section>
  );
}

/** @param {{studio: Studio, dark: boolean, focused: boolean, toggleFocus: () => void, onSnapshot: () => void}} props */
export function HtmlPreview({ studio, dark, focused, toggleFocus, onSnapshot }) {
  const { preview, viewState, updateState, failPreview, runPreview, runtimeError, error, raw, loading, canExport } = studio;
  const frame = useRef(/** @type {HTMLIFrameElement | null} */ (null));
  const [height, setHeight] = useState(600);
  const [ready, setReady] = useState(/** @type {string | null} */ (null));
  const theme = studio.theme === 'interface' ? dark ? 'dark' : 'light' : studio.theme;
  const revision = preview ? preview.generation + ':' + theme : null;

  useEffect(() => {
    const active = preview;
    const element = frame.current;
    if (!active || !element || !revision) return;
    const controller = new AbortController();
    const { signal } = controller;
    let initialized = false;
    setHeight(600);
    failPreview(active, ''); // A theme or workspace change mounts a fresh frame, so an earlier failure no longer applies.
    void interactiveApi().then(api => api.mountPreview(element, active.doc, {
      signal,
      theme,
      state: viewState.current,
      onReady: () => {
        if (signal.aborted) return;
        initialized = true;
        setReady(revision);
      },
      onHeight: (/** @type {number} */ value) => { if (!signal.aborted) setHeight(value); },
      onState: (/** @type {object} */ state) => { if (!signal.aborted) updateState(active, state, initialized); },
      onError: (/** @type {string} */ message) => { if (!signal.aborted) failPreview(active, message); },
    })).catch(error => {
      if (!signal.aborted) failPreview(active, error instanceof Error ? error.message : String(error));
    });
    return () => controller.abort();
    // Frame callbacks accept the captured revision and ignore stale updates.
  }, [preview, revision, theme, viewState]);

  const volume = preview?.doc.id === htmlDefault;
  const days = /** @type {{days?: number} | null} */ (studio.state)?.days === 30 ? 30 : 7;
  const allRows = volume ? /** @type {{date: string, requests: number}[]} */ (preview.doc.data.rows) : [];
  const selectedRows = volume ? /** @type {typeof allRows} */ (windowRows(allRows, days)) : [];
  const hasRange = selectedRows.length > 0;
  const first = volume ? allRows.reduce((date, row) => date < row.date ? date : row.date, allRows[0]?.date) : '';
  const last = volume ? allRows.reduce((date, row) => date > row.date ? date : row.date, allRows[0]?.date) : '';
  const playable = canExport && revision !== null && ready === revision;
  const playerDisabled = !playable || (volume && !hasRange);
  const stale = preview && preview.record.raw !== raw;

  return (
    <section id="html-preview-panel" className="preview-panel min-w-0" aria-labelledby="html-preview-title">
      <div className="preview-toolbar">
        <div className="preview-identification">
          <h2 id="html-preview-title">Preview</h2>
          {volume && (
            <p id="selected-export-scope" className="export-scope" aria-live="polite">
              <span className="sr-only">Selected player </span>
              {hasRange
                ? selectedRows.length + ' rows · ' + selectedRows[0].date + ' to ' + selectedRows.at(-1)?.date
                : 'Selected export needs 7 consecutive days.'}
            </p>
          )}
        </div>
        <div className="preview-toolbar-actions">
          <ViewOptions>
            <div className="preview-options">
              <label className="field">Width
                <select value={studio.width} onChange={event => studio.setWidth(event.currentTarget.value)}>
                  <option value="fit">Fit width</option>
                  {[320, 360, 736, 840, 1024, 1280].map(width => <option key={width} value={width}>{width} px</option>)}
                </select>
              </label>
              <label className="field">Theme
                <select value={studio.theme} onChange={event => studio.setTheme(/** @type {typeof studio.theme} */ (event.currentTarget.value))}>
                  <option value="interface">Match interface</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>
            </div>
            <div className="preview-menu">
              <Button disabled={!preview} onClick={studio.resetView}><RotateCcw size={15} aria-hidden="true" />Reset view</Button>
            </div>
          </ViewOptions>
          <FocusPreview focused={focused} toggleFocus={toggleFocus} />
          <ExportActions label={volume ? 'Export selected player' : 'Export full-data player'}
            text={volume ? 'Export selected' : 'Export full-data player'} compactText={volume ? 'Export' : 'Player'} disabled={playerDisabled}
            describedBy={volume ? 'selected-export-scope' : undefined}
            onExport={() => void studio.exportPlayer(volume ? 'selected' : 'all')}>
            {close => (
              <div className="preview-menu">
                {volume && (
                  <>
                    <p id="full-export-scope" className="export-description">
                      <strong>Full dataset</strong>
                      <span>{allRows.length === 1 ? '1 row · ' + first : allRows.length + ' rows · ' + first + ' to ' + last}</span>
                      <span>Each row includes date and requests. The inline fragment uses the full dataset.</span>
                    </p>
                    <Button disabled={!playable} aria-describedby="full-export-scope" onClick={() => {
                      close();
                      void studio.exportPlayer('all');
                    }}><Download size={15} aria-hidden="true" />Export full-data player</Button>
                  </>
                )}
                <Button disabled={!playable} aria-describedby={volume ? 'full-export-scope' : undefined} onClick={() => {
                  close();
                  void studio.exportPlayer('inline');
                }}><CodeXml size={15} aria-hidden="true" /><span>Export inline fragment</span><span className="export-tag" aria-hidden="true">HTML</span></Button>
                {volume && <Button disabled={!playable || !hasRange} onClick={() => {
                  close();
                  onSnapshot();
                }}><FileCode2 size={15} aria-hidden="true" /><span>Create JSON snapshot</span><span className="export-tag" aria-hidden="true">JSON</span></Button>}
              </div>
            )}
          </ExportActions>
        </div>
      </div>
      {stale && (
        <p className="preview-warning" role="status">
          Showing the last valid preview (revision {preview.generation}). {error ? 'Correct the source to preview the edit.' : 'Run preview to see your edits.'}
        </p>
      )}
      {runtimeError && (
        <div className="preview-warning" role="alert">{runtimeError} <Button onClick={runPreview}>Retry preview</Button></div>
      )}
      <div className="preview-stage html-stage" tabIndex={0} role="region" aria-label="Interactive preview canvas"
        data-zoom={studio.width === 'fit' ? 'fit' : 'manual'}>
        {preview ? (
          <div className="stage-layout">
            <iframe key={revision} ref={frame} className="interactive-frame" title={preview.doc.title}
              sandbox="allow-scripts" width={studio.width === 'fit' ? '100%' : studio.width} height={height} />
          </div>
        ) : <p className="html-empty" role="status">{loading ? 'Opening template…' : 'Open a template or import HTML to start.'}</p>}
      </div>
    </section>
  );
}
