// @ts-check
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Braces, CodeXml, Eye, LayoutGrid, Moon, Search, Sun } from 'lucide-react';
import { keyOf, libraryGroups, matchesQuery, tones } from './libraryEntries.js';
import QuickPreview from './QuickPreview.jsx';
import { Button } from './ui.jsx';
import './library.css';
import './library-home.css';

/** @import { LibraryEntry, Mode } from './libraryEntries.js' */

const formats = /** @type {const} */ ([
  ['json', 'JSON', Braces],
  ['html', 'HTML', CodeXml],
]);

/** @param {string} scope @param {{id: string, mode: Mode}} group */
const inScope = (scope, group) => scope === 'all' || scope === group.mode || scope === group.id;

/** @param {{id: string}[]} groups */
const hasBlocks = groups => groups.some(group => group.id === 'html-components');

/** @param {number} count */
const itemCount = count => count + (count === 1 ? ' item' : ' items');

function Brand() {
  return (
    <div className="home-brand">
      <img className="brand-mark" alt="" width={28} height={28} src={import.meta.env.BASE_URL + 'studio.svg'} />
      <span>Visual Studio</span>
    </div>
  );
}

/** @param {{entry: LibraryEntry, onOpen: (entry: LibraryEntry) => void}} props */
function HomeCard({ entry, onOpen }) {
  // library-card supplies the shared mat palette.
  return (
    <li className="library-card home-card" data-tone={tones.get(entry.family)}>
      <button type="button" data-entry={keyOf(entry)} aria-haspopup="dialog" onClick={() => onOpen(entry)}>
        <span className="home-mat">
          <img src={entry.thumbnail} alt="" width={360} height={240} loading="lazy" decoding="async" />
          <span className="home-peek" aria-hidden="true"><Eye size={14} strokeWidth={1.75} />Quick preview</span>
        </span>
        <span className="home-card-title">{entry.title}</span>
        <span className="home-card-meta">
          {entry.mode === 'json' && entry.collection === 'templates' ? entry.description : entry.family}
        </span>
      </button>
    </li>
  );
}

/** @param {{
 *  scope: string, onScope: (scope: string) => void, onEditor: () => void,
 *  onPick: (mode: Mode, id: string) => Promise<boolean>, dark: boolean, toggleTheme: () => void,
 * }} props */
