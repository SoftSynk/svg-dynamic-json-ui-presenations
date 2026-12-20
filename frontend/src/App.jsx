// @ts-check
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowRightLeft, Braces, CodeXml, History, Moon, PanelTop, RotateCcw, Sun, Undo2 } from 'lucide-react';
import { download } from '../../playground/shared.mjs';
import { errorMessage } from '../../studio/session.mjs';
import { htmlEntries } from '../interactive/catalog.mjs';
import Editor from './Editor.jsx';
import { HtmlEditor, HtmlPreview } from './HtmlWorkspace.jsx';
import Library from './Library.jsx';
import LibraryHome from './LibraryHome.jsx';
import Preview from './Preview.jsx';
import { Button } from './ui.jsx';
import { useStudio } from './useStudio.js';
import { htmlDefault, interactiveApi, useHtmlStudio } from './useHtmlStudio.js';

/** @typedef {'json'|'html'} Mode */
/** @typedef {{destination: Mode, message: string, download: () => void, finish: (confirmed: boolean) => void}} Confirmation */

const interfaceThemeKey = 'visual-studio-interface-theme';
const editorParams = ['mode', 'example', 'slide'];
const libraryScopes = ['json', 'html', 'json-components', 'json-templates', 'html-components', 'html-templates'];

function initialTheme() {
  try {
    const saved = localStorage.getItem(interfaceThemeKey);
    if (saved === 'light' || saved === 'dark') return saved === 'dark';
  } catch { /* File or private browser contexts can restrict preferences. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** @typedef {ReturnType<typeof locationTarget>} Target */
function locationTarget(href = window.location.href) {
  const url = new URL(href);
  const mode = url.searchParams.get('mode');
  const scope = url.hash.slice(1);
  return {
    home: mode !== 'json' && mode !== 'html' && !url.searchParams.has('example') && !url.searchParams.has('slide'),
    scope: libraryScopes.includes(scope) ? scope : 'all',
    mode: /** @type {Mode} */ (mode === 'html' ? 'html' : 'json'),
    id: url.searchParams.get('example') ?? '',
    slideIndex: Math.max(0, (Number(url.searchParams.get('slide')) || 1) - 1),
    href: url.href,
  };
}

/** The current address without an editor route or fragment. */
function baseUrl() {
  const url = new URL(window.location.href);
  for (const name of editorParams) url.searchParams.delete(name);
  url.hash = '';
  return url;
}

/** @param {Mode} mode @param {string} [id] */
function editorHref(mode, id = '') {
  const url = baseUrl();
  if (mode === 'html' || !id) url.searchParams.set('mode', mode);
  if (id) url.searchParams.set('example', id);
  return url.href;
}

/** @param {string} scope */
function homeHref(scope) {
  const url = baseUrl();
  if (scope !== 'all') url.hash = scope;
  return url.href;
}

/** @param {string} id @param {number} [slideIndex] */
const exampleKey = (id, slideIndex = 0) => id && id + ':' + slideIndex;

/** @param {{example: Awaited<ReturnType<typeof import('./catalog.js').initialExample>>}} props */
export default function App({ example }) {
  const [initial] = useState(locationTarget);
  const [home, setHome] = useState(initial.home);
  const [scope, setScope] = useState(initial.scope);
  // Keep the reader's place across editor visits without storing their search on disk.
  const [browsing, setBrowsing] = useState({ query: '', category: '', list: false });
  const shownHome = useRef(home);
  const root = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [mode, setMode] = useState(initial.mode);
  const activeMode = useRef(mode);
  const route = useRef(initial.href);
  const editorRoute = useRef(initial.home ? '' : initial.href);
  // The example address each workspace answers to. Returning to it keeps the buffer, including any edits.
  const loaded = useRef({ json: initial.mode === 'json' ? exampleKey(initial.id, initial.slideIndex) : '', html: '' });
  const navigation = useRef(0);
  const [dark, setDark] = useState(initialTheme);
  const [jsonPane, setJsonPane] = useState('preview');
  const [htmlPane, setHtmlPane] = useState('preview');
  const [jsonFocus, setJsonFocus] = useState(false);
  const [htmlFocus, setHtmlFocus] = useState(false);
  const [routeError, setRouteError] = useState('');
  const [noticeMode, setNoticeMode] = useState(/** @type {Mode | null} */ (null));
  const [confirmation, setConfirmation] = useState(/** @type {Confirmation | null} */ (null));
  const activeConfirmation = useRef(confirmation);
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const dialogCancel = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const initialized = useRef(false);
  const library = useRef(/** @type {import('./Library.jsx').LibraryControls | null} */ (null));

  const json = useStudio(example);
  const html = useHtmlStudio(raw => confirmDraft('html', raw));
  const interactive = mode === 'html';
  const studio = interactive ? html : json;
  const notice = (noticeMode === 'html' ? html.notice : noticeMode === 'json' ? json.notice : null) ?? studio.notice;
  const recoverLabel = studio.recovery === 'previous' ? 'Recover previous draft' : 'Recover unfinished edit';
  const pane = interactive ? htmlPane : jsonPane;
  const focused = interactive ? htmlFocus : jsonFocus;
  const setPane = interactive ? setHtmlPane : setJsonPane;
  const setFocus = interactive ? setHtmlFocus : setJsonFocus;
  const companion = htmlEntries.find(entry => entry.companion === json.companionId);
  const [companionOffer, setCompanionOffer] = useState(false);
  const [companionWorking, setCompanionWorking] = useState(false);
  const companionLabel = !companionOffer ? 'Open HTML companion'
    : companion?.id === htmlDefault ? 'Open dated sample' : 'Open companion sample';

  const closeConfirmation = useCallback(/** @param {boolean} confirmed @param {boolean} [save] */ (confirmed, save = false) => {
    const pending = activeConfirmation.current;
    if (!pending) return;
    activeConfirmation.current = null;
    setConfirmation(null);
    dialog.current?.close();
    pending.finish(confirmed);
    if (save) pending.download();
  }, []);

  /** @param {Mode} destination @param {string} raw */
  function confirmDraft(destination, raw) {
    closeConfirmation(false);
    return new Promise(/** @type {(resolve: (confirmed: boolean) => void) => void} */ (resolve => {
      const type = destination === 'html' ? 'HTML' : 'JSON';
      const pending = {
        destination,
        message: 'The ' + type + ' workspace has an edited draft. Download a copy or replace the draft.',
        download: () => download(raw, destination === 'html' ? 'interactive-source.html.txt' : 'presentation.json',
          destination === 'html' ? 'text/plain;charset=utf-8' : 'application/json'),
        finish: resolve,
      };
      activeConfirmation.current = pending;
      setConfirmation(pending);
    }));
  }

  function beginNavigation() {
    closeConfirmation(false);
    setRouteError('');
    setNoticeMode(null);
    return ++navigation.current;
  }

  useEffect(() => {
    if (!confirmation) return;
    if (confirmation.destination === 'html' && !html.loading) {
      closeConfirmation(false);
    } else if (!dialog.current?.open) {
      dialog.current?.showModal();
      dialogCancel.current?.focus();
    }
  }, [closeConfirmation, confirmation, html.loading]);

  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  useLayoutEffect(() => {
    if (shownHome.current === home) return;
    shownHome.current = home;
    window.scrollTo(0, 0);
    // The control that changed the page is gone, so continue from the new page's content.
    root.current?.querySelector('main')?.focus({ preventScroll: true });
  }, [home]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    try { localStorage.setItem(interfaceThemeKey, next ? 'dark' : 'light'); } catch { /* Optional preference. */ }
  }

  function recoverDraft() {
    studio.recover();
    setPane('source');
    setFocus(false);
  }

  /** @param {Mode} target */
  function activate(target) {
    if (activeMode.current === target) return;
    if (target === 'html') json.suspend();
    else html.suspend();
    activeMode.current = target;
    setMode(target);
    setCompanionOffer(false);
  }

  /** @param {string} href */
  function writeHref(href) {
    if (href !== route.current) history.pushState(null, '', href);
    route.current = href;
  }

  /** @param {Mode} target @param {string} [id] */
  function writeRoute(target, id) {
    const href = editorHref(target, id);
    writeHref(href);
    editorRoute.current = href;
  }

  /** @param {Mode} target @param {string} id @param {number} [slideIndex] */
  async function openExample(target, id, slideIndex) {
    const success = await (target === 'html' ? html.openExample(id) : json.openExample(id, slideIndex));
    if (success) loaded.current[target] = exampleKey(id, slideIndex);
    return success;
  }

  /** Save pending edits and cancel pending loads, so neither changes a buffer behind another page. */
  function settleStudios() {
    json.suspend();
    html.suspend();
  }

  /** @param {Mode} target @param {string} id */
  async function pick(target, id) {
    const request = beginNavigation();
    setCompanionOffer(false);
    const success = await openExample(target, id);
    if (request !== navigation.current) return false;
    if (success) {
      activate(target);
      setHome(false);
      writeRoute(target, id);
    } else if (!home && activeMode.current !== target) { // The library preview reports its own failure.
      setRouteError('The selected template did not open.');
    }
    return success;
  }

  /** Show an address, loading its example only when the workspace holds a different one. @param {Target} target */
  async function showLocation(target) {
    const request = beginNavigation();
    if (target.home) {
      settleStudios();
      if (target.scope !== scope) setBrowsing(previous => ({ ...previous, category: '' }));
      setScope(target.scope);
      setHome(true);
      return true;
    }
    if (target.id && loaded.current[target.mode] !== exampleKey(target.id, target.slideIndex)) {
      const success = await openExample(target.mode, target.id, target.slideIndex);
      if (request !== navigation.current) return null;
      if (!success) {
        if (home || activeMode.current !== target.mode) setRouteError('The selected template did not open.');
        return false;
      }
    } else {
      settleStudios();
      if (target.mode === 'html') void html.initialize();
    }
    activate(target.mode);
    setHome(false);
    editorRoute.current = target.href;
    return true;
  }

  /** @param {string} href */
  async function navigate(href) {
    if (await showLocation(locationTarget(href))) writeHref(href);
  }

  /** @param {Mode} target */
  function switchMode(target) {
    if (activeMode.current === target) return;
    beginNavigation();
    activate(target);
    writeRoute(target);
    if (target === 'html') void html.initialize();
  }

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    if (initial.home || initial.mode !== 'html') return;
    if (initial.id && htmlEntries.some(entry => entry.id === initial.id)) void openExample('html', initial.id, initial.slideIndex);
    else {
      if (initial.id) setRouteError('Unknown interactive template.');
      loaded.current.html = exampleKey(initial.id, initial.slideIndex);
      void html.initialize();
    }
  });

  useEffect(() => {
    async function restoreLocation() {
      const target = locationTarget();
      const shown = await showLocation(target);
      if (shown) route.current = target.href;
      else if (shown === false) history.replaceState(null, '', route.current);
    }
    window.addEventListener('popstate', restoreLocation);
    return () => window.removeEventListener('popstate', restoreLocation);
  });

  /** @param {boolean} useSample */
  async function openCompanion(useSample) {
    if (!companion || companionWorking) return;
    const request = beginNavigation();
    const from = json.companionId;
    const raw = json.raw;
    setCompanionWorking(true);
    try {
      let source;
      try {
        const api = await interactiveApi();
        source = useSample ? await api.htmlSource(companion.id) : await api.companionHtml(from, raw);
      } catch (failure) {
        if (request !== navigation.current) return;
        setRouteError(errorMessage(failure));
        if (!useSample) setCompanionOffer(true);
        return;
      }
      if (request !== navigation.current) return;
      setNoticeMode('html');
      const success = await html.openCompanion(async () => source);
      if (success && request === navigation.current) {
        loaded.current.html = '';
        activate('html');
        writeRoute('html');
      }
    } finally {
      setCompanionWorking(false);
    }
  }

  async function openSnapshot() {
    const request = beginNavigation();
    try {
      const raw = html.snapshot();
      setNoticeMode('json');
      const success = await json.openSnapshot(raw, source => confirmDraft('json', source));
      if (request !== navigation.current) return;
      if (success) {
        loaded.current.json = '';
        activate('json');
        setJsonPane('preview');
        writeRoute('json');
      }
    } catch (failure) {
      setRouteError(errorMessage(failure));
    }
  }

  return (
    <div className="studio" ref={root} data-theme={dark ? 'dark' : 'light'}>
      {home ? (
        <>
          {routeError && <p className="workspace-notice message" role="alert" data-kind="error">{routeError}</p>}
          <LibraryHome scope={scope} onScope={next => void navigate(homeHref(next))}
            browsing={browsing} onBrowse={setBrowsing}
            onEditor={() => void navigate(editorRoute.current.split('#')[0] || editorHref(scope.startsWith('html') ? 'html' : 'json'))}
            onPick={pick} dark={dark} toggleTheme={toggleTheme} />
        </>
      ) : (
        <>
          <a className="skip-link" href="#workspace">Skip to workspace</a>
          <header className="topbar">
            <div className="topbar-content">
              <div className="topbar-start">
                <div className="brand">
                  <Button className="home-button" aria-label="Library home" title="Library home"
                    onClick={() => void navigate(homeHref(scope))}>
                    <img className="brand-mark" alt="" width={32} height={32} src={import.meta.env.BASE_URL + 'studio.svg'} />
                  </Button>
                  <h1>Visual Studio</h1>
                </div>
                <Library controls={library} onPick={pick} current={studio.templateId} mode={mode} dark={dark} />
              </div>
              <div className="mode-switch" role="group" aria-label="Workspace format">
                <Button aria-label="Presentation JSON" aria-pressed={!interactive} onClick={() => switchMode('json')}>
                  <Braces size={15} aria-hidden="true" />Presentation
                </Button>
                <Button aria-label="Interactive HTML" aria-pressed={interactive} onClick={() => switchMode('html')}>
                  <CodeXml size={15} aria-hidden="true" />Interactive
                </Button>
              </div>
              <div className="topbar-end">
                {!interactive && companion && (
                  <Button className="companion-button" data-offer={companionOffer} aria-label={companionLabel}
                    disabled={companionWorking} title={companionLabel + '. ' + companion.transfer}
                    onClick={() => void openCompanion(companionOffer)}>
                    <ArrowRightLeft size={15} aria-hidden="true" /><span>{companionLabel}</span>
                  </Button>
                )}
                <div className="topbar-actions">
                  {studio.recovery && (
                    <Button aria-label={recoverLabel} title={recoverLabel} onClick={recoverDraft}>
                      <History size={17} strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  )}
                  <Button aria-label="Restore draft" title="Restore draft" onClick={studio.restore} disabled={!studio.canRestore}>
                    <Undo2 size={17} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button aria-label="Reset example" title="Reset example" onClick={studio.reset}>
                    <RotateCcw size={16} strokeWidth={1.75} aria-hidden="true" />
                  </Button>
                  <Button aria-label={dark ? 'Light interface' : 'Dark interface'}
                    title={dark ? 'Light interface' : 'Dark interface'} onClick={toggleTheme}>
                    {dark ? <Sun size={17} strokeWidth={1.75} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.75} aria-hidden="true" />}
                  </Button>
                </div>
              </div>
            </div>
          </header>
          <main id="workspace" className="workspace" tabIndex={-1} data-pane={pane} data-focus={focused}>
            <div className="pane-switch" role="group" aria-label="Studio workspace">
              <Button aria-pressed={pane === 'preview'} aria-controls={interactive ? 'html-preview-panel' : 'preview-panel'} onClick={() => setPane('preview')}>
                <PanelTop size={16} aria-hidden="true" />Preview
              </Button>
              <Button aria-pressed={pane === 'source'} aria-controls={interactive ? 'html-source-panel' : 'source-panel'} onClick={() => setPane('source')}>
                <Braces size={16} aria-hidden="true" />Source
              </Button>
            </div>
            {(routeError || studio.draftWarning) && (
              <p className="workspace-notice message" role="alert" data-kind="error">{routeError || studio.draftWarning}</p>
            )}
            {notice && (
              <p className="workspace-notice message" role={notice.kind === 'error' ? 'alert' : 'status'}
                data-kind={notice.kind}>{notice.message}</p>
            )}
            <div className="mode-panels" hidden={interactive}>
              <Editor studio={json} />
              <Preview studio={json} focused={jsonFocus} toggleFocus={() => setJsonFocus(current => !current)} />
            </div>
            <div className="mode-panels" hidden={!interactive}>
              <HtmlEditor studio={html} showPreview={() => setHtmlPane('preview')}
                openComponents={opener => library.current?.openComponents(opener)} />
              {interactive && <HtmlPreview studio={html} dark={dark} focused={htmlFocus}
                toggleFocus={() => setHtmlFocus(current => !current)} onSnapshot={() => void openSnapshot()} />}
            </div>
          </main>
        </>
      )}
      <dialog className="studio-confirm" ref={dialog} aria-labelledby="replace-title" onCancel={event => {
        event.preventDefault();
        closeConfirmation(false);
      }}>
        <h2 id="replace-title">Replace draft?</h2>
        <p>{confirmation?.message}</p>
        <div className="confirm-actions">
          <button ref={dialogCancel} type="button" className="studio-button" onClick={() => closeConfirmation(false)}>Cancel</button>
          <Button onClick={() => closeConfirmation(false, true)}>Download current copy</Button>
          <Button variant="primary" onClick={() => closeConfirmation(true)}>Replace</Button>
        </div>
      </dialog>
    </div>
  );
}
