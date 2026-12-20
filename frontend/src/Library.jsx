// @ts-check
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRightLeft, ArrowUpRight, Blocks, ChevronDown, LayoutTemplate, LibraryBig, Search, X } from 'lucide-react';
import { ComponentDetail } from './ComponentPicker.jsx';
import { collectionEntries, keyOf, matchesQuery, standaloneEntries, tones } from './libraryEntries.js';
import { Button } from './ui.jsx';
import './library.css';

/** @import { Collection, LibraryEntry, Mode } from './libraryEntries.js' */
/** @typedef {{ openComponents: (opener: HTMLButtonElement) => void }} LibraryControls */

const formats = [
  ['all', 'All formats'],
  ['json', 'JSON'],
  ['html', 'HTML'],
  ['paired', 'With companions'],
];

/** @param {LibraryEntry} entry @param {string} format */
const inFormat = (entry, format) => format === 'all' || entry.mode === format || (format === 'paired' && Boolean(entry.transfer));

/** @param {LibraryEntry} entry */
const shortDescription = entry => entry.description.match(/^.+?[.!?](?=\s|$)/u)?.[0] ?? entry.description;

/** @param {{entry: LibraryEntry}} props */
function Transfer({ entry }) {
  return entry.transfer && (
    <details className="library-transfer">
      <summary>
        <ArrowRightLeft size={14} strokeWidth={1.75} aria-hidden="true" />What transfers
        <span className="sr-only"> for {entry.title}</span>
        <ChevronDown className="library-chevron" size={14} aria-hidden="true" />
      </summary>
      <p>{entry.transfer}</p>
    </details>
  );
}

/** @param {{ entry: LibraryEntry, current: boolean, opening: string, onChoose: (entry: LibraryEntry, button: HTMLButtonElement) => void }} props */
function LibraryCard({ entry, current, opening, onChoose }) {
  const busy = opening === keyOf(entry);
  const isTemplate = entry.collection === 'templates';
  return (
    <li className="library-card" data-tone={tones.get(entry.family)} data-family={entry.family}>
      <button type="button" className="library-use" data-entry={keyOf(entry)}
        aria-current={current || undefined} aria-busy={busy} aria-disabled={Boolean(opening)}
        onClick={event => onChoose(entry, event.currentTarget)}>
        <span className="library-mat">
          <img src={entry.thumbnail} alt="" width={360} height={240} loading="lazy" decoding="async" />
        </span>
        <span className="library-card-title">
          <span>{entry.title}</span>
          <span className="library-card-format">{entry.mode.toUpperCase()}</span>
        </span>
        {isTemplate ? (
          <>
            <span className="library-card-description">{shortDescription(entry)}</span>
            <span className="library-action">{busy ? 'Opening…' : 'Use a copy'}<ArrowUpRight size={15} aria-hidden="true" /></span>
          </>
        ) : <span className="library-card-family">{entry.family}<span className="sr-only">Preview</span><ArrowUpRight size={15} aria-hidden="true" /></span>}
      </button>
      <Transfer entry={entry} />
    </li>
  );
}

/** @param {{
 *  controls: import('react').Ref<LibraryControls>, onPick: (mode: Mode, id: string) => Promise<boolean>,
 *  current: string, mode: Mode, dark: boolean,
 * }} props */
