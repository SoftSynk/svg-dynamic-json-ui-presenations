import { progressStatuses } from './progress-contract.mjs';

// Fragments obey the host widget rules: transparent outer background, host CSS
// variables for every colour, weights 400 and 500, sentence case, 11px or
// larger text, no comments, and no document wrapper.
const tones = {
  neutral: ['var(--bg-neutral)', 'var(--text-secondary)', 'var(--border)'],
  success: ['var(--bg-success)', 'var(--text-success)', 'var(--border-success)'],
  warning: ['var(--bg-warning)', 'var(--text-warning)', 'var(--border-warning)'],
  danger: ['var(--bg-danger)', 'var(--text-danger)', 'var(--border-danger)'],
  info: ['var(--bg-accent)', 'var(--text-accent)', 'var(--border-accent)'],
};
const card = 'background:var(--surface-2);border:0.5px solid var(--border);border-radius:12px;padding:14px 16px';
const muted = 'color:var(--text-secondary);margin:0;line-height:1.5';

const esc = value => value.replace(/[&<>"']/gu, c => `&#${c.codePointAt(0)};`);
const p = (style, text) => `<p style="${style}">${esc(text)}</p>`;
const pill = (text, tone = 'neutral', extra = '') => {
  const [bg, fg] = tones[tone];
  return `<span style="${extra}font-size:12px;font-weight:500;padding:3px 10px;border-radius:999px;background:${bg};color:${fg}">${esc(text)}</span>`;
};
const note = (text, tone = 'neutral') => {
  const [bg, fg, border] = tones[tone];
  return `<div style="border:0.5px dashed ${border};background:${bg};border-radius:var(--radius);padding:10px 12px">${p(`font-size:12px;font-weight:500;color:${fg};margin:0;line-height:1.5`, text)}</div>`;
};
const grid = (min, gap, style, children) =>
  `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(${min}px,1fr));gap:${gap}px;${style}">${children.join('')}</div>`;

const mockRow = ({ kind, text, tone }) => {
  switch (kind) {
    case 'heading': return p('font-size:15px;font-weight:500;margin:0', text);
    case 'text': return p(`font-size:13px;${muted}`, text);
    case 'pill': return pill(text, tone, 'align-self:flex-start;');
    case 'button': return `<div style="text-align:center;font-size:13px;font-weight:500;padding:9px;border-radius:999px;background:var(--bg-accent);color:var(--text-accent);border:0.5px solid var(--border-accent)">${esc(text)}</div>`;
    default: return note(text, tone);
  }
};

const mockPanel = ({ caption, rows }) => `<div>${p(`font-size:12px;${muted};margin-bottom:6px`, caption)}<div style="${card};display:flex;flex-direction:column;gap:8px">${rows.map(mockRow).join('')}</div></div>`;

// The answer is a JavaScript string inside an HTML attribute: escape for both.
const answer = label => esc(`sendPrompt('${label.replace(/[\\']/gu, '\\$&')}')`);

const optionCard = ({ label, description, recommended }) => {
  const border = recommended ? '2px solid var(--border-accent)' : '0.5px solid var(--border)';
  return `<div style="background:var(--surface-2);border:${border};border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:8px">${
    pill(recommended ? 'Recommended' : 'Alternative', recommended ? 'info' : 'neutral', 'align-self:flex-start;')
  }${p('font-size:15px;font-weight:500;margin:0', label)}${p(`font-size:13px;${muted};flex:1`, description)}<button type="button" onclick="${answer(label)}">Choose this ↗</button></div>`;
};

/** HTML fragment for the host widget tool: a sketch (optional) and the option cards. */
export function questionFragment(question) {
  const [recommended] = question.options;
  const summary = `${question.progress ? `${question.progress}: ` : ''}${question.question} ${question.options.length} options follow. Recommended: ${recommended.label}.`;
  return [
    `<h2 class="sr-only">${esc(summary)}</h2>`,
    question.progress && p(`font-size:12px;${muted};margin-bottom:8px`, question.progress),
    question.sketch && grid(240, 12, 'background:var(--bg-neutral);border-radius:12px;padding:16px', question.sketch.map(mockPanel)),
    grid(190, 12, `margin-top:${question.sketch ? 16 : 0}px`, question.options.map(optionCard)),
  ].filter(Boolean).join('');
}

const progressItem = ({ label, status, detail, evidence }) => {
  const { label: word, tone } = progressStatuses[status];
  return `<div style="${card};display:flex;flex-direction:column;gap:6px">${pill(word, tone, 'align-self:flex-start;')}${
    p('font-size:15px;font-weight:500;margin:0', label)}${detail ? p(`font-size:13px;${muted}`, detail) : ''}${
    evidence ? p(`font-size:12px;${muted}`, `Evidence · ${evidence}`) : ''}</div>`;
};

/** HTML fragment for the host widget tool: status cards, then the next action. */
export function progressFragment(progress) {
  return [
    `<h2 class="sr-only">${esc(`${progress.title}. ${progress.summary}`)}</h2>`,
    p('font-size:15px;font-weight:500;margin:0 0 4px', progress.title),
    p(`font-size:13px;${muted};margin-bottom:12px`, progress.summary),
    grid(240, 12, '', progress.items.map(progressItem)),
    progress.next && `<div style="margin-top:12px">${note(`Next action · ${progress.next}`, 'info')}</div>`,
  ].filter(Boolean).join('');
}
