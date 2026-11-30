// @ts-check
import { useEffect, useState } from 'react';
import { Layers, Moon, RotateCcw, Sun } from 'lucide-react';
import { tokens } from '../../rendering-engine/contract.generated.mjs';
import Editor from './Editor.jsx';
import Preview from './Preview.jsx';
import { Button } from './ui.jsx';
import { useStudio } from './useStudio.js';

/** @param {typeof tokens.light} palette */
function shellColors(palette) {
  return /** @type {import('react').CSSProperties} */ ({
    '--canvas': palette.canvas,
    '--surface': palette.surface,
    '--border': palette.border,
    '--text': palette.text,
    '--muted': palette.muted,
    '--success': palette.success,
    '--warning': palette.warning,
    '--danger': palette.danger,
    '--info': palette.info,
  });
}

export default function App() {
  const studio = useStudio();
  const [dark, setDark] = useState(false);

  useEffect(() => {
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }, [dark]);

  return (
    <div className="studio" data-theme={dark ? 'dark' : 'light'} style={shellColors(dark ? tokens.dark : tokens.light)}>
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <header className="topbar">
        <div className="topbar-content">
          <div className="brand">
            <span className="brand-mark"><Layers size={19} strokeWidth={1.75} aria-hidden="true" /></span>
            <h1>Visual Studio</h1>
          </div>
          <div className="topbar-actions flex flex-wrap gap-2">
            <Button onClick={studio.restore} disabled={!studio.canRestore}>Restore draft</Button>
            <Button onClick={studio.reset}><RotateCcw size={14} aria-hidden="true" />Reset example</Button>
            <Button className="theme-button" aria-label={dark ? 'Light interface' : 'Dark interface'}
              title={dark ? 'Light interface' : 'Dark interface'} onClick={() => setDark(current => !current)}>
              {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
            </Button>
          </div>
        </div>
      </header>
      <main id="workspace" className="workspace" tabIndex={-1}>
        {studio.notice && (
          <p className="workspace-notice message" role={studio.notice.kind === 'error' ? 'alert' : 'status'}
            data-kind={studio.notice.kind}>{studio.notice.message}</p>
        )}
        <Editor studio={studio} />
        <Preview studio={studio} />
      </main>
    </div>
  );
}