export default function Library({ controls, onPick, current, mode, dark }) {
  const title = standaloneEntries.find(entry => entry.id === current && entry.mode === mode)?.title
    ?? (mode === 'html' ? 'Custom interactive' : 'Custom presentation');
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const trigger = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const opener = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const search = useRef(/** @type {HTMLInputElement | null} */ (null));
  const results = useRef(/** @type {HTMLDivElement | null} */ (null));
  const detailScroll = useRef(/** @type {HTMLDivElement | null} */ (null));
  const backButton = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const restoreCard = useRef(/** @type {{button: HTMLButtonElement, resultsTop: number, dialogTop: number} | null} */ (null));
  const [isOpen, setIsOpen] = useState(false);
  const [collection, setCollection] = useState(/** @type {Collection} */ ('templates'));
  const [blocks, setBlocks] = useState(/** @type {typeof import('../interactive/components.mjs').componentList | undefined} */ (undefined));
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState('all');
  const [family, setFamily] = useState('all');
  const [opening, setOpening] = useState('');
  const [detail, setDetail] = useState(/** @type {LibraryEntry | null} */ (null));
  const loading = collection === 'components' && !blocks && !loadError;
  const entries = useMemo(() => collectionEntries(collection, blocks), [collection, blocks]);
  const available = entries.filter(entry => inFormat(entry, format));
  const categories = new Map();
  for (const { family: name } of available) categories.set(name, (categories.get(name) ?? 0) + 1);
  const categoryOptions = [...categories].sort(([a], [b]) => a.localeCompare(b));
  const visible = available.filter(entry => (
    (family === 'all' || family === entry.family) && matchesQuery(entry, query)
  ));
  const singular = collection === 'components' ? 'component' : 'template';

  useEffect(() => {
    if (!isOpen || collection !== 'components' || blocks) return;
    let active = true;
    setLoadError(false);
    import('../interactive/components.mjs').then(module => {
      if (active) setBlocks(module.componentList);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, [blocks, collection, isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    dialog.current?.showModal();
    search.current?.focus({ preventScroll: true });
  }, [isOpen]);

  useLayoutEffect(() => {
    if (results.current) results.current.scrollTop = 0;
    if (dialog.current) dialog.current.scrollTop = 0;
  }, [isOpen, collection, query, format, family]);

  useLayoutEffect(() => {
    if (detail) {
      if (detailScroll.current) detailScroll.current.scrollTop = 0;
      if (dialog.current) dialog.current.scrollTop = 0;
      backButton.current?.focus({ preventScroll: true });
    } else if (restoreCard.current) {
      if (results.current) results.current.scrollTop = restoreCard.current.resultsTop;
      if (dialog.current) dialog.current.scrollTop = restoreCard.current.dialogTop;
      restoreCard.current.button.focus({ preventScroll: true });
      restoreCard.current = null;
    }
  }, [detail]);

  /** @param {Collection} next @param {string} [initialFormat] */
  function openCollection(next, initialFormat = 'all') {
    restoreCard.current = null;
    setDetail(null);
    setCollection(next);
    setFormat(initialFormat);
    setFamily('all');
    setQuery('');
  }

  useImperativeHandle(controls, () => ({
    openComponents(from) {
      opener.current = from;
      openCollection('components', 'html');
      setIsOpen(true);
    },
  }));

  /** @param {LibraryEntry} entry */
  async function openExample(entry) {
    if (opening) return;
    setOpening(keyOf(entry));
    try {
      await onPick(entry.mode, entry.id);
    } finally {
      dialog.current?.close();
      setOpening('');
    }
  }

  /** @param {LibraryEntry} entry @param {HTMLButtonElement} button */
  function choose(entry, button) {
    if (opening) return;
    if (entry.collection === 'templates') {
      void openExample(entry);
      return;
    }
    restoreCard.current = { button, resultsTop: results.current?.scrollTop ?? 0, dialogTop: dialog.current?.scrollTop ?? 0 };
    setDetail(entry);
  }

  return (
    <>
      <button ref={trigger} type="button" className="studio-button library-trigger" data-variant="plain"
        data-template={current} aria-haspopup="dialog" title={title} onClick={event => {
          opener.current = event.currentTarget;
          openCollection('templates');
          setIsOpen(true);
        }}>
        <LibraryBig size={17} strokeWidth={1.75} aria-hidden="true" />
        <span>Library</span>
        <span className="library-trigger-separator" aria-hidden="true">/</span>
        <span className="library-trigger-title">{title}</span>
        <ChevronDown className="library-chevron" size={15} aria-hidden="true" />
      </button>
      <dialog className="studio-library" aria-labelledby="studio-library-title" ref={dialog}
        data-collection={collection}
        onCancel={event => {
          if (!detail && !opening) return;
          event.preventDefault();
          if (!opening) setDetail(null);
        }}
        onClose={() => {
          if (dialog.current?.open) return;
          setIsOpen(false);
          restoreCard.current = null;
          setDetail(null);
          // WebKit may not have focused the clicked trigger. After a format switch the editor can also be hidden.
          const from = opener.current;
          (from?.getClientRects().length ? from : trigger.current)?.focus({ preventScroll: true });
        }}>
        <header className="library-heading">
          <div className="library-heading-title">
            <h2 id="studio-library-title">Library</h2>
            <div className="library-collections" role="group" aria-label="Library collection">
              <Button aria-pressed={collection === 'templates'} disabled={Boolean(opening)} onClick={() => openCollection('templates')}>
                <LayoutTemplate size={16} aria-hidden="true" />Templates
              </Button>
              <Button aria-pressed={collection === 'components'} disabled={Boolean(opening)} onClick={() => openCollection('components')}>
                <Blocks size={16} aria-hidden="true" />Components
              </Button>
            </div>
          </div>
          <Button className="library-close" aria-label="Close library" aria-disabled={Boolean(opening)}
            onClick={() => { if (!opening) dialog.current?.close(); }}>
            <X size={20} strokeWidth={1.75} aria-hidden="true" />
          </Button>
        </header>
        <div className="library-tools" hidden={Boolean(detail)}>
          <p className="library-intro">{collection === 'templates'
            ? 'Browse complete reference examples and use a copy to get started.'
            : 'Preview reusable blocks and copy them into your work.'}</p>
          <label className="library-search">
            <Search size={17} strokeWidth={1.75} aria-hidden="true" />
            <span className="sr-only">Search library</span>
            <input ref={search} type="search" placeholder={'Search ' + collection} value={query}
              onChange={event => setQuery(event.currentTarget.value)} />
          </label>
          <label className="library-format">
            <span className="sr-only">Format</span>
            <select value={format} onChange={event => {
              const value = event.currentTarget.value;
              setFormat(value);
              if (!entries.some(entry => entry.family === family && inFormat(entry, value))) setFamily('all');
            }}>
              {formats.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="library-category">
            <span className="sr-only">Category</span>
            <select value={family} onChange={event => setFamily(event.currentTarget.value)}>
              <option value="all">All categories</option>
              {categoryOptions.map(([name, count]) => <option key={name} value={name}>{name} ({count})</option>)}
            </select>
          </label>
        </div>
        <div className="library-results" ref={results} hidden={Boolean(detail)}>
          <p className="library-count" role="status">{loading ? 'Loading components…'
            : visible.length + ' ' + (visible.length === 1 ? singular : collection)}</p>
          {loadError && collection === 'components' && <p className="library-load-error" role="status">Some reusable blocks could not be loaded. Reopen the library to try again.</p>}
          {isOpen && !loading && (
            visible.length === 0 ? (
              <div className="library-empty">
                <Search size={24} strokeWidth={1.5} aria-hidden="true" />
                <p>No {collection} match your search.</p>
                <Button onClick={() => {
                  openCollection(collection);
                  search.current?.focus();
                }}>Clear search and filters</Button>
              </div>
            ) : (
              <ul className="library-grid">
                {visible.map(entry => (
                  <LibraryCard key={keyOf(entry)} entry={entry} current={entry.id === current && entry.mode === mode}
                    opening={opening} onChoose={choose} />
                ))}
              </ul>
            )
          )}
        </div>
        {isOpen && detail && (
          <div className="library-detail" ref={detailScroll}>
            <button type="button" className="studio-button library-back" data-variant="plain"
              ref={backButton} aria-disabled={Boolean(opening)} onClick={() => { if (!opening) setDetail(null); }}>
              <ArrowLeft size={16} aria-hidden="true" />Back to components
            </button>
            <div className="library-detail-heading">
              <p>{detail.family} <span aria-hidden="true">·</span> {detail.mode.toUpperCase()}</p>
              <h3>{detail.title}</h3>
              <p>{shortDescription(detail)}</p>
              <Transfer entry={detail} />
            </div>
            <ComponentDetail key={keyOf(detail)} entry={detail} dark={dark} busy={Boolean(opening)} onOpen={() => void openExample(detail)} />
          </div>
        )}
      </dialog>
    </>
  );
}
