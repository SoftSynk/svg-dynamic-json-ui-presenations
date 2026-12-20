// @ts-check
import { memo, useLayoutEffect, useMemo, useRef } from 'react';
import { limits } from '../../rendering-engine/index.mjs';
import { highlightEditorJson } from '../../playground/shared.mjs';
import './editor.css';

/** @param {string} source */
function countGutterLines(source) {
  let count = 1;
  for (const _ of source.matchAll(/\n/g)) {
    if (++count > 4_000) return 0;
  }
  return count;
}

/**
 * @param {HTMLTextAreaElement | null} editor
 * @param {HTMLPreElement | null} overlay
 * @param {HTMLDivElement | null} gutter
 */
function syncScroll(editor, overlay, gutter) {
  if (!editor) return;
  const { scrollTop, scrollLeft } = editor;
  if (overlay) {
    overlay.scrollTop = scrollTop;
    overlay.scrollLeft = scrollLeft;
  }
  if (gutter) gutter.style.transform = `translateY(${-scrollTop}px)`;
}

/** @param {{raw: string, edit: (raw: string) => void, error: string, language?: 'json'|'html'}} props */
function EditorInput({ raw, edit, error, language = 'json' }) {
  const editor = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
  const highlight = useRef(/** @type {HTMLPreElement | null} */ (null));
  const gutter = useRef(/** @type {HTMLDivElement | null} */ (null));
  const prefix = language === 'html' ? 'html-' : '';
  const { spans, lineCount } = useMemo(() => {
    if (raw.length > limits.bytes) return { spans: null, lineCount: 0 };
    // A textarea normalizes the displayed line endings, independently of export.
    const displayed = raw.includes('\r') ? raw.replace(/\r\n?/g, '\n') : raw;
    return {
      spans: language === 'json' ? highlightEditorJson(displayed) : null,
      lineCount: countGutterLines(displayed),
    };
  }, [language, raw]);
  const lineNumbers = useMemo(() => Array.from({ length: lineCount }, (_, index) => index + 1).join('\n'), [lineCount]);

  const highlighted = spans !== null;
  useLayoutEffect(() => syncScroll(editor.current, highlight.current, gutter.current), [highlighted, lineCount]);

  return (
    <div className="json-editor" data-highlight={highlighted} data-gutter={lineCount > 0}>
      {lineCount > 0 && (
        <div className="source-gutter" aria-hidden="true">
          <div className="source-line-numbers" ref={gutter}>{lineNumbers}</div>
        </div>
      )}
      <div className="source-code">
        {spans && (
          <pre className="source-highlight" ref={highlight} aria-hidden="true">{spans.map(([kind, value], index) =>
            kind === 'plain' ? value : <span key={index} className={`syntax-${kind}`}>{value}</span>,
          )}</pre>
        )}
        <textarea
          className="source-input"
          ref={editor}
          id={prefix + 'source'}
          aria-labelledby={prefix + 'source-title'}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? prefix + 'source-error' : undefined}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          wrap="off"
          value={raw}
          onChange={event => edit(event.currentTarget.value)}
          onScroll={event => syncScroll(event.currentTarget, highlight.current, gutter.current)}
        />
      </div>
    </div>
  );
}

export const SourceEditor = memo(EditorInput);
