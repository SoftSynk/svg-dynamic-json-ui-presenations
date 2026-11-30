// @ts-check
import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download } from 'lucide-react';
import { download, exportPng } from '../../playground/shared.mjs';
import { referenceFor } from './catalog.js';
import { previewAspects, previewThemes, previewWidths } from './useStudio.js';
import { Button, Disclosure } from './ui.jsx';

/** @typedef {ReturnType<typeof import('./useStudio.js').useStudio>} Studio */
/** @typedef {NonNullable<Studio['last']>['output']} Output */
/** @typedef {SVGGElement & { dataset: DOMStringMap }} RenderedNode */

/** @param {RenderedNode} node */
function nodeDetails(node) {
  const canvasTransform = node.ownerSVGElement?.getScreenCTM();
  const nodeTransform = node.getScreenCTM();
  if (!canvasTransform || !nodeTransform) return null;
  const transform = canvasTransform.inverse().multiply(nodeTransform);
  const box = node.getBBox();
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(transform));
  const horizontal = corners.map(point => point.x);
  const vertical = corners.map(point => point.y);
  const left = Math.min(...horizontal);
  const top = Math.min(...vertical);
  /** @param {number} value */
  const round = value => Math.round(value * 100) / 100;
  return {
    id: node.dataset.node,
    type: node.dataset.type,
    bounds: {
      x: round(left),
      y: round(top),
      width: round(Math.max(...horizontal) - left),
      height: round(Math.max(...vertical) - top),
    },
  };
}

/** @param {{output: Output, debug: boolean, reference: string | undefined}} props */
function Canvas({ output, debug, reference }) {
  const canvas = useRef(/** @type {HTMLDivElement | null} */ (null));
  const nodes = useRef(/** @type {Map<string, RenderedNode>} */ (new Map()));
  const [options, setOptions] = useState(/** @type {{ id: string, type: string }[]} */ ([]));
  const [detail, setDetail] = useState(/** @type {ReturnType<typeof nodeDetails> | null} */ (null));
  const markup = useMemo(() => ({ __html: output.svg }), [output.svg]);

  useLayoutEffect(() => {
    nodes.current.clear();
    if (debug && canvas.current) {
      for (const node of canvas.current.querySelectorAll('[data-node]')) {
        const group = /** @type {RenderedNode} */ (node);
        if (group.dataset.node) nodes.current.set(group.dataset.node, group);
      }
    }
    setOptions(Array.from(nodes.current, ([id, node]) => ({ id, type: node.dataset.type ?? '' })));
    setDetail(null);
  }, [output.svg, debug]);

  /** @param {string} id */
  function selectNode(id) {
    const node = nodes.current.get(id);
    setDetail(node ? nodeDetails(node) : null);
  }

  return (
    <>
      <div className="preview-stage" data-comparison={Boolean(reference)}>
        <figure className="preview-column">
          {reference && <figcaption>Rendered SVG</figcaption>}
          <div
            ref={canvas}
            className="canvas"
            data-inspecting={debug}
            style={{ width: output.width }}
            onClick={event => {
              if (!debug || !(event.target instanceof Element)) return;
              const node = /** @type {RenderedNode | null} */ (event.target.closest('[data-node]'));
              if (node?.dataset.node) selectNode(node.dataset.node);
            }}
            // The validated, allowlisted SVG serializer is the sole markup source.
            dangerouslySetInnerHTML={markup}
          />
        </figure>
        {reference && (
          <figure className="preview-column">
            <figcaption>Reference · 840 px / light</figcaption>
            <img className="reference-image" src={reference} alt="Original reference SVG for this example and slide" />
          </figure>
        )}
      </div>
      {debug && (
        <section className="inspection" aria-labelledby="inspection-title">
          <h3 id="inspection-title">Layout inspection</h3>
          <div className="field">
            <label htmlFor="inspect-node">Inspect node</label>
            <select id="inspect-node" value={detail?.id ?? ''} onChange={event => selectNode(event.currentTarget.value)}>
              <option value="">Choose a node</option>
              {options.map(({ id, type }) => (
                <option key={id} value={id}>{type} · {id}</option>
              ))}
            </select>
          </div>
          <pre className="source" aria-live="polite">{detail ? JSON.stringify(detail, null, 2) : 'Choose a node or click it in the preview.'}</pre>
        </section>
      )}
    </>
  );
}

const MemoizedCanvas = memo(Canvas);

