import {
  createDraftStore, observeDraft, draftSaveWarning, canReplaceDraft, loadDraft, previousKey, storageKey,
  download, exportPng, readImport, fetchJson, fetchText, highlightEditorJson,
} from './shared.mjs';
import {
  createPresentationSession, editDelay, errorMessage, exampleWidth, narrowPreviewQuery, preferredWidth,
  needsCheckList, previewAspects, previewThemes, previewWidths, renderDraft, viewOptionLabel,
} from '../studio/session.mjs';
import { loadDiagramFont, withDiagramFont } from './diagram-font.mjs';
import { diagramArtboard, diagramUsesInter } from '../rendering-engine/diagram.mjs';
import { tokens } from '../rendering-engine/contract.generated.mjs';
import { createCatalog, referenceAssets } from '../studio/catalog.mjs';
import { markup } from './markup.mjs';
import { formatExample, formatJson, setThemeToken, themeTokenNames } from './source.mjs';

const inspectorPrompt = 'Select a component or click the preview.';

export function mountStudio(root, { assetBase = '../' } = {}) {
  root.innerHTML = markup;
  const byId = id => root.querySelector('#' + id);
  const workspace = byId('workspace');
  const showEditor = byId('showEditor');
  const showPreview = byId('showPreview');
  const editor = byId('json');
  const editorWrap = editor.parentElement;
  const highlight = byId('highlight');
  const validationAlert = byId('error');
  const viewAlert = byId('viewError');
  const status = byId('status');
  const notice = byId('notice');
  const editorNotice = byId('editorNotice');
  const draftWarning = byId('draftWarning');
  const exampleError = byId('exampleError');
  draftWarning.textContent = draftSaveWarning;
  const canvas = byId('canvas');
  const artwork = byId('artwork');
  const checkControls = byId('checkControls');
  const catalog = byId('examples');
  const width = byId('width');
  const slide = byId('slide');
  const fileInput = byId('import');
  const restore = byId('restore');
  const recover = document.createElement('button');
  recover.id = 'recoverPrevious';
  recover.textContent = 'Recover previous draft';
  recover.hidden = true;
  restore.before(recover);
  const inspector = byId('inspectNode');
  const inspectDetails = byId('inspectDetails');
  const debug = byId('debug');
  const reference = byId('reference');
  const tokenInputs = new Map();
  const checkButtons = new Map();

  let exampleCatalog;
  let activeExample;
  let renderedReferenceId = '';
  let referenceAssetKey;
  let last;
  let controlsDocument;
  let diagramMode;
  let savedDraft = null;
  let source = { raw: '', persist: false, referenceId: '' };
  let renderTimer;
  let sourceRevision = 0;
  let disposed = false;
  let inspectable = new Map();
  let selectedNode;

  const drafts = createDraftStore(storageKey, previousKey);
  const session = createPresentationSession(raw => {
    const saved = drafts.save(raw);
    draftWarning.hidden = saved;
    if (saved) updateSavedDraft(raw, loadDraft(previousKey));
    return saved;
  });
  const flushDraft = () => session.flushDraft(source);
  const stopDraftObserver = observeDraft(updateSavedDraft, flushDraft);
  const narrowPreview = () => window.matchMedia(narrowPreviewQuery).matches;
  width.append(...previewWidths.map(value => new Option(value + ' px', String(value))));
  width.value = String(preferredWidth(narrowPreview()));
  for (const [id, values] of [['theme', previewThemes], ['aspect', previewAspects]]) {
    byId(id).append(...values.map(value => new Option(viewOptionLabel(value), value)));
  }

  function options() {
    return {
      width: width.value === 'original' ? 'original' : Number(width.value),
      theme: byId('theme').value,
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
    const staleSource = Boolean(sourceError && last);
    viewAlert.classList.toggle('view-warning', staleSource);
    viewAlert.setAttribute('role', staleSource ? 'status' : 'alert');
    viewAlert.textContent = staleSource ? 'Showing the last valid preview.' :
      viewError && last ? viewError + ' Showing the last valid preview.' : viewError;
    viewAlert.hidden = !viewError && !staleSource;
    let nextStatus = 'Valid';
    if (sourceError) nextStatus = 'Invalid source';
    else if (viewError) nextStatus = 'View error';
    if (status.textContent !== nextStatus) status.textContent = nextStatus;
    status.dataset.state = sourceError || viewError ? 'invalid' : 'valid';
  }

  function setExampleError(message = '') {
    exampleError.hidden = !message;
    exampleError.textContent = message;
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
    const key = byId('compare').checked
      ? referenceAssets(exampleCatalog?.get(renderedReferenceId), last?.slideIndex ?? -1)?.svg
      : undefined;
    byId('referenceCol').hidden = !key;
    byId('previewGrid').classList.toggle('compare', Boolean(key));
    if (!key) return;
    if (key === referenceAssetKey) return;
    const url = assetBase === 'embedded:'
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(withDiagramFont(globalThis.__studioAssets[key]))
      : assetBase + key;
    referenceAssetKey = key;
    reference.setAttribute('src', url);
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

  function showWorkspaceView(view) {
    if (workspace.dataset.mobileView === view) return;
    workspace.dataset.mobileView = view;
    showEditor.setAttribute('aria-pressed', String(view === 'editor'));
    showPreview.setAttribute('aria-pressed', String(view === 'preview'));
    const top = root.querySelector('.top').offsetHeight;
    if (window.scrollY > top) window.scrollTo(0, top);
    if (view === 'preview' && debug.checked) refreshInspector();
  }

  function diagramToggles(doc, slideIndex) {
    return diagramMode?.doc === doc && diagramMode.slideIndex === slideIndex
      ? diagramMode.toggled
      : undefined;
  }

  function toggleCheck(id) {
    const toggled = new Set(diagramToggles(last.doc, last.slideIndex));
    if (!toggled.delete(id)) toggled.add(id);
    diagramMode = { doc: last.doc, slideIndex: last.slideIndex, toggled };
    paintPreview(renderDraft(last.doc, { ...last.options, toggled }));
  }

  function refreshChecks(checks = []) {
    const ids = new Set(checks.map(check => check.id));
    for (const [id, button] of checkButtons) {
      if (!ids.has(id)) {
        button.remove();
        checkButtons.delete(id);
      }
    }
    for (const check of checks) {
      let button = checkButtons.get(check.id);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('role', 'checkbox');
        button.addEventListener('click', () => toggleCheck(check.id));
        checkControls.append(button);
        checkButtons.set(check.id, button);
      }
      button.setAttribute('aria-label', check.label);
      button.setAttribute('aria-checked', String(check.checked));
      button.textContent = check.label;
      for (const prop of ['x', 'y', 'width', 'height']) {
        button.style.setProperty('--check-' + prop, check[prop] * 100 + '%');
      }
    }
    checkControls.hidden = debug.checked || checks.length === 0;
    measureChecks();
  }

  function measureChecks() {
    if (checkControls.hidden) return;
    const compact = needsCheckList(last.output.checks, artwork.clientWidth, artwork.clientHeight,
      window.matchMedia('(pointer: coarse)').matches);
    checkControls.className = compact ? 'diagram-check-list' : 'diagram-controls';
  }
  const checkObserver = new ResizeObserver(measureChecks);
  checkObserver.observe(artwork);

  function paintPreview(next) {
    const svgChanged = next.output.svg !== last?.output.svg;
    last = next;
    if (svgChanged) {
      // This is the sole insertion boundary for the engine's validated SVG.
      if (diagramUsesInter(next.output.svg)) void loadDiagramFont();
      artwork.innerHTML = next.output.svg;
      canvas.style.width = next.output.width + 'px';
      byId('svgSource').textContent = next.output.svg;
      byId('dimensions').textContent = next.output.width + ' × ' + next.output.height + ' px';
      if (debug.checked) refreshInspector();
    }
    byId('transcript').textContent = next.transcript;
    refreshChecks(next.output.checks);
    for (const id of ['exportSvg', 'exportPng', 'copySvg']) {
      const button = byId(id);
      if (button.getAttribute('aria-busy') !== 'true') button.disabled = false;
    }
  }

  function updateSavedDraft(raw, previous) {
    savedDraft = raw;
    restore.disabled = raw === null;
    recover.hidden = previous === null;
  }

  function updateDocumentControls(doc, view) {
    if (controlsDocument !== doc) {
      controlsDocument = doc;
      slide.replaceChildren(...doc.slides.map((entry, index) => (
        new Option(entry.title || 'Slide ' + (index + 1), String(index))
      )));
      slide.disabled = doc.slides.length < 2;
    }
    slide.value = String(view.slideIndex);
    const hasArtboard = diagramArtboard(doc.slides[view.slideIndex].root);
    width.querySelector('[value="original"]').hidden = !hasArtboard && view.width !== 'original';
    for (const [key, input] of tokenInputs) {
      input.value = doc.tokens[key] ?? tokens[doc.theme][key];
      input.disabled = false;
    }
  }

  function render() {
    clearTimeout(renderTimer);
    if (disposed) return;
    const result = session.evaluate(source, options(), diagramToggles);
    if (result.sourceInvalid) {
      showOutcome({ sourceError: result.error });
      return;
    }
    updateDocumentControls(result.document, result.view);
    if (result.error) {
      showOutcome({ viewError: result.error });
      return;
    }
    renderedReferenceId = result.referenceId;
    paintPreview(result.last);
    showOutcome();
    updateReference();
  }

  function setRaw(raw, { persist = true, newDocument = false, referenceId = source.referenceId } = {}) {
    sourceRevision++;
    notice.textContent = '';
    editorNotice.textContent = '';
    setExampleError();
    draftWarning.hidden = true;
    if (newDocument) {
      drafts.begin(raw);
      slide.value = '0';
      diagramMode = undefined;
    }
    editor.value = raw;
    source = { raw: editor.value, persist, referenceId };
    catalog.value = referenceId;
    syncHighlight();
    render();
  }

  async function selectExample() {
    const selected = exampleCatalog?.get(catalog.value) ?? activeExample ?? exampleCatalog?.defaultEntry;
    if (!selected) return;
    const revision = ++sourceRevision;
    setExampleError();
    try {
      const isReference = selected.category === 'reference';
      const url = assetBase + selected.source;
      const raw = isReference ? await fetchText(url) : formatExample(await fetchJson(url));
      if (disposed || revision !== sourceRevision) return;
      if (!canReplaceDraft(flushDraft)) {
        catalog.value = source.referenceId;
        return;
      }
      activeExample = selected;
      width.value = String(exampleWidth(options().width, isReference, narrowPreview()));
      setRaw(raw, { persist: false, newDocument: true, referenceId: selected.id });
    } catch (error) {
      if (!disposed && revision === sourceRevision) {
        catalog.value = source.referenceId;
        setExampleError('Could not load ' + selected.title + '. ' + errorMessage(error));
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

  for (const key of themeTokenNames) {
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
    setExampleError();
    draftWarning.hidden = true;
    source = { ...source, raw: editor.value, persist: true };
    catalog.value = source.referenceId;
    syncHighlight();
    clearTimeout(renderTimer);
    renderTimer = setTimeout(render, editDelay);
  }

  editor.addEventListener('input', onEdit);
  editor.addEventListener('scroll', syncScroll);
  showEditor.addEventListener('click', () => showWorkspaceView('editor'));
  showPreview.addEventListener('click', () => showWorkspaceView('preview'));
  catalog.addEventListener('change', () => { void selectExample(); });
  for (const id of ['width', 'theme', 'slide', 'aspect']) byId(id).addEventListener('change', render);
  byId('compare').addEventListener('change', updateReference);
  debug.addEventListener('change', () => {
    canvas.classList.toggle('inspect', debug.checked);
    inspectDetails.hidden = !debug.checked;
    inspectDetails.open = debug.checked;
    refreshInspector();
    refreshChecks(last?.output.checks);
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
      if (!disposed && revision === sourceRevision && canReplaceDraft(flushDraft)) {
        setRaw(raw, { newDocument: true, referenceId: '' });
      }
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

  const runAction = (action, feedback = notice) => async () => {
    feedback.textContent = '';
    try {
      await action();
    } catch (error) {
      if (!disposed) feedback.textContent = error.message;
    }
  };
  byId('exportJson').addEventListener('click', runAction(() => (
    download(editor.value, 'presentation.json', 'application/json')
  ), editorNotice));
  byId('exportSvg').addEventListener('click', runAction(() => (
    download(withDiagramFont(last.output.svg), 'presentation.svg', 'image/svg+xml;charset=utf-8')
  )));
  const pngButton = byId('exportPng');
  pngButton.addEventListener('click', runAction(async () => {
    if (pngButton.getAttribute('aria-busy') === 'true') return;
    const { svg, width, height } = last.output;
    pngButton.setAttribute('aria-busy', 'true');
    pngButton.disabled = true;
    pngButton.textContent = 'Exporting PNG…';
    try {
      await exportPng(withDiagramFont(svg), width, height);
    } finally {
      pngButton.removeAttribute('aria-busy');
      pngButton.disabled = false;
      pngButton.textContent = 'Export PNG';
    }
  }));
  byId('copySvg').addEventListener('click', runAction(async () => {
    try {
      await navigator.clipboard.writeText(withDiagramFont(last.output.svg));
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
  byId('reset').addEventListener('click', () => { void selectExample(); });
  restore.addEventListener('click', () => {
    const raw = savedDraft;
    if (raw !== null && canReplaceDraft(flushDraft)) setRaw(raw, { persist: false, newDocument: true, referenceId: '' });
  });
  recover.addEventListener('click', () => {
    if (!canReplaceDraft(flushDraft)) return;
    // Saving a pending edit can change which draft is the previous one.
    const raw = loadDraft(previousKey);
    if (raw !== null) setRaw(raw, { newDocument: true, referenceId: '' });
  });

  async function initialize() {
    try {
      const templates = await fetchJson(assetBase + 'templates/registry.json');
      if (disposed) return;
      exampleCatalog = createCatalog(templates);
      for (const { label, items } of exampleCatalog.groups) {
        if (!items.length) continue;
        const group = document.createElement('optgroup');
        group.label = label;
        group.append(...items.map(entry => new Option(entry.title, entry.id)));
        catalog.append(group);
      }
      catalog.value = source.referenceId;
      catalog.disabled = false;
      byId('reset').disabled = false;
      if (sourceRevision === 0) await selectExample();
    } catch (error) {
      if (!disposed) {
        setExampleError('Could not load the example catalog. ' + errorMessage(error));
        if (!last) status.textContent = 'Waiting for JSON';
      }
    }
  }
  void initialize();

  return () => {
    disposed = true;
    clearTimeout(renderTimer);
    checkObserver.disconnect();
    stopDraftObserver();
    root.replaceChildren();
  };
}

const studio = document.getElementById('studio');
if (studio) mountStudio(studio, { assetBase: globalThis.__studioAssets ? 'embedded:' : '../' });
