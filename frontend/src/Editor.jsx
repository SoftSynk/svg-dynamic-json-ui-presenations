// @ts-check
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { Braces, Download, FileJson, Upload } from 'lucide-react';
import { tokens } from '../../rendering-engine/contract.generated.mjs';
import { limits } from '../../rendering-engine/index.mjs';
import { download, highlightEditorJson } from '../../playground/shared.mjs';
import { formatJson, setThemeToken, themeTokenNames } from '../../playground/source.mjs';
import { Button, Disclosure } from './ui.jsx';
import './editor.css';

/** @typedef {ReturnType<typeof import('./useStudio.js').useStudio>} Studio */

const maxGutterLines = 4_000;

/** @param {string} source */
function countGutterLines(source) {
  let count = 1;
  for (const _ of source.matchAll(/\n/g)) {
    if (++count > maxGutterLines) return 0;
  }
  return count;
}

/**
 * @param {HTMLTextAreaElement | null} editor
 * @param {HTMLPreElement | null} overlay
 * @param {HTMLDivElement | null} gutter
 */
function syncScroll(editor, overlay, gutter) {
  if (!editor) return;
  const { scrollTop, scrollLeft } = editor;
  if (overlay) {
    overlay.scrollTop = scrollTop;
    overlay.scrollLeft = scrollLeft;
  }
  if (gutter) gutter.style.transform = `translateY(${-scrollTop}px)`;
}

/** @param {{raw: string, edit: Studio['edit'], error: string}} props */
function JsonEditor({ raw, edit, error }) {
  const editor = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  const highlight = useRef(/** @type {HTMLPreElement | null} */ (null));
  const gutter = useRef(/** @type {HTMLDivElement | null} */ (null));
  const { spans, lineCount } = useMemo(() => {
    if (raw.length > limits.bytes) return { spans: null, lineCount: 0 };
    // The browser normalizes a textarea's displayed line endings independently of export.
    const displayed = raw.includes('\r') ? raw.replace(/\r\n?/g, '\n') : raw;
    return { spans: highlightEditorJson(displayed), lineCount: countGutterLines(displayed) };
  }, [raw]);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1).join('\n'), [lineCount]);

  const highlighted = spans !== null;
  // A remounted overlay starts at the origin even when the native textarea is scrolled.
  useLayoutEffect(() => syncScroll(editor.current, highlight.current, gutter.current), [highlighted, lineCount]);

  return (
    <div className="json-editor" data-highlight={highlighted} data-gutter={lineCount > 0}>
      {lineCount > 0 && (
        <div className="source-gutter" aria-hidden="true">
          <div className="source-line-numbers" ref={gutter}>{lineNumbers}</div>
        </div>
      )}
      <div className="source-code">
        {spans && (
          <pre className="source-highlight" ref={highlight} aria-hidden="true">{spans.map(([kind, value], index) =>
            kind === 'plain' ? value : <span key={index} className={`syntax-${kind}`}>{value}</span>,
          )}</pre>
        )}
        <textarea
          className="source-input"
          ref={editor}
          id="source"
          aria-labelledby="source-title"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'source-error' : undefined}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          wrap="off"
          value={raw}
          onChange={event => edit(event.currentTarget.value)}
          onScroll={event => syncScroll(event.currentTarget, highlight.current, gutter.current)}
        />
      </div>
    </div>
  );
}

const MemoizedJsonEditor = memo(JsonEditor);

/** @param {{studio: Studio}} props */
export default function Editor({ studio }) {
  const { raw, view, document, error, pending, sourceInvalid, edit, run } = studio;
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null));
  const theme = view.theme === 'document' ? document.theme : view.theme;
  const state = pending ? 'pending' : error ? 'invalid' : 'valid';

  /** @param {(typeof themeTokenNames)[number]} key @param {string} value */
  function updateToken(key, value) {
    void run(() => edit(setThemeToken(raw, key, value)));
  }

  return (
    <section id="source-panel" className="editor-panel min-w-0" aria-labelledby="source-title">
      <div className="panel-heading source-heading">
        <div className="source-heading-title">
          <FileJson aria-hidden="true" size={18} />
          <h2 id="source-title">Presentation JSON</h2>
        </div>
        <span className="validation-status" role="status" data-state={state}>
          {pending ? 'Checking' : sourceInvalid ? 'Invalid' : error ? 'View error' : 'Valid'}
        </span>
      </div>

      <div className="source-frame">
        <div className="source-toolbar" role="group" aria-label="JSON actions">
          <Button aria-label="Import JSON" onClick={() => fileInput.current?.click()}><Upload aria-hidden="true" size={14} />Import</Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              // Reset immediately so picking the same file twice still fires change.
              event.currentTarget.value = '';
              if (file) void studio.importFile(file);
            }}
          />
          <Button aria-label="Export JSON" onClick={() => void run(() => download(raw, 'presentation.json', 'application/json'))}>
            <Download aria-hidden="true" size={14} />Export
          </Button>
          <Button onClick={() => void run(() => edit(formatJson(raw)))}>
            <Braces aria-hidden="true" size={14} />Format
          </Button>
        </div>
        <MemoizedJsonEditor raw={raw} edit={edit} error={sourceInvalid ? error : ''} />
      </div>
      {sourceInvalid && <p id="source-error" role="alert" className="message source-error" data-kind="error">{error}</p>}

      <Disclosure label="Theme tokens" className="source-tokens">
        <p className="quiet mb-3">These overrides are saved in the JSON. To change several together, edit the tokens object.</p>
        <div className="token-grid">
          {themeTokenNames.map(key => (
            <label key={key}>
              <span>{key}</span>
              <input
                aria-label={`${key} color`}
                type="color"
                value={document.tokens?.[key] ?? tokens[theme === 'dark' ? 'dark' : 'light'][key]}
                onChange={event => updateToken(key, event.currentTarget.value)}
              />
            </label>
          ))}
        </div>
      </Disclosure>
    </section>
  );
}
