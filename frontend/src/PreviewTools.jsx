// @ts-check
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ChevronDown, Download, Maximize2, Minimize2, SlidersHorizontal } from 'lucide-react';
import { Button } from './ui.jsx';
import './preview.css';

/** @param {{ focused: boolean, toggleFocus: () => void }} props */
export function FocusPreview({ focused, toggleFocus }) {
  const label = focused ? 'Show source panel' : 'Focus preview';
  const Icon = focused ? Minimize2 : Maximize2;
  return (
    <Button className="focus-preview preview-icon-button" aria-label={label} aria-pressed={focused}
      title={label} onClick={toggleFocus}>
      <Icon size={16} aria-hidden="true" />
    </Button>
  );
}

/**
 * @param {{
 *   label: 'View' | 'More exports',
 *   active?: boolean,
 *   children: (close: () => void) => import('react').ReactNode,
 * }} props
 */
function PreviewPopover({ label, active, children }) {
  const exportMenu = label === 'More exports';
  const [open, setOpen] = useState(false);
  const wrapper = useRef(/** @type {HTMLDivElement | null} */ (null));
  const trigger = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const popup = useRef(/** @type {HTMLDivElement | null} */ (null));
  const content = useId();

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  useLayoutEffect(() => {
    const element = popup.current;
    const toolbar = wrapper.current?.offsetParent;
    if (!open || !element || !(toolbar instanceof HTMLElement)) return;

    const position = () => {
      const bounds = toolbar.getBoundingClientRect();
      const above = bounds.top - 12;
      const below = window.innerHeight - bounds.bottom - 12;
      const flip = element.scrollHeight + 2 > below && above > below;
      element.dataset.above = String(flip);
      element.style.setProperty('--popover-space', Math.max(88, flip ? above : below) + 'px');
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, { passive: true });
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let frame = 0;
    /** @param {Event} event */
    function dismissOutside(event) {
      const target = event.target;
      if (!(target instanceof Node) || wrapper.current?.contains(target)) return;
      // WebKit can focus the workspace ancestor when a popup button is clicked.
      if (event.type === 'focusin' && target.contains(wrapper.current)) return;
      setOpen(false);
    }
    /** @param {KeyboardEvent} event */
    function dismissOnEscape(event) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      close();
    }
    function dismissOnFrameFocus() {
      frame = requestAnimationFrame(() => {
        if (document.activeElement instanceof HTMLIFrameElement) setOpen(false);
      });
    }
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    window.addEventListener('blur', dismissOnFrameFocus);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
      window.removeEventListener('blur', dismissOnFrameFocus);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  return (
    <div ref={wrapper} className="preview-popover-anchor">
      <button type="button" ref={trigger}
        className={exportMenu ? 'studio-button export-more' : 'studio-button view-options'}
        data-variant={exportMenu ? 'primary' : 'plain'} data-active={active || undefined} aria-label={label}
        aria-controls={content} aria-expanded={open} title={label} onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          setOpen(current => !current);
        }}>
        {exportMenu
          ? <ChevronDown size={15} aria-hidden="true" />
          : <><SlidersHorizontal size={16} aria-hidden="true" /><span className="view-label">View</span></>}
      </button>
      <div id={content} ref={popup} className="preview-popover" hidden={!open}>
        {children(close)}
      </div>
    </div>
  );
}

/** @param {{active?: boolean, children: import('react').ReactNode}} props */
export function ViewOptions({ active, children }) {
  return <PreviewPopover label="View" active={active}>{() => children}</PreviewPopover>;
}

/**
 * @param {{
 *   label: string,
 *   text: string,
 *   compactText: string,
 *   disabled?: boolean,
 *   onExport: () => void,
 *   describedBy?: string,
 *   children: (close: () => void) => import('react').ReactNode,
 * }} props
 */
export function ExportActions({ label, text, compactText, disabled, onExport, describedBy, children }) {
  return (
    <div className="export-actions" role="group" aria-label="Export preview">
      <Button variant="primary" className="export-main" aria-label={label} aria-describedby={describedBy}
        title={label} disabled={disabled} onClick={onExport}>
        <Download size={15} aria-hidden="true" />
        <span className="export-label">{text}</span>
        <span className="export-label-compact">{compactText}</span>
      </Button>
      <PreviewPopover label="More exports">{children}</PreviewPopover>
    </div>
  );
}
