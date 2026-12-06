// The portable shell owns only its static controls. The engine owns presentation SVG.
export const markup = `
<a class="skip-link" href="#workspace">Skip to workspace</a>
<header class="top">
  <div class="topbar-content">
    <div class="brand">
      <span class="mark" aria-hidden="true"></span>
      <h1>Visual Studio</h1>
    </div>
    <div class="example-switcher">
      <select id="examples" aria-label="Template / component" disabled><option value="" disabled hidden>Custom presentation</option></select>
    </div>
    <div class="actions topbar-actions">
      <button id="restore" disabled>Restore draft</button>
      <button id="reset" disabled>Reset example</button>
      <button id="themeToggle">Dark mode</button>
    </div>
  </div>
</header>
<div class="workspace-switcher">
  <div class="view-switch" role="group" aria-label="Workspace view">
    <button id="showPreview" type="button" aria-pressed="true" aria-controls="previewPanel">Preview</button>
    <button id="showEditor" type="button" aria-pressed="false" aria-controls="sourcePanel">Editor</button>
  </div>
</div>
<main class="workspace" id="workspace" tabindex="-1" data-mobile-view="preview">
  <p id="draftWarning" class="error" role="alert" hidden></p>
  <p id="exampleError" class="error example-error" role="alert" hidden></p>
  <section class="editor" id="sourcePanel" aria-labelledby="editorHeading">
    <div class="section-head">
      <h2 id="editorHeading">Presentation JSON</h2>
      <span class="chip" id="status" role="status">Loading</span>
    </div>
    <div class="editor-frame">
      <div class="actions source-actions">
        <button id="importButton">Import JSON</button>
        <input type="file" id="import" accept="application/json,.json" hidden>
        <button id="exportJson">Export JSON</button>
        <button id="format">Format</button>
      </div>
      <div class="editor-wrap">
        <pre id="highlight" aria-hidden="true"></pre>
        <textarea id="json" aria-labelledby="editorHeading" spellcheck="false"
          autocapitalize="off" autocomplete="off" wrap="off"></textarea>
      </div>
    </div>
    <div id="error" role="alert" class="error" hidden></div>
    <p id="editorNotice" class="muted notice" role="status"></p>
    <details>
      <summary>Theme tokens</summary>
      <div id="tokenControls"></div>
    </details>
  </section>
  <section class="preview" id="previewPanel" aria-labelledby="previewHeading">
    <div class="section-head preview-heading">
      <div class="preview-identification">
        <h2 id="previewHeading">Preview</h2>
        <span class="canvas-size" id="dimensions">—</span>
      </div>
      <div class="actions export-actions">
        <button id="exportSvg" class="primary" disabled>Export SVG</button>
        <button id="exportPng" disabled>Export PNG</button>
        <button id="copySvg" disabled>Copy SVG</button>
      </div>
    </div>
    <div class="toolbar">
      <div class="view-fields">
        <label class="field-label slide-field">Slide <select id="slide" disabled></select></label>
        <label class="field-label">Width
          <select id="width">
            <option value="original" hidden>Original</option>
          </select>
        </label>
        <label class="field-label">Theme
          <select id="theme"></select>
        </label>
        <label class="field-label">Aspect
          <select id="aspect"></select>
        </label>
      </div>
    </div>
    <p id="viewError" class="error view-error" role="alert" hidden></p>
    <p id="notice" class="muted notice" role="status"></p>
    <div class="preview-stage">
      <div class="view-options">
        <label class="checkbox"><input id="compare" type="checkbox">Reference</label>
        <label class="checkbox"><input id="debug" type="checkbox">Inspect</label>
      </div>
      <div class="preview-grid" id="previewGrid">
        <figure class="preview-col">
          <figcaption class="rendered-label">Rendered SVG</figcaption>
          <div id="canvas" class="canvas">
            <div class="canvas-art">
              <div id="artwork" class="artwork"></div>
              <div id="checkControls" class="diagram-controls" role="group" aria-label="Slide controls" hidden></div>
            </div>
          </div>
        </figure>
        <figure class="preview-col" id="referenceCol" hidden>
          <figcaption>Reference · 840 px / light</figcaption>
          <img id="reference" alt="Reference SVG for the selected example">
        </figure>
      </div>
    </div>
    <div class="preview-details">
      <details><summary>SVG source</summary><pre id="svgSource" class="source"></pre></details>
      <details><summary>Accessible text / data</summary><pre id="transcript" class="source"></pre></details>
      <details id="inspectDetails" hidden>
        <summary>Layout inspection</summary>
        <label class="inspector-control" for="inspectNode">Component to inspect</label>
        <select id="inspectNode"></select>
        <pre id="inspection" class="source" aria-live="polite">Select a component or click the preview.</pre>
      </details>
    </div>
  </section>
</main>`;