/** @param {{studio: Studio}} props */
export default function Preview({ studio }) {
  const { view, last, document, error, sourceInvalid, templateId, run, updateView } = studio;
  const [compare, setCompare] = useState(false);
  const [debug, setDebug] = useState(false);
  const [isExporting, setExporting] = useState(false);
  const output = last?.output;
  const { slides } = document;
  const slideIndex = Math.min(view.slideIndex, slides.length - 1);
  const reference = compare ? referenceFor(templateId, last.slideIndex) : undefined;

  async function savePng() {
    if (!output || isExporting) return;
    setExporting(true);
    try {
      await run(() => exportPng(output.svg, output.width, output.height));
    } finally {
      setExporting(false);
    }
  }

  return (
    <section className="preview-panel min-w-0" aria-labelledby="preview-title">
      <div className="panel-heading">
        <h2 id="preview-title">Live SVG preview</h2>
        {output && <span className="canvas-size">{output.width} × {output.height} px</span>}
      </div>

      <div className="preview-toolbar">
        <div className="view-fields">
          <label className="field">
            Width
            <select value={view.width} onChange={event => updateView({ width: +event.currentTarget.value })}>
              {previewWidths.map(width => <option key={width} value={width}>{width} px</option>)}
            </select>
          </label>
          <label className="field">
            Theme
            <select value={view.theme} onChange={event =>
              updateView({ theme: previewThemes[event.currentTarget.selectedIndex] })}>
              {previewThemes.map(theme => <option key={theme} value={theme}>
                {theme === 'document' ? 'Default' : theme === 'light' ? 'Light' : 'Dark'}
              </option>)}
            </select>
          </label>
          <label className="field">
            Aspect
            <select value={view.aspect} onChange={event =>
              updateView({ aspect: previewAspects[event.currentTarget.selectedIndex] })}>
              {previewAspects.map(aspect => <option key={aspect} value={aspect}>
                {aspect === 'document' ? 'Default' : aspect === 'auto' ? 'Auto' : aspect}
              </option>)}
            </select>
          </label>
          <div className="field slide-field">
            <label htmlFor="slide">Slide</label>
            <div className="slide-controls">
              <Button aria-label="Previous slide" disabled={slideIndex === 0}
                onClick={() => updateView({ slideIndex: slideIndex - 1 })}>
                <ChevronLeft size={17} aria-hidden="true" />
              </Button>
              <select id="slide" value={slideIndex}
                onChange={event => updateView({ slideIndex: +event.currentTarget.value })}>
                {slides.map((slide, index) => (
                  <option key={slide.id} value={index}>{slide.title || `Slide ${index + 1}`}</option>
                ))}
              </select>
              <Button aria-label="Next slide" disabled={slideIndex >= slides.length - 1}
                onClick={() => updateView({ slideIndex: slideIndex + 1 })}>
                <ChevronRight size={17} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <label className="toggle"><input type="checkbox" checked={compare} onChange={e => setCompare(e.currentTarget.checked)} />Reference</label>
          <label className="toggle"><input type="checkbox" checked={debug} onChange={e => setDebug(e.currentTarget.checked)} />Inspect</label>
        </div>
      </div>

      <div className="export-actions flex flex-wrap gap-2">
        <Button variant="primary" disabled={!output} onClick={() => {
          if (output) void run(() => download(output.svg, 'presentation.svg', 'image/svg+xml;charset=utf-8'));
        }}><Download size={15} aria-hidden="true" />Export SVG</Button>
        <Button disabled={!output || isExporting} onClick={() => void savePng()}>{isExporting ? 'Exporting PNG…' : 'Export PNG'}</Button>
        <Button disabled={!output} onClick={() => {
          if (!output) return;
          void run(() => {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access requires a secure browser context. Use Export SVG to save the file.');
            return navigator.clipboard.writeText(output.svg);
          }, 'SVG copied.');
        }}><Copy size={15} aria-hidden="true" />Copy SVG</Button>
      </div>

      {error && output && (
        <p className="preview-warning" role={sourceInvalid ? undefined : 'alert'}>
          {!sourceInvalid && <>{error}{' '}</>}Showing the last preview that rendered successfully.
        </p>
      )}
      {compare && !reference && <p className="quiet mb-3">The selected example has no reference for this slide.</p>}
      {output && <MemoizedCanvas output={output} debug={debug} reference={reference} />}

      <Disclosure label="SVG source">
        <pre className="source" tabIndex={0} aria-label="SVG markup">{output?.svg}</pre>
      </Disclosure>
      <Disclosure label="Accessible text / data">
        <pre className="source" tabIndex={0} aria-label="Presentation transcript">{last?.transcript}</pre>
      </Disclosure>
    </section>
  );
}
