// The portable shell owns only its static controls. The engine owns presentation SVG.
export const markup = `
<header class="top">
  <div class="brand">
    <div class="mark" aria-hidden="true">V</div>
    <strong>Visual Studio</strong>
  </div>
  <div class="actions">
    <button id="themeToggle">Dark mode</button>
    <button id="restore" disabled>Restore draft</button>
    <button id="reset" disabled>Reset example</button>
  </div>
</header>
<main class="workspace">
  <section class="editor" aria-labelledby="editorHeading">
    <div class="section-head">
      <h1 id="editorHeading">Presentation JSON</h1>
      <span class="chip" id="status" role="status">Loading</span>
    </div>
    <label for="examples">Template / component</label>
    <select id="examples" disabled></select>
    <div class="editor-wrap">
      <pre id="highlight" aria-hidden="true"></pre>
      <textarea id="json" aria-labelledby="editorHeading" spellcheck="false"
        autocapitalize="off" autocomplete="off" wrap="off"></textarea>
    </div>
    <div class="actions">
      <button id="importButton">Import JSON</button>
      <input type="file" id="import" accept="application/json,.json" hidden>
      <button id="exportJson">Export JSON</button>
      <button id="format">Format</button>
    </div>
    <div id="error" role="alert" class="error" hidden></div>
    <p id="editorNotice" class="muted notice" role="status"></p>
    <details>
      <summary>Theme tokens</summary>
      <p class="muted">Save color overrides in the JSON. Colors must meet the contrast requirements.</p>
      <div id="tokenControls"></div>
    </details>
  </section>
  <section class="preview" aria-labelledby="previewHeading">
    <div class="section-head">
      <h2 id="previewHeading">Live SVG preview</h2>
      <span class="chip" id="dimensions">—</span>
    </div>
    <div class="toolbar">
      <label>Width
        <select id="width">
          <option value="360">360 · mobile</option>
          <option value="768">768 · tablet</option>
          <option value="840" selected>840 · default</option>
          <option value="1280">1280 · wide</option>
        </select>
      </label>
      <label>Theme
        <select id="theme">
          <option value="document">Document</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label>Aspect
        <select id="aspect">
          <option value="document">Document</option>
          <option value="auto">Auto</option>
          <option value="16:9">16:9</option>
          <option value="4:3">4:3</option>
          <option value="1:1">1:1</option>
        </select>
      </label>
      <label>Slide <select id="slide" disabled></select></label>
      <label class="checkbox"><input id="compare" type="checkbox">Reference</label>
      <label class="checkbox"><input id="debug" type="checkbox">Inspect</label>
    </div>
    <p id="viewError" class="error view-error" role="alert" hidden></p>
    <div class="preview-grid" id="previewGrid">
      <div class="preview-col">
        <div id="canvas" class="canvas"></div>
      </div>
      <figure class="preview-col" id="referenceCol" hidden>
        <img id="reference" alt="Reference SVG for the selected example">
        <figcaption>Reference · 840px / light</figcaption>
      </figure>
    </div>
    <div class="actions export-actions">
      <button id="exportSvg" class="primary" disabled>Export SVG</button>
      <button id="exportPng" disabled>Export PNG</button>
      <button id="copySvg" disabled>Copy SVG</button>
    </div>
    <p id="notice" class="muted notice" role="status"></p>
    <details><summary>SVG source</summary><pre id="svgSource" class="source"></pre></details>
    <details><summary>Accessible text / data</summary><pre id="transcript" class="source"></pre></details>
    <details id="inspectDetails" hidden>
      <summary>Layout inspection</summary>
      <label class="inspector-control" for="inspectNode">Component to inspect</label>
      <select id="inspectNode"></select>
      <pre id="inspection" class="source" aria-live="polite">Select a component or click the preview.</pre>
    </details>
  </section>
</main>`;
