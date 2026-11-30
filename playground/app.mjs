import {
  renderDraft, saveDraft, observeDraft, resetDraft, download, exportPng, readImport, fetchJson, highlightEditorJson,
} from './shared.mjs';
import { tokens, contracts } from '../rendering-engine/contract.generated.mjs';
import { parsePresentation } from '../rendering-engine/index.mjs';
import { markup } from './markup.mjs';
import { formatJson, setThemeToken } from './source.mjs';

const tokenNames = ['canvas', 'surface', 'border', 'text', 'muted', 'success', 'warning', 'danger', 'info'];
const inspectorPrompt = 'Select a component or click the preview.';

export function mountStudio(root, { assetBase = '../' } = {}) {
  root.innerHTML = markup;
  const byId = id => root.querySelector('#' + id);
  const editor = byId('json');
  const editorWrap = editor.parentElement;
  const highlight = byId('highlight');
  const validationAlert = byId('error');
  const viewAlert = byId('viewError');
  const status = byId('status');
  const notice = byId('notice');
  const editorNotice = byId('editorNotice');
  const canvas = byId('canvas');
  const catalog = byId('examples');
  const slide = byId('slide');
  const fileInput = byId('import');
  const restore = byId('restore');
  const inspector = byId('inspectNode');
  const inspectDetails = byId('inspectDetails');
  const debug = byId('debug');
  const reference = byId('reference');
  const tokenInputs = new Map();

  let manifest = [];
  let activeExample;
  let last;
  let controlsDocument;
  let parsedSource;
  let savedDraft = null;
  let needsSave = false;
  let renderTimer;
  let sourceRevision = 0;
  let disposed = false;
  let inspectable = new Map();
  let selectedNode;

  const stopDraftObserver = observeDraft(updateSavedDraft);
  if (window.matchMedia('(max-width: 36rem)').matches) byId('width').value = '360';

  function options() {
    return {
      width: Number(byId('width').value),
      theme: byId('theme').value === 'document' ? undefined : byId('theme').value,
      slideIndex: Number(slide.value),
      aspect: byId('aspect').value,
    };
  }

  function showOutcome({ sourceError = '', viewError = '' } = {}) {
    if (sourceError) {
      editor.setAttribute('aria-invalid', 'true');
      editor.setAttribute('aria-describedby', 'error');
    } else {
      editor.removeAttribute('aria-invalid');
      editor.removeAttribute('aria-describedby');
    }
    validationAlert.textContent = sourceError;
    validationAlert.hidden = !sourceError;
    viewAlert.textContent = viewError && last ? viewError + ' Showing the last valid preview.' : viewError;
    viewAlert.hidden = !viewError;
    let nextStatus = 'Valid';
    if (sourceError) nextStatus = last ? 'Invalid · last valid preview' : 'Invalid source';
    else if (viewError) nextStatus = 'View error';
    if (status.textContent !== nextStatus) status.textContent = nextStatus;
    status.dataset.state = sourceError || viewError ? 'invalid' : 'valid';
  }

  function syncScroll() {
    highlight.scrollTop = editor.scrollTop;
    highlight.scrollLeft = editor.scrollLeft;
  }

  function syncHighlight() {
    const pieces = highlightEditorJson(editor.value);
    editorWrap.classList.toggle('is-plaintext', pieces === null);
    if (pieces === null) {
      highlight.replaceChildren();
    } else {
      const fragment = document.createDocumentFragment();
      for (const [kind, value] of pieces) {
        if (kind === 'plain') {
          fragment.append(value);
        } else {
          const span = document.createElement('span');
          span.className = kind;
          span.textContent = value;
          fragment.append(span);
        }
      }
      highlight.replaceChildren(fragment);
    }
    syncScroll();
  }

  function updateReference() {
    const slideNumber = (last?.slideIndex ?? 0) + 1;
    const show = Boolean(last && activeExample && byId('compare').checked
      && slideNumber <= (activeExample.slides ?? 1));
    byId('referenceCol').hidden = !show;
    byId('previewGrid').classList.toggle('compare', show);
    if (!show) return;

    const key = activeExample.reference.replace('--s1--', '--s' + slideNumber + '--');
    const url = assetBase === 'embedded:'
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(globalThis.__studioAssets[key])
      : assetBase + key;
    if (reference.getAttribute('src') !== url) reference.setAttribute('src', url);
  }

  function showBounds(node) {
    selectedNode?.removeAttribute('data-inspected');
    selectedNode = node;
    inspector.value = node?.dataset.node ?? '';
    const result = byId('inspection');
    if (!node) {
      result.textContent = inspectorPrompt;
      return;
    }
    node.setAttribute('data-inspected', '');
    const { x, y, width, height } = node.getBBox();
    result.textContent = JSON.stringify({
      id: node.dataset.node,
      type: node.dataset.type,
      localBounds: { x, y, width, height },
    }, null, 2);
  }

  function refreshInspector() {
    const previouslySelected = selectedNode?.dataset.node;
    inspectable = new Map();
    if (debug.checked) {
      for (const node of canvas.querySelectorAll('[data-node]')) {
        inspectable.set(node.dataset.node, node);
      }
    }
    inspector.replaceChildren(new Option('Select a component', ''), ...Array.from(
      inspectable, ([id, node]) => new Option(node.dataset.type + ' · ' + id, id),
    ));
    inspector.disabled = inspectable.size === 0;
    showBounds(inspectable.get(previouslySelected));
  }

  function parseSource(raw) {
    if (parsedSource?.raw !== raw) {
      try {
        parsedSource = { raw, doc: parsePresentation(raw) };
      } catch (error) {
        parsedSource = { raw, error };
      }
    }
    if (parsedSource.error) throw parsedSource.error;
    return parsedSource.doc;
  }

  function updateSavedDraft(raw) {
    savedDraft = raw;
    restore.disabled = raw === null;
  }

  function persistDraft(raw) {
    if (!needsSave) return;
    saveDraft(raw);
    updateSavedDraft(raw);
    needsSave = false;
  }

  function flushDraft() {
    if (!needsSave) return;
    const raw = editor.value;
    try {
      parseSource(raw);
      persistDraft(raw);
    } catch {
      // Preserve the last saved source when the pending edit is invalid.
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === 'hidden') flushDraft();
  }

  function updateDocumentControls(doc, view) {
    if (controlsDocument !== doc) {
      controlsDocument = doc;
      slide.replaceChildren(...doc.slides.map((entry, index) => (
        new Option(entry.title || 'Slide ' + (index + 1), String(index))
      )));
      slide.disabled = doc.slides.length < 2;
    }
    view.slideIndex = Math.min(view.slideIndex, doc.slides.length - 1);
    slide.value = String(view.slideIndex);
    const theme = view.theme ?? doc.theme;
    for (const [key, input] of tokenInputs) {
      input.value = doc.tokens[key] ?? tokens[theme][key];
      input.disabled = false;
    }
  }

  function render() {
    clearTimeout(renderTimer);
    if (disposed) return;
    const raw = editor.value;
    let doc;
    try {
      doc = parseSource(raw);
      persistDraft(raw);
    } catch (error) {
      showOutcome({ sourceError: error.message });
      return;
    }

    const view = options();
    updateDocumentControls(doc, view);
    let next;
    try {
      next = renderDraft(doc, view);
    } catch (error) {
      showOutcome({ viewError: error.message });
      return;
    }

    const svgChanged = next.output.svg !== last?.output.svg;
    last = next;
    if (svgChanged) {
      // This is the sole insertion boundary for the engine's validated SVG.
      canvas.innerHTML = next.output.svg;
      canvas.style.width = next.output.width + 'px';
      byId('svgSource').textContent = next.output.svg;
      byId('dimensions').textContent = next.output.width + ' × ' + next.output.height + ' · SVG';
      if (debug.checked) refreshInspector();
    }
    byId('transcript').textContent = next.transcript;
    for (const id of ['exportSvg', 'exportPng', 'copySvg']) byId(id).disabled = false;
    showOutcome();
    updateReference();
  }

  function setRaw(raw, { persist = true, firstSlide = false } = {}) {
    sourceRevision++;
    notice.textContent = '';
    editorNotice.textContent = '';
    needsSave = persist;
    if (firstSlide) slide.value = '0';
    editor.value = raw;
    syncHighlight();
    render();
  }

  async function selectExample({ clearDraft = false } = {}) {
    const selected = manifest.find(entry => entry.id === catalog.value);
    if (!selected) return;
    const revision = ++sourceRevision;
    try {
      const data = await fetchJson(assetBase + selected.source);
      if (disposed || revision !== sourceRevision) return;
      if (clearDraft) {
        resetDraft();
        updateSavedDraft(null);
      }
      activeExample = selected;
      setRaw(JSON.stringify(data, null, 2), { persist: false, firstSlide: true });
    } catch (error) {
      if (!disposed && revision === sourceRevision) {
        editorNotice.textContent = error.message;
        if (!last && !editor.value) status.textContent = 'Waiting for JSON';
      }
    }
  }

  function onTokenChanged(key, value) {
    try {
      setRaw(setThemeToken(editor.value, key, value));
    } catch (error) {
      editorNotice.textContent = error.message;
    }
  }

  for (const key of tokenNames) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'color';
    input.disabled = true;
    input.setAttribute('aria-label', key + ' color');
    input.addEventListener('change', () => onTokenChanged(key, input.value));
    label.append(key, input);
    byId('tokenControls').append(label);
    tokenInputs.set(key, input);
  }

  function onEdit() {
    sourceRevision++;
    notice.textContent = '';
    editorNotice.textContent = '';
    needsSave = true;
    syncHighlight();
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, 160);
  }

  editor.addEventListener('input', onEdit);
  editor.addEventListener('scroll', syncScroll);
  window.addEventListener('pagehide', flushDraft);
  document.addEventListener('visibilitychange', onVisibilityChange);
  catalog.addEventListener('change', () => { void selectExample(); });
  for (const id of ['width', 'theme', 'slide', 'aspect']) byId(id).addEventListener('change', render);
  byId('compare').addEventListener('change', updateReference);
  debug.addEventListener('change', () => {
    canvas.classList.toggle('inspect', debug.checked);
    inspectDetails.hidden = !debug.checked;
    inspectDetails.open = debug.checked;
    refreshInspector();
  });
  inspector.addEventListener('change', () => showBounds(inspectable.get(inspector.value)));
  canvas.addEventListener('click', event => {
    if (!debug.checked || !(event.target instanceof Element)) return;
    const node = event.target.closest('[data-node]');
    if (node) {
      showBounds(node);
      inspectDetails.open = true;
    }
  });

  byId('importButton').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    const revision = ++sourceRevision;
    editorNotice.textContent = '';
    try {
      const raw = await readImport(file);
      if (!disposed && revision === sourceRevision) setRaw(raw, { firstSlide: true });
    } catch (error) {
      if (!disposed && revision === sourceRevision) editorNotice.textContent = error.message;
    }
  });
  byId('format').addEventListener('click', () => {
    try {
      setRaw(formatJson(editor.value));
    } catch (error) {
      editorNotice.textContent = error.message;
    }
  });

  const runAction = action => async () => {
    notice.textContent = '';
    try {
      await action();
    } catch (error) {
      if (!disposed) notice.textContent = error.message;
    }
  };
  byId('exportJson').addEventListener('click', runAction(() => (
    download(editor.value, 'presentation.json', 'application/json')
  )));
  byId('exportSvg').addEventListener('click', runAction(() => (
    download(last.output.svg, 'presentation.svg', 'image/svg+xml')
  )));
  const pngButton = byId('exportPng');
  pngButton.addEventListener('click', runAction(async () => {
    if (pngButton.getAttribute('aria-busy') === 'true') return;
    const { svg, width, height } = last.output;
    pngButton.setAttribute('aria-busy', 'true');
    try {
      await exportPng(svg, width, height);
    } finally {
      pngButton.removeAttribute('aria-busy');
    }
  }));
  byId('copySvg').addEventListener('click', runAction(async () => {
    try {
      await navigator.clipboard.writeText(last.output.svg);
      if (!disposed) notice.textContent = 'SVG copied';
    } catch {
      throw new Error('Clipboard unavailable. Use Export SVG to save a copy.');
    }
  }));

  const themeToggle = byId('themeToggle');
  themeToggle.addEventListener('click', () => {
    const dark = document.documentElement.dataset.theme !== 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    themeToggle.textContent = dark ? 'Light mode' : 'Dark mode';
  });
  byId('reset').addEventListener('click', () => { void selectExample({ clearDraft: true }); });
  restore.addEventListener('click', () => {
    if (savedDraft !== null) setRaw(savedDraft, { persist: false, firstSlide: true });
  });

  async function initialize() {
    try {
      manifest = await fetchJson(assetBase + 'templates/registry.json');
      if (disposed) return;
      const examples = document.createElement('optgroup');
      examples.label = 'Presentations';
      for (const example of manifest) examples.append(new Option(example.title, example.id));
      const components = document.createElement('optgroup');
      components.label = 'Component catalog';
      for (const key of Object.keys(contracts)) {
        const example = {
          id: 'component-' + key,
          source: 'examples/json/component-' + key + '.json',
          reference: 'examples/svg/component-' + key + '--s1--840--light.svg',
        };
        manifest.push(example);
        components.append(new Option(key, example.id));
      }
      catalog.append(examples, components);
      catalog.disabled = false;
      byId('reset').disabled = false;
      if (sourceRevision === 0) await selectExample();
    } catch (error) {
      if (!disposed) {
        editorNotice.textContent = error.message;
        if (!last) status.textContent = 'Waiting for JSON';
      }
    }
  }
  void initialize();

  return () => {
    disposed = true;
    clearTimeout(renderTimer);
    window.removeEventListener('pagehide', flushDraft);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stopDraftObserver();
    root.replaceChildren();
  };
}

const studio = document.getElementById('studio');
if (studio) mountStudio(studio, { assetBase: globalThis.__studioAssets ? 'embedded:' : '../' });
