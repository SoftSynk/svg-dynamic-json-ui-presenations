// @ts-check
import { useEffect, useState } from 'react';
import { Braces, Layers, Moon, PanelTop, RotateCcw, Sun, Undo2 } from 'lucide-react';
import Editor from './Editor.jsx';
import Preview from './Preview.jsx';
import { Button } from './ui.jsx';
import { useStudio } from './useStudio.js';
import { catalog } from './catalog.js';

const interfaceThemeKey = 'visual-studio-interface-theme';

function initialTheme() {
  try {
    const saved = localStorage.getItem(interfaceThemeKey);
    if (saved === 'light' || saved === 'dark') return saved === 'dark';
  } catch { /* File or private browser contexts can restrict preferences. */ }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** @param {{example: Awaited<ReturnType<typeof import('./catalog.js').initialExample>>}} props */
export default function App({ example }) {
  const studio = useStudio(example);
  const [dark, setDark] = useState(initialTheme);
  const [pane, setPane] = useState('preview');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  function toggleTheme() {
    const next = !dark;
    setDark(next);
    try { localStorage.setItem(interfaceThemeKey, next ? 'dark' : 'light'); } catch { /* Optional preference. */ }
  }

  return (
    <div className="studio" data-theme={dark ? 'dark' : 'light'}>
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <header className="topbar">
        <div className="topbar-content">
          <div className="brand">
            <span className="brand-mark"><Layers size={19} strokeWidth={1.75} aria-hidden="true" /></span>
            <h1>Visual Studio</h1>
          </div>
          <div className="example-switcher">
            <select aria-label="Template / component" value={studio.templateId} onChange={event => studio.openExample(event.currentTarget.value)}>
              <option value="" disabled hidden>Custom presentation</option>
              {catalog.groups.filter(group => group.items.length).map(group => (
                <optgroup key={group.label} label={group.label}>
                  {group.items.map(entry => <option key={entry.id} value={entry.id}>{entry.title}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="topbar-actions">
            <Button aria-label="Restore draft" title="Restore draft" onClick={studio.restore} disabled={!studio.canRestore}>
              <Undo2 size={16} aria-hidden="true" /><span>Restore draft</span>
            </Button>
            <Button aria-label="Reset example" title="Reset example" onClick={studio.reset}>
              <RotateCcw size={15} aria-hidden="true" /><span>Reset example</span>
            </Button>
            <Button className="theme-button" aria-label={dark ? 'Light interface' : 'Dark interface'}
              title={dark ? 'Light interface' : 'Dark interface'} onClick={toggleTheme}>
              {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </header>
      <main id="workspace" className="workspace" tabIndex={-1} data-pane={pane} data-focus={focused}>
        <div className="pane-switch" role="group" aria-label="Studio workspace">
          <Button aria-pressed={pane === 'preview'} aria-controls="preview-panel" onClick={() => setPane('preview')}>
            <PanelTop size={16} aria-hidden="true" />Preview
          </Button>
          <Button aria-pressed={pane === 'source'} aria-controls="source-panel" onClick={() => setPane('source')}>
            <Braces size={16} aria-hidden="true" />Source
          </Button>
        </div>
        {studio.draftWarning && (
          <p className="workspace-notice message" role="alert" data-kind="error">{studio.draftWarning}</p>
        )}
        {studio.notice && (
          <p className="workspace-notice message" role={studio.notice.kind === 'error' ? 'alert' : 'status'}
            data-kind={studio.notice.kind}>{studio.notice.message}</p>
        )}
        <Editor studio={studio} />
        <Preview studio={studio} focused={focused} toggleFocus={() => setFocused(current => !current)} />
      </main>
    </div>
  );
}
