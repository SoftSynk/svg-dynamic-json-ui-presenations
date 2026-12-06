// @ts-check
import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { needsCheckList } from '../../studio/session.mjs';


/** @typedef {import('../../rendering-engine/index.mjs').RenderedSlide} Output */
/** @typedef {ReturnType<typeof import('./catalog.js').referenceFor>} Reference */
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

/**
 * @param {{
 *   output: Output,
 *   debug: boolean,
 *   reference: Reference,
 *   onReferenceLoad: (image: HTMLImageElement) => void,
 *   onToggle?: (id: string) => void,
 *   zoom: string,
 *   overlay: boolean,
 *   opacity: number,
 * }} props
 */
function Artboard({ output, debug, reference, onReferenceLoad, onToggle, zoom, overlay, opacity }) {
  const viewport = useRef(/** @type {HTMLDivElement | null} */ (null));
  const canvas = useRef(/** @type {HTMLDivElement | null} */ (null));
  const nodes = useRef(/** @type {Map<string, RenderedNode>} */ (new Map()));
  const [options, setOptions] = useState(/** @type {{ id: string, type: string }[]} */ ([]));
  const [detail, setDetail] = useState(/** @type {ReturnType<typeof nodeDetails>} */ (null));
  const [compactControls, setCompactControls] = useState(false);
  const checkPrefix = useId() + '-check-';
  const focusedCheck = useRef('');
  const markup = useMemo(() => ({ __html: output.svg }), [output.svg]);

  useLayoutEffect(() => {
    viewport.current?.scrollTo(0, 0);
  }, [output.slideId]);

  useLayoutEffect(() => {
    const content = canvas.current;
    if (!content || !output.checks?.length || debug) return;
    const checks = output.checks;
    const measure = () => {
      const touch = window.matchMedia('(pointer: coarse)').matches;
      const compact = needsCheckList(checks, content.clientWidth, content.clientHeight, touch);
      if (compact !== compactControls) {
        const id = document.activeElement?.id ?? '';
        focusedCheck.current = id.startsWith(checkPrefix) ? id : '';
        setCompactControls(compact);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  }, [output.checks, debug, compactControls, checkPrefix]);

  useLayoutEffect(() => {
    if (focusedCheck.current && document.activeElement === document.body) {
      document.getElementById(focusedCheck.current)?.focus();
    }
    focusedCheck.current = '';
  }, [compactControls]);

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

  const fit = zoom === 'fit';
  const width = output.width * (fit ? 1 : Number(zoom) / 100);
  const split = Boolean(reference && !overlay);
  const bounds = detail?.bounds;
  const viewBox = bounds && canvas.current?.querySelector('svg')?.viewBox.baseVal;
  const image = reference && (
    <img className="reference-image" src={reference.url}
      alt={reference.screenshot ? 'Source screenshot for the selected slide' : 'Original reference SVG for this example and slide'}
      onLoad={event => onReferenceLoad(event.currentTarget)} />
  );

  return (
    <>
      <div ref={viewport} className="preview-stage" role="region" aria-label="Artboard workspace" tabIndex={0}
        data-zoom={fit ? 'fit' : 'manual'} data-comparison={split ? 'split' : overlay ? 'overlay' : 'single'}>
        <div className="stage-layout">
          <figure className="preview-column">
            {split && <figcaption>Rendered SVG</figcaption>}
            <div className="canvas-frame" style={{ width }}>
              <div
                ref={canvas}
                className="canvas"
                data-inspecting={debug}
                onClick={event => {
                  if (!debug || !(event.target instanceof Element)) return;
                  const node = /** @type {RenderedNode | null} */ (event.target.closest('[data-node]'));
                  if (node?.dataset.node) selectNode(node.dataset.node);
                }}
                // The allowlisted renderer output is the sole content source for the markup.
                dangerouslySetInnerHTML={markup}
              />
              {overlay && image && <div className="reference-overlay" style={{ opacity: opacity / 100 }}>{image}</div>}
              {debug && bounds && viewBox && viewBox.width > 0 && viewBox.height > 0 && (
                <div className="inspection-bounds" aria-hidden="true" style={{
                  left: (bounds.x - viewBox.x) / viewBox.width * 100 + '%',
                  top: (bounds.y - viewBox.y) / viewBox.height * 100 + '%',
                  width: bounds.width / viewBox.width * 100 + '%',
                  height: bounds.height / viewBox.height * 100 + '%',
                }} />
              )}
              {!debug && !compactControls && Boolean(output.checks?.length) && (
                <div className="diagram-controls">
                  {output.checks?.map(check => (
                    <button key={check.id} id={checkPrefix + check.id} type="button" role="checkbox" aria-label={check.label} aria-checked={check.checked}
                      onClick={() => onToggle?.(check.id)}
                      style={{
                        left: check.x * 100 + '%', top: check.y * 100 + '%',
                        width: check.width * 100 + '%', height: check.height * 100 + '%',
                      }} />
                  ))}
                </div>
              )}
            </div>
          </figure>
          {split && (
            <figure className="preview-column">
              <figcaption>{reference?.screenshot ? 'Source screenshot' : 'Reference · 840 px / light'}</figcaption>
              <div className="canvas-frame reference-frame" style={{ width }}>{image}</div>
            </figure>
          )}
        </div>
      </div>
      {!debug && compactControls && Boolean(output.checks?.length) && (
        <fieldset className="diagram-control-list">
          <legend>Slide controls</legend>
          {output.checks?.map(check => (
            <button key={check.id} id={checkPrefix + check.id} type="button" role="checkbox" aria-checked={check.checked} onClick={() => onToggle?.(check.id)}>
              <span aria-hidden="true">{check.checked && <Check size={12} />}</span>
              {check.label}
            </button>
          ))}
        </fieldset>
      )}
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

export default memo(Artboard);
