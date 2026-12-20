// @ts-check
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Blocks, ChevronDown, ChevronLeft, ChevronRight, Copy, RotateCcw } from 'lucide-react';
import { diagramUsesInter } from '../../rendering-engine/diagram.mjs';
import { parsePresentation, renderNormalized } from '../../rendering-engine/index.mjs';
import { errorMessage } from '../../studio/session.mjs';
import { exampleSource } from './catalog.js';
import { Button } from './ui.jsx';
import { interactiveApi } from './useHtmlStudio.js';
import './component-picker.css';

/** @import { LibraryEntry } from './libraryEntries.js' */

/** @param {string} markup */
function cropCompactSvg(markup) {
  // Measure trusted renderer output so compact glyphs and badges retain their native size.
  const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml');
  const svg = /** @type {Element} */ (parsed.documentElement);
  if (!(svg instanceof SVGSVGElement)) return markup;
  const component = svg.querySelector('[data-node]');
  const background = svg.querySelector(':scope > rect');
  if (!(component instanceof SVGGraphicsElement) || !background) return markup;
  background.remove();
  svg.setAttribute('style', 'position:fixed;inset:0 auto auto 0;visibility:hidden;pointer-events:none');
  document.body.append(svg);
  let bounds;
  try {
    // The SVG root measures its children in the slide coordinate system.
    bounds = svg.getBBox();
  } finally {
    svg.remove();
  }
  svg.removeAttribute('style');
  svg.prepend(background);
  const width = Math.max(132, Math.ceil(bounds.width + 48));
  const height = Math.max(84, Math.ceil(bounds.height + 40));
  const x = Math.floor(bounds.x + (bounds.width - width) / 2);
  const y = Math.floor(bounds.y + (bounds.height - height) / 2);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.setAttribute('viewBox', [x, y, width, height].join(' '));
  for (const [name, value] of Object.entries({x, y, width, height})) background.setAttribute(name, String(value));
  return new XMLSerializer().serializeToString(svg);
}

/** @param {{onOpen: (opener: HTMLButtonElement) => void}} props */
export function ComponentPicker({ onOpen }) {
  return (
    <Button aria-haspopup="dialog" onClick={event => onOpen(event.currentTarget)}>
      <Blocks size={15} aria-hidden="true" />Components
    </Button>
  );
}

/** An image document cannot use page fonts, so diagrams carry their own. @param {string} svg */
function withImageFont(svg) {
  if (!diagramUsesInter(svg)) return svg;
  // The authored text specifies a system fallback if the font asset is unavailable.
  return import('../../playground/diagram-font.mjs').then(font => font.withDiagramFont(svg)).catch(() => svg);
}

/** @param {LibraryEntry} entry */
const isCompact = entry => entry.collection === 'components' && (entry.mode === 'json'
  ? ['badge', 'icon', 'arrow'].includes(entry.type)
  : !entry.standalone && entry.family !== 'Layout');

/** @param {{
 *  entry: LibraryEntry, stage?: import('react').Ref<HTMLDivElement>, ready: boolean, error: string,
 *  onRetry: () => void, children: import('react').ReactNode,
 * }} props */
function PreviewStage({ entry, stage, ready, error, onRetry, children }) {
  return (
    <div ref={stage} className="component-preview" data-compact={isCompact(entry) || undefined} role="region"
      aria-label={entry.collection === 'templates' ? 'Template preview' : 'Component preview'}>
      {error ? (
        <div className="component-preview-fallback">
          <img src={entry.thumbnail} alt={entry.title + ' sample'} width={360} height={240} />
          <p role="status">Live preview unavailable. {error}</p>
          <Button onClick={onRetry}><RotateCcw size={15} aria-hidden="true" />Retry preview</Button>
        </div>
      ) : (
        <>
          {!ready && <p className="component-preview-loading" role="status">Loading preview…</p>}
          {children}
        </>
      )}
    </div>
  );
}

/** @typedef {{entry: LibraryEntry, theme: 'light' | 'dark', onBlock?: (json: string) => void, onSlide?: () => void}} PreviewProps */

/** @param {PreviewProps} props */
function HtmlEntryPreview({ entry, theme, onBlock }) {
  const frame = useRef(/** @type {HTMLIFrameElement | null} */ (null));
  const [height, setHeight] = useState(260);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    /** @param {unknown} failure */
    const fail = failure => {
      if (signal.aborted) return;
      setError(errorMessage(failure));
      controller.abort();
    };
    async function load() {
      const element = frame.current;
      const template = entry.collection === 'templates';
      const [components, api] = await Promise.all([
        template ? null : import('../interactive/components.mjs'), interactiveApi(),
      ]);
      if (signal.aborted || !element) return;
      const component = components?.componentDocument(entry.type);
      if (component) onBlock?.(JSON.stringify(component.doc.data.blocks[0], null, 2));
      const doc = !entry.standalone && component
        ? component.doc
        : api.parseHtml(await api.htmlSource(entry.id));
      if (signal.aborted) return;
      await api.mountPreview(element, doc, {
        signal, theme, state: component?.state ?? {}, hideTitle: !template,
        onReady: () => { if (!signal.aborted) setReady(true); },
        onHeight: (/** @type {number} */ value) => { if (!signal.aborted) setHeight(value); },
        onState: () => {},
        onError: fail,
      });
    }
    void load().catch(fail);
    return () => controller.abort();
  }, [entry, theme, attempt, onBlock]);

  return (
    <PreviewStage entry={entry} ready={ready} error={error} onRetry={() => {
      setReady(false);
      setError('');
      setAttempt(attempt + 1);
    }}>
      <iframe ref={frame} title={entry.title + ' preview'} sandbox="allow-scripts"
        height={height} width="100%" style={{ visibility: ready ? 'visible' : 'hidden' }} />
    </PreviewStage>
  );
}

