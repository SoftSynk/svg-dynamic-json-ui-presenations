// @ts-check
import { useRef } from 'react';
import { Braces, Download, FileJson, Upload } from 'lucide-react';
import { tokens } from '../../rendering-engine/contract.generated.mjs';
import { download } from '../../playground/shared.mjs';
import { formatJson, setThemeToken, themeTokenNames } from '../../playground/source.mjs';
import { Button, Disclosure } from './ui.jsx';
import { SourceEditor } from './SourceEditor.jsx';

/** @typedef {ReturnType<typeof import('./useStudio.js').useStudio>} Studio */

/** @param {{studio: Studio}} props */
export default function Editor({ studio }) {
  const { raw, document, error, pending, sourceInvalid, edit, run } = studio;
  const fileInput = useRef(/** @type {HTMLInputElement | null} */ (null));
  const state = pending ? 'pending' : error ? 'invalid' : 'valid';

  /** @param {(typeof themeTokenNames)[number]} key @param {string} value */
  function updateToken(key, value) {
    void run(() => edit(setThemeToken(raw, key, value)));
  }

  return (
    <section id="source-panel" className="editor-panel min-w-0" aria-labelledby="source-title">
      <div className="panel-heading source-heading">
        <div className="source-heading-title">
          <FileJson aria-hidden="true" size={17} strokeWidth={1.75} />
          <h2 id="source-title">Presentation JSON</h2>
        </div>
        <span className="validation-status" role="status" data-state={state}>
          {pending ? 'Checking' : sourceInvalid ? 'Invalid' : error ? 'View error' : 'Valid'}
        </span>
      </div>

      <div className="source-frame">
        <div className="source-toolbar" role="group" aria-label="JSON actions">
          <Button aria-label="Import JSON" title="Import JSON" onClick={() => fileInput.current?.click()}><Upload aria-hidden="true" size={14} />Import</Button>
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
          <Button aria-label="Export JSON" title="Download editable JSON" onClick={() => void run(() => download(raw, 'presentation.json', 'application/json'))}>
            <Download aria-hidden="true" size={14} />Export JSON
          </Button>
          <Button className="format-source" title="Format JSON" onClick={() => void run(() => edit(formatJson(raw)))}>
            <Braces aria-hidden="true" size={14} />Format
          </Button>
        </div>
        <SourceEditor raw={raw} edit={edit} error={sourceInvalid ? error : ''} />
      </div>
      {sourceInvalid && <p id="source-error" role="alert" className="message source-error" data-kind="error">{error}</p>}

      <Disclosure label="Theme tokens" className="source-tokens">
        <p className="quiet mb-3">These colors are saved in the JSON. Colors without an override show the document theme’s defaults. If an override fails contrast in another preview theme, set Theme to Default under View.</p>
        <div className="token-grid">
          {themeTokenNames.map(key => (
            <label key={key}>
              <span>{key}</span>
              <input
                aria-label={`${key} color`}
                type="color"
                value={document.tokens?.[key] ?? tokens[document.theme][key]}
                onChange={event => updateToken(key, event.currentTarget.value)}
              />
            </label>
          ))}
        </div>
      </Disclosure>
    </section>
  );
}
