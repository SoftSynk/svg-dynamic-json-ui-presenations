// @ts-check
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { Braces, Upload } from 'lucide-react';
import { tokens } from '../../rendering-engine/contract.generated.mjs';
import { download, highlightEditorJson } from '../../playground/shared.mjs';
import { formatJson, setThemeToken } from '../../playground/source.mjs';
import { components, templates } from './catalog.js';
import { Button, Disclosure } from './ui.jsx';

/** @typedef {ReturnType<typeof import('./useStudio.js').useStudio>} Studio */

const colorKeys = /** @type {const} */ ([
  'canvas', 'surface', 'border', 'text', 'muted', 'success', 'warning', 'danger', 'info',
]);

/** @param {HTMLTextAreaElement | null} editor @param {HTMLPreElement | null} overlay */
function syncScroll(editor, overlay) {
  if (!editor || !overlay) return;
  overlay.scrollTop = editor.scrollTop;
  overlay.scrollLeft = editor.scrollLeft;
}

/** @param {{raw: string, edit: Studio['edit'], error: string}} props */
function JsonEditor({ raw, edit, error }) {
  const editor = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  const highlight = useRef(/** @type {HTMLPreElement | null} */ (null));
  const spans = useMemo(() => highlightEditorJson(raw), [raw]);

  const highlighted = spans !== null;
  // A remounted overlay starts at the origin even when the native textarea is scrolled.
  useLayoutEffect(() => syncScroll(editor.current, highlight.current), [highlighted]);

  return (
    <div className="json-editor" data-highlight={highlighted}>
      {spans && (
        <pre ref={highlight} aria-hidden="true">{spans.map(([kind, value], index) =>
          kind === 'plain' ? value : <span key={index} className={`syntax-${kind}`}>{value}</span>,
        )}</pre>
      )}
      <textarea
        ref={editor}
        id="source"
        aria-labelledby="source-title"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'source-error' : undefined}
        autoCapitalize="off"
        autoComplete="off"
        spellCheck={false}
        wrap="off"
        value={raw}
        onChange={event => edit(event.currentTarget.value)}
        onScroll={event => syncScroll(event.currentTarget, highlight.current)}
      />
    </div>
  );
}

const MemoizedJsonEditor = memo(JsonEditor);

/** @param {{studio: Studio}} props */
export default function Editor({ studio }) {
  const { raw, view, document, error, pending, sourceInvalid, templateId, edit, run } = studio;
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null));
  const theme = view.theme === 'document' ? document.theme : view.theme;
  const state = pending ? 'pending' : error ? 'invalid' : 'valid';

  /** @param {(typeof colorKeys)[number]} key @param {string} value */
  function updateToken(key, value) {
    void run(() => edit(setThemeToken(raw, key, value)));
  }

  return (
    <section className="editor-panel min-w-0" aria-labelledby="source-title">
      <div className="panel-heading">
        <h2 id="source-title">Presentation JSON</h2>
        <span className="validation-status" role="status" data-state={state}>
          <span aria-hidden="true" />
          {pending ? 'Checking' : sourceInvalid ? 'Invalid' : error ? 'View error' : 'Valid'}
        </span>
      </div>

      <div className="field mb-3">
        <label htmlFor="examples">Template / component</label>
        <select id="examples" value={templateId} onChange={event => studio.openExample(event.currentTarget.value)}>
          <optgroup label="Presentations">
            {templates.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </optgroup>
          <optgroup label="Components">
            {components.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
          </optgroup>
        </select>
      </div>

      <MemoizedJsonEditor raw={raw} edit={edit} error={sourceInvalid ? error : ''} />
      {sourceInvalid && <p id="source-error" role="alert" className="message" data-kind="error">{error}</p>}

      <div className="editor-actions flex flex-wrap gap-2">
        <Button onClick={() => fileInput.current?.click()}><Upload aria-hidden="true" size={15} />Import JSON</Button>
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
        <Button onClick={() => void run(() => download(raw, 'presentation.json', 'application/json'))}>Export JSON</Button>
        <Button onClick={() => void run(() => edit(formatJson(raw)))}>
          <Braces aria-hidden="true" size={15} />Format
        </Button>
      </div>

      <Disclosure label="Theme tokens">
        <p className="quiet mb-3">These overrides are saved in the JSON. To change several together, edit the tokens object.</p>
        <div className="token-grid">
          {colorKeys.map(key => (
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