/** @param {PreviewProps} props */
function JsonEntryPreview({ entry, theme, onBlock, onSlide }) {
  const stage = useRef(/** @type {HTMLDivElement | null} */ (null));
  const [deck, setDeck] = useState(/** @type {ReturnType<typeof parsePresentation> | null} */ (null));
  const [slideIndex, setSlideIndex] = useState(0);
  const [stageWidth, setStageWidth] = useState(640);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const compact = isCompact(entry);
  const width = compact ? 320 : stageWidth;
  const slides = deck?.slides ?? [];

  useEffect(() => {
    if (compact || !stage.current) return;
    const observer = new ResizeObserver(([size]) => {
      setStageWidth(Math.min(1440, Math.max(320, Math.floor(size.contentRect.width))));
    });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [compact]);

  useEffect(() => {
    let active = true;
    async function load() {
      const raw = await exampleSource(entry.id);
      if (!active) return;
      const document = parsePresentation(raw);
      if (entry.collection === 'templates') {
        setDeck(document);
      } else {
        onBlock?.(JSON.stringify(JSON.parse(raw).slides[0].root, null, 2));
        setDeck({ ...document, title: '', slides: [{ ...document.slides[0], title: '' }] });
      }
    }
    load().catch(failure => { if (active) setError(errorMessage(failure)); });
    return () => { active = false; };
  }, [entry, attempt, onBlock]);

  useEffect(() => {
    if (!deck) return;
    const current = deck;
    let active = true;
    let url = '';
    async function render() {
      const { svg } = renderNormalized(current, { width, theme, slideIndex });
      const markup = compact ? cropCompactSvg(svg) : await withImageFont(svg);
      if (!active) return;
      url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
      setImage(url);
    }
    render().catch(failure => { if (active) setError(errorMessage(failure)); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [deck, width, theme, slideIndex, compact]);

  /** @param {number} next */
  function showSlide(next) {
    if (next < 0 || next >= slides.length) return;
    setError('');
    setSlideIndex(next);
    onSlide?.();
  }

  return (
    <>
      {slides.length > 1 && (
        <div className="deck-controls" role="group" aria-label="Slide navigation">
          <p><span role="status" aria-label={`Slide ${slideIndex + 1} of ${slides.length}`}>{slideIndex + 1} / {slides.length}</span>{slides[slideIndex].title}</p>
          {/* aria-disabled keeps keyboard focus at the first and last slide. */}
          <Button aria-label="Previous slide" title="Previous slide" aria-disabled={slideIndex === 0}
            onClick={() => showSlide(slideIndex - 1)}><ChevronLeft size={18} aria-hidden="true" /></Button>
          <Button aria-label="Next slide" title="Next slide" aria-disabled={slideIndex === slides.length - 1}
            onClick={() => showSlide(slideIndex + 1)}><ChevronRight size={18} aria-hidden="true" /></Button>
        </div>
      )}
      <PreviewStage entry={entry} stage={stage} ready={Boolean(image)} error={error} onRetry={() => {
        setError('');
        setAttempt(attempt + 1);
      }}>
        {image && <img className="component-svg" src={image}
          alt={entry.title + ' preview' + (slides.length > 1 ? `, slide ${slideIndex + 1} of ${slides.length}` : '')} />}
      </PreviewStage>
    </>
  );
}

/**
 * Live, read-only preview of any library entry. Key it by entry. Only components report their block JSON.
 * @param {{entry: LibraryEntry, dark: boolean, onBlock?: (json: string) => void, onSlide?: () => void}} props
 */
export function EntryPreview({ entry, dark, ...callbacks }) {
  const Live = entry.mode === 'html' ? HtmlEntryPreview : JsonEntryPreview;
  return <Live entry={entry} theme={dark ? 'dark' : 'light'} {...callbacks} />;
}

/** @param {{entry: LibraryEntry, dark: boolean, busy: boolean, onOpen: () => void}} props */
export function ComponentDetail({ entry, dark, busy, onOpen }) {
  const code = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  const disclosure = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  const [json, setJson] = useState('');
  const [notice, setNotice] = useState('');

  async function copy() {
    try {
      await navigator.clipboard.writeText(json);
      setNotice('Block JSON copied.');
    } catch {
      if (disclosure.current) disclosure.current.open = true;
      code.current?.focus();
      code.current?.select();
      setNotice('Clipboard unavailable. Copy the selected JSON.');
    }
  }

  return (
    <div className="component-detail-grid">
      <div className="component-detail-actions">
        <div className="component-detail-buttons">
          <Button variant="primary" disabled={!json || busy} onClick={() => void copy()}><Copy size={16} aria-hidden="true" />Copy block JSON</Button>
          {entry.standalone && (
            <Button aria-disabled={busy} aria-busy={busy} onClick={onOpen}>
              <ArrowUpRight size={16} aria-hidden="true" />{busy ? 'Opening…' : 'Open example in editor'}
            </Button>
          )}
        </div>
        {notice && <p role="status">{notice}</p>}
        {json && (
          <details ref={disclosure} className="block-json">
            <summary>Block JSON<ChevronDown size={15} aria-hidden="true" /></summary>
            <p>{entry.mode === 'html'
              ? 'Paste into the blocks array of an interactive composition.'
              : 'Use as a slide root or a child in a presentation.'}</p>
            <textarea ref={code} value={json} readOnly aria-label="Block JSON" spellCheck={false} rows={11} />
          </details>
        )}
      </div>
      <div className="component-detail-preview">
        <EntryPreview entry={entry} dark={dark} onBlock={setJson} />
        <p className="component-detail-description">{entry.description}</p>
      </div>
    </div>
  );
}
