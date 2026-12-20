// @ts-check
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, ImageDown, Scaling } from 'lucide-react';
import Artboard from './Artboard.jsx';
import { ExportActions, FocusPreview, ViewOptions } from './PreviewTools.jsx';
import { download, exportPng } from '../../playground/shared.mjs';
import { diagramArtboard, diagramUsesInter } from '../../rendering-engine/diagram.mjs';
import { previewAspects, previewThemes, previewWidths, renderDraft, viewOptionLabel } from '../../studio/session.mjs';
import { referenceFor } from './catalog.js';
import { Button, Disclosure } from './ui.jsx';

/** @typedef {ReturnType<typeof import('./useStudio.js').useStudio>} Studio */

/** @param {string} svg */
function exportableSvg(svg) {
  return diagramUsesInter(svg)
    ? import('../../playground/diagram-font.mjs').then(font => font.withDiagramFont(svg))
    : svg;
}

/** @param {{studio: Studio, focused: boolean, toggleFocus: () => void}} props */
export default function Preview({ studio, focused, toggleFocus }) {
  const { view, last, document, error, sourceInvalid, referenceId, run, updateView } = studio;
  const [compare, setCompare] = useState(false);
  const [debug, setDebug] = useState(false);
  const [zoom, setZoom] = useState('fit');
  const [comparisonMode, setComparisonMode] = useState('split');
  const [opacity, setOpacity] = useState(50);
  const [imageSize, setImageSize] = useState(/** @type {{url: string, width: number, height: number} | null} */ (null));
  const [isExporting, setExporting] = useState(false);
  const [checks, setChecks] = useState(/** @type {{ doc: typeof last.doc, slide: number, toggled: Set<string> } | null} */ (null));
  const toggled = checks?.doc === last.doc && checks.slide === last.slideIndex ? checks.toggled : undefined;
  const preview = useMemo(() => toggled?.size ? renderDraft(last.doc, { ...last.options, toggled }) : last, [last, toggled]);
  const output = preview.output;
  const usesInter = useMemo(() => diagramUsesInter(output.svg), [output.svg]);
  useEffect(() => {
    if (usesInter) void import('../../playground/diagram-font.mjs').then(font => font.loadDiagramFont()).catch(() => {
      // The authored text specifies a system fallback if the font asset is unavailable.
    });
  }, [usesInter]);
  const { slides } = document;
  const slideIndex = Math.min(view.slideIndex, slides.length - 1);
  const reference = useMemo(() => compare ? referenceFor(referenceId, last.slideIndex) : undefined, [compare, referenceId, last.slideIndex]);
  const hasArtboard = diagramArtboard(slides[slideIndex].root);
  const canOverlay = Boolean(reference?.screenshot && diagramArtboard(last.doc.slides[last.slideIndex].root) &&
    imageSize?.url === reference.url && imageSize.width > 0 &&
    Math.abs(output.width * imageSize.height / imageSize.width - output.height) < 1);
  const overlay = canOverlay && comparisonMode === 'overlay';

  const loadReference = useCallback(/** @param {HTMLImageElement} image */ image => {
    const url = image.getAttribute('src') ?? '';
    setImageSize(current => current?.url === url ? current : { url, width: image.naturalWidth, height: image.naturalHeight });
  }, []);

  const toggleCheck = useCallback(/** @param {string} id */ id => {
    setChecks(current => {
      const next = new Set(current?.doc === last.doc && current.slide === last.slideIndex ? current.toggled : []);
      if (!next.delete(id)) next.add(id);
      return { doc: last.doc, slide: last.slideIndex, toggled: next };
    });
  }, [last.doc, last.slideIndex]);

  async function savePng() {
    if (!output || isExporting) return;
    setExporting(true);
    try {
      await run(async () => exportPng(await exportableSvg(output.svg), output.width, output.height));
    } finally {
      setExporting(false);
    }
  }

  return (
    <section id="preview-panel" className="preview-panel min-w-0" aria-labelledby="preview-title">
      <div className="preview-toolbar">
        <div className="preview-identification">
          <h2 id="preview-title">Preview</h2>
          <span className="canvas-size">{output.width} × {output.height} px</span>
        </div>
        {slides.length > 1 && (
          <div className="slide-controls" role="group" aria-label="Slide navigation">
            <Button className="preview-icon-button" aria-label="Previous slide" title="Previous slide" disabled={slideIndex === 0}
              onClick={() => updateView({ slideIndex: slideIndex - 1 })}>
              <ChevronLeft size={17} aria-hidden="true" />
            </Button>
            <select id="slide" aria-label="Slide" value={slideIndex} title={slides[slideIndex].title}
              onChange={event => updateView({ slideIndex: +event.currentTarget.value })}>
              {slides.map((slide, index) => (
                <option key={slide.id} value={index}>{slide.title || `Slide ${index + 1}`}</option>
              ))}
            </select>
            <Button className="preview-icon-button" aria-label="Next slide" title="Next slide" disabled={slideIndex >= slides.length - 1}
              onClick={() => updateView({ slideIndex: slideIndex + 1 })}>
              <ChevronRight size={17} aria-hidden="true" />
            </Button>
            <span className="slide-position" aria-label="Slide position">{slideIndex + 1} / {slides.length}</span>
          </div>
        )}
        <div className="preview-toolbar-actions">
          <label className="zoom-field">
            <Scaling size={15} aria-hidden="true" />
            <select aria-label="Canvas zoom" value={zoom} onChange={event => setZoom(event.currentTarget.value)}>
              <option value="fit">Fit width</option>
              <option value="100">100%</option>
              <option value="150">150%</option>
              <option value="200">200%</option>
            </select>
          </label>
          <ViewOptions active={compare || debug}>
            <p className="preview-dimensions quiet">{output.width} × {output.height} px</p>
            <div className="preview-options">
              <label className="field">
                Width
                <select value={view.width} onChange={event => {
                  const value = event.currentTarget.value;
                  updateView({ width: value === 'original' ? value : +value });
                }}>
                  {(hasArtboard || view.width === 'original') && <option value="original">Original</option>}
                  {previewWidths.map(width => <option key={width} value={width}>{width} px</option>)}
                </select>
              </label>
              <label className="field">
                Theme
                <select value={view.theme} onChange={event =>
                  updateView({ theme: previewThemes[event.currentTarget.selectedIndex] })}>
                  {previewThemes.map(theme => <option key={theme} value={theme}>{viewOptionLabel(theme)}</option>)}
                </select>
              </label>
              <label className="field">
                Aspect
                <select value={view.aspect} onChange={event =>
                  updateView({ aspect: previewAspects[event.currentTarget.selectedIndex] })}>
                  {previewAspects.map(aspect => <option key={aspect} value={aspect}>{viewOptionLabel(aspect)}</option>)}
                </select>
              </label>
            </div>
            <div className="preview-option-toggles">
              <label className="toggle"><input type="checkbox" checked={compare} onChange={e => setCompare(e.currentTarget.checked)} />Reference</label>
              <label className="toggle"><input type="checkbox" checked={debug} onChange={e => setDebug(e.currentTarget.checked)} />Inspect</label>
            </div>
            {canOverlay && (
              <label className="field comparison-option">
                Comparison mode
                <select value={comparisonMode} onChange={event => setComparisonMode(event.currentTarget.value)}>
                  <option value="split">Side by side</option>
                  <option value="overlay">Overlay</option>
                </select>
              </label>
            )}
            {overlay && (
              <label className="opacity-control">
                <span>Opacity</span>
                <input type="range" min="0" max="100" value={opacity} aria-label="Reference opacity"
                  aria-valuetext={opacity + '%'} onChange={event => setOpacity(+event.currentTarget.value)} />
                <span className="opacity-value" aria-hidden="true">{opacity}%</span>
              </label>
            )}
          </ViewOptions>
          <FocusPreview focused={focused} toggleFocus={toggleFocus} />
          <ExportActions label="Export SVG" text="Export SVG" compactText="SVG" onExport={() => {
            void run(async () => download(await exportableSvg(output.svg), 'presentation.svg', 'image/svg+xml;charset=utf-8'));
          }}>
            {close => (
              <div className="preview-menu">
                <Button disabled={isExporting} onClick={() => {
                  close();
                  void savePng();
                }}><ImageDown size={15} aria-hidden="true" /><span>{isExporting ? 'Exporting PNG…' : 'Export PNG'}</span><span className="export-tag" aria-hidden="true">Raster</span></Button>
                <Button onClick={() => {
                  close();
                  void run(async () => {
                    if (!navigator.clipboard?.writeText) throw new Error('Clipboard access requires a secure browser context. Use Export SVG to save the file.');
                    return navigator.clipboard.writeText(await exportableSvg(output.svg));
                  }, 'SVG copied.');
                }}><Copy size={15} aria-hidden="true" /><span>Copy SVG</span><span className="export-tag" aria-hidden="true">Clipboard</span></Button>
              </div>
            )}
          </ExportActions>
        </div>
      </div>

      {error && output && (
        <p className="preview-warning" role={sourceInvalid ? undefined : 'alert'}>
          {!sourceInvalid && <>{error}{' '}</>}Showing the last preview that rendered successfully.
        </p>
      )}
      {compare && !reference && <p className="quiet reference-message">This slide has no reference.</p>}
      <Artboard output={output} debug={debug} reference={reference} zoom={zoom} overlay={overlay} opacity={opacity}
        onReferenceLoad={loadReference} onToggle={output.checks?.length ? toggleCheck : undefined} />

      <div className="preview-artifacts">
        <Disclosure label="SVG source">
          <pre className="source" tabIndex={0} aria-label="SVG markup">{output?.svg}</pre>
        </Disclosure>
        <Disclosure label="Accessible text / data">
          <pre className="source" tabIndex={0} aria-label="Presentation transcript">{preview.transcript}</pre>
        </Disclosure>
      </div>
    </section>
  );
}