export default function LibraryHome({ scope, onScope, onEditor, onPick, dark, toggleTheme }) {
  const main = useRef(/** @type {HTMLElement | null} */ (null));
  const search = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(/** @type {LibraryEntry | null} */ (null));
  const [blocks, setBlocks] = useState(/** @type {typeof import('../interactive/components.mjs').componentList | undefined} */ (undefined));
  const [loadError, setLoadError] = useState(false);

  const groups = useMemo(() => libraryGroups(blocks), [blocks]);
  const pending = !blocks && !loadError;

  const targets = [
    { id: 'all', label: 'All items' },
    ...formats.flatMap(([mode, label]) => [
      { id: mode, label },
      ...groups.filter(group => group.mode === mode).map(group => ({ id: group.id, label: group.title })),
    ]),
  ];
  const current = targets.find(target => target.id === scope) ?? targets[0];
  const scoped = groups.filter(group => inScope(current.id, group));
  const sections = scoped
    .map(group => ({ ...group, entries: group.entries.filter(entry => matchesQuery(entry, query)) }))
    .filter(group => group.entries.length);
  const total = sections.reduce((sum, group) => sum + group.entries.length, 0);
  const loading = pending && hasBlocks(scoped);

  useEffect(() => {
    let active = true;
    import('../interactive/components.mjs').then(module => {
      if (active) setBlocks(module.componentList);
    }).catch(() => {
      if (active) setLoadError(true);
    });
    return () => { active = false; };
  }, []);

  useLayoutEffect(() => { window.scrollTo(0, 0); }, [current.id, query]);

  // Browser history can change the scope behind an open preview. Unmounting skips the return of focus to its card.
  useLayoutEffect(() => { setSelected(null); }, [current.id]);

  useEffect(() => {
    /** @param {KeyboardEvent} event */
    function focusSearch(event) {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]')) return;
      if (document.querySelector('dialog[open]')) return;
      event.preventDefault();
      search.current?.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  /** @param {string} id @param {string} label @param {{icon?: import('react').ReactNode, prefix?: string}} options */
  function navItem(id, label, { icon, prefix }) {
    const members = groups.filter(group => inScope(id, group));
    // Counts that include the lazily loaded HTML blocks stay blank until they are final.
    const ready = !pending || !hasBlocks(members);
    return (
      <a className="home-nav-item" href={id === 'all' ? '#' : '#' + id} aria-current={current.id === id ? 'page' : undefined}
        onClick={event => {
          // The app owns history. Modified clicks keep their browser behavior.
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          onScope(id);
        }}>
        {icon}
        <span>{prefix && <span className="sr-only">{prefix} </span>}{label}</span>{' '}
        {ready && (
          <span className="home-nav-count">
            {members.reduce((sum, group) => sum + group.entries.length, 0)}<span className="sr-only"> items</span>
          </span>
        )}
      </a>
    );
  }

  return (
    <div className="home">
      {/* A button, because a fragment link would replace the library filter in the address. */}
      <button type="button" className="skip-link" onClick={() => main.current?.focus()}>Skip to library</button>
      <aside className="home-sidebar">
        <Brand />
        <nav aria-label="Library">
          {navItem('all', 'All items', { icon: <LayoutGrid size={16} strokeWidth={1.75} aria-hidden="true" /> })}
          {formats.map(([mode, label, Icon]) => (
            <div className="home-nav-group" key={mode}>
              {navItem(mode, label, { icon: <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> })}
              <div className="home-nav-children">
                {navItem(mode + '-components', 'Components', { prefix: label })}
                {navItem(mode + '-templates', 'Reference templates', { prefix: label })}
              </div>
            </div>
          ))}
        </nav>
      </aside>
      <div className="home-page">
        <header className="home-header">
          <Brand />
          <nav className="home-breadcrumb" aria-label="Breadcrumb">
            {current.id === 'all' ? <span aria-current="page">Library</span> : (
              <>
                <button type="button" onClick={() => onScope('all')}>Library</button>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{current.label}</span>
              </>
            )}
          </nav>
          <div className="home-actions">
            <Button className="home-theme" aria-label={dark ? 'Light interface' : 'Dark interface'}
              title={dark ? 'Light interface' : 'Dark interface'} onClick={toggleTheme}>
              {dark ? <Sun size={17} strokeWidth={1.75} aria-hidden="true" /> : <Moon size={17} strokeWidth={1.75} aria-hidden="true" />}
            </Button>
            <Button variant="primary" onClick={onEditor}>Open editor</Button>
          </div>
        </header>
        <main className="home-main" ref={main} tabIndex={-1}>
          <h1>Studio library</h1>
          <div className="home-tools">
            <label className="home-filter">
              <span className="sr-only">Library section</span>
              <select value={current.id} onChange={event => onScope(event.currentTarget.value)}>
                {targets.map(target => <option key={target.id} value={target.id}>{target.label}</option>)}
              </select>
            </label>
            <label className="home-search">
              <Search size={18} strokeWidth={1.75} aria-hidden="true" />
              <input ref={search} type="search" aria-label="Search library" aria-keyshortcuts="/"
                placeholder="Search by name, type or category" autoComplete="off" spellCheck={false}
                value={query} onChange={event => setQuery(event.currentTarget.value)} />
              {!query && <kbd aria-hidden="true">/</kbd>}
            </label>
            <p className="home-count" role="status">{loading ? 'Loading…' : itemCount(total)}</p>
          </div>
          {loadError && hasBlocks(scoped) && (
            <p className="home-error" role="alert">Some HTML components could not be loaded. Reload the page to try again.</p>
          )}
          {sections.map(group => (
            <section key={group.id} className="home-section" data-collection={group.collection} aria-labelledby={'home-' + group.id}>
              <h2 id={'home-' + group.id}>{group.title}</h2>
              <ul className="home-grid">
                {group.entries.map(entry => <HomeCard key={keyOf(entry)} entry={entry} onOpen={setSelected} />)}
              </ul>
            </section>
          ))}
          {total === 0 && !loading && (
            <div className="home-empty">
              <h2>No matches</h2>
              <p>{current.id === 'all' ? 'Try a different name, type or category.' : 'Nothing in ' + current.label + ' matches your search.'}</p>
              <div>
                <Button onClick={() => { setQuery(''); search.current?.focus(); }}>Clear search</Button>
                {current.id !== 'all' && <Button onClick={() => onScope('all')}>Search all items</Button>}
              </div>
            </div>
          )}
        </main>
      </div>
      {selected && <QuickPreview entry={selected} dark={dark} onPick={onPick} onClose={() => setSelected(null)} />}
    </div>
  );
}
