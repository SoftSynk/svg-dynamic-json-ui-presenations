// @ts-check
import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ComponentDetail, EntryPreview } from './ComponentPicker.jsx';
import { keyOf } from './libraryEntries.js';
import { Button } from './ui.jsx';
import './quick-preview.css';

/** @import { LibraryEntry, Mode } from './libraryEntries.js' */

/**
 * Mount with a selected entry. The preview never changes the editor; only onPick does.
 * @param {{
 *  entry: LibraryEntry, dark: boolean,
 *  onPick: (mode: Mode, id: string) => Promise<boolean>, onClose: () => void,
 *  previous?: LibraryEntry, next?: LibraryEntry, onBrowse?: (entry: LibraryEntry) => void,
 * }} props
 */
export default function QuickPreview({ entry, dark, onPick, onClose, previous, next, onBrowse }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const closeButton = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const content = useRef(/** @type {HTMLDivElement | null} */ (null));
  const pressedBackdrop = useRef(false);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const isTemplate = entry.collection === 'templates';
  // Presentation templates are described only by their slide count, which fits the meta line.
  const isDeck = isTemplate && entry.mode === 'json';
  const entryKey = keyOf(entry);

  useLayoutEffect(() => {
    if (dialog.current?.open) return;
    dialog.current?.showModal();
    closeButton.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    content.current?.scrollTo(0, 0);
  }, [entryKey]);

  /** @param {LibraryEntry | undefined} item */
  function browse(item) {
    if (item && !opening) {
      setFailed(false);
      onBrowse?.(item);
    }
  }

  function close() {
    if (!opening) dialog.current?.close();
  }

  async function open() {
    if (opening) return;
    setOpening(true);
    setFailed(false);
    let opened = false;
    try {
      opened = await onPick(entry.mode, entry.id);
    } catch { /* Reported below. */ }
    setOpening(false);
    setFailed(!opened);
  }

  return (
    <dialog ref={dialog} className="quick-preview" aria-labelledby="quick-preview-title" data-collection={entry.collection}
      onPointerDown={event => { pressedBackdrop.current = event.target === event.currentTarget; }}
      onClick={event => {
        // Selecting text can end on the backdrop, so the press must start there too.
        if (pressedBackdrop.current && event.target === event.currentTarget) close();
      }}
      onCancel={event => { if (opening) event.preventDefault(); }}
      onClose={() => {
        // Safari does not focus a clicked card, so native focus restoration can miss it.
        const card = document.querySelector(`[data-entry="${CSS.escape(entryKey)}"]`);
        if (card instanceof HTMLElement) card.focus();
        onClose();
      }}>
      <div className="quick-preview-panel">
        <header className="quick-preview-heading">
          <div className="quick-preview-title" aria-live="polite" aria-atomic="true">
            <h2 id="quick-preview-title">{entry.title}</h2>
            <p>{[entry.family, entry.mode.toUpperCase(), ...(isDeck ? [entry.description] : [])].join(' · ')}</p>
          </div>
          {isTemplate && (
            <Button className="quick-preview-open" variant="primary" aria-disabled={opening} aria-busy={opening} onClick={() => void open()}>
              <ArrowUpRight size={16} aria-hidden="true" />{opening ? 'Opening…' : 'Open in editor'}
            </Button>
          )}
          <div className="quick-preview-actions">
            {onBrowse && (
              <div className="quick-preview-navigation" role="group" aria-label="Browse library items">
                <Button aria-label="Previous item" title="Previous item" aria-disabled={opening || !previous}
                  onClick={() => browse(previous)}><ChevronLeft size={18} aria-hidden="true" /></Button>
                <Button aria-label="Next item" title="Next item" aria-disabled={opening || !next}
                  onClick={() => browse(next)}><ChevronRight size={18} aria-hidden="true" /></Button>
              </div>
            )}
            <button ref={closeButton} type="button" className="studio-button quick-preview-close" aria-label="Close preview" title="Close preview"
              aria-disabled={opening} onClick={close}>
              <X size={19} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </header>
        {failed && (
          <p className="quick-preview-error message" role="alert" data-kind="error">
            This example was not opened. Your current draft is unchanged. Try again, or close the preview to keep browsing.
          </p>
        )}
        <div ref={content} className="quick-preview-content" role="region" aria-label="Preview content" tabIndex={0}>
          {isTemplate
            ? <>
                <EntryPreview key={entryKey} entry={entry} dark={dark} onSlide={() => content.current?.scrollTo(0, 0)} />
                {!isDeck && <p className="quick-preview-description">{entry.description}</p>}
              </>
            : <ComponentDetail key={entryKey} entry={entry} dark={dark} busy={opening} onOpen={() => void open()} />}
        </div>
      </div>
    </dialog>
  );
}
