import { createHash } from 'node:crypto';
import { diagramInterFace, diagramUsesInter } from '../rendering-engine/diagram.mjs';
import { esc } from '../rendering-engine/primitives.mjs';
import { diagramFontData, diagramFontLicense } from '../playground/diagram-font.generated.mjs';

// This function runs in the exported file. All presentation content stays in the HTML.
function playDeck() {
  const slides = Array.from(document.querySelectorAll('main > section'));
  const controls = document.getElementById('playback');
  const segments = controls.querySelectorAll('.segments > span');
  const previous = document.getElementById('previous');
  const next = document.getElementById('next');
  const count = document.getElementById('position');
  const present = document.getElementById('present');
  let current = -1;

  function showLocation() {
    const match = /^#present-([1-9][0-9]*)$/.exec(location.hash);
    const index = match ? Number(match[1]) - 1 : -1;
    const slide = slides[index];
    document.body.classList.toggle('presenting', Boolean(slide));
    if (!slide) {
      if (current >= 0) {
        const reading = slides.find(item => '#' + item.id === location.hash) ?? slides[current];
        slides[current].classList.remove('current');
        reading.querySelector('h2').focus({ preventScroll: true });
        reading.scrollIntoView({ block: 'start' });
      }
      current = -1;
      const readingIndex = slides.findIndex(item => '#' + item.id === location.hash);
      present.hash = 'present-' + (Math.max(0, readingIndex) + 1);
      return;
    }
    const focused = document.activeElement;
    slides[current]?.classList.remove('current');
    current = index;
    slide.classList.add('current');
    slide.querySelector('.artwork').after(controls);
    segments.forEach((segment, i) => segment.classList.toggle('filled', i <= index));
    previous.disabled = index === 0;
    next.disabled = index === slides.length - 1;
    count.textContent = (index + 1) + ' / ' + slides.length;
    const keepButton = (focused === next || focused === previous) && !focused.disabled;
    (keepButton ? focused : slide.querySelector('h2')).focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function step(offset) {
    const index = current + offset;
    if (slides[index]) location.replace('#present-' + (index + 1));
  }
  previous.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  // The enlarged figure has its own horizontal scroll area on small screens.
  document.addEventListener('change', event => {
    if (!event.target.matches('.art-size input')) return;
    const artwork = event.target.closest('section').querySelector('.artwork');
    if (event.target.checked) {
      artwork.tabIndex = 0;
      artwork.focus();
    } else {
      artwork.removeAttribute('tabindex');
      artwork.scrollLeft = 0;
    }
  });
  document.addEventListener('keydown', event => {
    if (current < 0 || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const artwork = event.target;
    if (artwork.matches('.artwork') && artwork.scrollWidth > artwork.clientWidth && event.key !== 'Escape') {
      // Some engines leave a focused overflow area still when arrow keys are pressed.
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const step = Math.max(40, Math.round(artwork.clientWidth / 5));
        artwork.scrollLeft += event.key === 'ArrowRight' ? step : -step;
        event.preventDefault();
      }
      return;
    }
    if (event.key === 'Escape') location.hash = slides[current].id;
    else if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
    else return;
    event.preventDefault();
  });
  window.addEventListener('hashchange', showLocation);
  present.hidden = false;
  if (!location.hash && document.body.hasAttribute('data-start-in-presentation')) location.replace('#present-1');
  showLocation();
}

const playbackStyles = `
.playback,.slide-tools .leave,.art-size{display:none}
@media screen{
  .presenting{background:var(--canvas)}
  .presenting>header,.presenting>footer,.presenting main>nav,.presenting .index,.presenting main>section:not(.current){display:none}
  .presenting main{padding-block:clamp(.75rem,3vw,2rem)}
  .presenting .artwork{border:0;border-radius:0}
  .presenting .playback{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:.55rem 1rem;position:sticky;bottom:0;z-index:1;border:0;background:var(--canvas);padding:.5rem 0 max(.5rem,env(safe-area-inset-bottom));margin:.5rem 0 0}
  .segments{grid-column:1/-1;display:flex;gap:clamp(1px,.4vw,4px)}
  .segments span{flex:1;min-width:0;height:3px;background:var(--border)}
  .segments .filled{background:var(--info)}
  .playback button{font:inherit;font-size:.875rem;font-weight:500;border:0;border-radius:999px;padding:.45rem .85rem;min-height:2.25rem;background:var(--text);color:var(--canvas);cursor:pointer}
  .playback button:focus-visible{outline:2px solid var(--info);outline-offset:3px}
  .playback button:first-of-type{justify-self:start}
  .playback button:last-of-type{justify-self:end}
  .playback button:disabled{background:transparent;color:var(--muted);opacity:.55;cursor:default}
  .playback output{font-size:.85rem;font-variant-numeric:tabular-nums}
  .presenting .slide-tools{margin:.25rem 0 0;font-size:.8rem}
  .presenting .slide-tools .leave{display:inline-flex;color:var(--muted)}
}
@media screen and (max-width:34rem){
  .presenting .slide-tools details p{font-size:1rem;line-height:1.6}
  .playback button{min-height:2.75rem}
  .presenting .art-size{display:inline-flex;align-items:center;min-height:2.75rem;color:var(--muted);cursor:pointer}
  .presenting section:has(.art-size :checked) .artwork{overflow-x:auto;overscroll-behavior-x:contain}
  .presenting section:has(.art-size :checked) .artwork svg{width:auto;min-width:100%}
}`;

const playbackScript = '(' + playDeck.toString().replace(/\r\n?/g, '\n') + ')();';
const scriptHash = createHash('sha256').update(playbackScript).digest('base64');

/** Wrap validated renderer output in an offline, accessible deck preview. */
export function previewHtml(title, theme, colors, slides, source, { startInPresentation = false } = {}) {
  const colorProperties = Object.entries(colors)
    .filter(([, value]) => typeof value === 'string')
    .map(([key, value]) => `--${key}:${value}`).join(';');
  const hasInter = slides.some(({ wide }) => diagramUsesInter(wide.svg));
  const fontStyle = hasInter
    ? `@font-face{font-family:"${diagramInterFace}";src:url(${diagramFontData}) format("woff2");font-weight:100 900}`
    : '';
  const single = slides.length === 1;
  const sourceDownload = Buffer.from(source).toString('base64');
  const download = `<a href="data:application/json;base64,${sourceDownload}" download="presentation.json">Download JSON</a>`;
  const navigation = !single
    ? `<nav aria-label="Slides"><ol>${slides.map(({ title }, index) => `<li><a href="#slide-${index + 1}">${esc(title)}</a></li>`).join('')}</ol></nav>`
    : '';
  const sections = slides.map(({ title, transcript, wide, medium, narrow }, index) => `<section id="slide-${index + 1}" aria-labelledby="title-${index + 1}">
  <h2 class="visually-hidden" id="title-${index + 1}"${!single ? ' tabindex="-1"' : ''}>${esc(title)}</h2>
  <div class="artwork">
    ${medium
      ? `<div class="wide">${wide.svg}</div><div class="medium">${medium.svg}</div><div class="narrow">${narrow.svg}</div>`
      : wide.svg}
  </div>
  <div class="slide-tools"><details><summary>Slide transcript</summary><p>${esc(transcript)}</p></details>${!single && !medium ? '<label class="art-size"><input type="checkbox">Enlarge artwork</label>' : ''}${single ? download : `<a class="leave" href="#slide-${index + 1}">Exit presentation</a>`}</div>
</section>`).join('\n');
  const artTitleIsHeading = single && slides[0].title === title;
  const fontNotice = hasInter
    ? `<footer><details><summary>Font license</summary><p>${esc(diagramFontLicense)}</p></details></footer>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none';${!single ? ` script-src 'sha256-${scriptHash}';` : ''} style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
<title>${esc(title)}</title>
<style>
:root{${colorProperties};color-scheme:${theme};font-family:Inter,system-ui,sans-serif}
${fontStyle}
*{box-sizing:border-box}
body{margin:0;background:var(--surface);color:var(--text);line-height:1.5}
header,main,footer{max-width:56rem;margin:auto;padding-inline:clamp(.75rem,4vw,1.5rem)}
header{padding-block:1.25rem;display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap}
header:has(.visually-hidden){padding:0}
header:has(.visually-hidden)+main{padding-top:clamp(.625rem,2vw,1rem)}
h1{max-width:100%;overflow-wrap:anywhere;font-size:clamp(1.125rem,3vw,1.5rem);letter-spacing:-.025em;line-height:1.2;margin:0}
.tools{display:flex;align-items:center;gap:1rem;margin-inline-start:auto;color:var(--muted);font-size:.875rem}
a{color:var(--info);text-underline-offset:.18em}
a:focus-visible,summary:focus-visible{outline:2px solid var(--info);outline-offset:3px}
nav{border-top:1px solid var(--border);padding-block:.875rem .5rem}
nav ol{display:flex;gap:.35rem 1.65rem;flex-wrap:wrap;margin:0;padding-left:1.35rem;font-size:.875rem}
nav li{padding-inline-start:.125rem;overflow-wrap:anywhere}
.index{margin:0 0 1rem;padding:0}
.index summary{font-weight:600;color:var(--text)}
section{margin-block:0 1.75rem;scroll-margin-top:1rem}
.artwork{border:1px solid var(--border);border-radius:.875rem;overflow:hidden;background:var(--canvas)}
.artwork svg{display:block;width:100%;height:auto}
.medium,.narrow{display:none}
details{color:var(--muted);font-size:.875rem}
.slide-tools{display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:0 1rem;margin:.375rem .25rem 0}
.slide-tools details{min-width:0}
.slide-tools>a{display:inline-flex;align-items:center;min-height:2rem;font-size:.875rem}
summary{cursor:pointer;width:fit-content;min-height:2rem;line-height:2rem}
details p{white-space:pre-wrap;overflow-wrap:anywhere;margin:.375rem 0}
footer{padding-bottom:1.5rem}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}${!single ? playbackStyles : ''}
@media screen and (max-width:50rem){.medium{display:block}.wide{display:none}}
@media screen and (max-width:34rem){.narrow{display:block}.medium{display:none}.slide-tools details[open]{flex-basis:100%}}
@media print{
  nav,.tools,.slide-tools,details,footer{display:none}
  body{background:white}
  section{break-inside:avoid}
}
</style>
</head>
<body${!single && startInPresentation ? ' data-start-in-presentation' : ''}>
<header>
  <h1${artTitleIsHeading ? ' class="visually-hidden"' : ''}>${esc(title)}</h1>
  ${single ? '' : `<div class="tools"><span>${slides.length} slides</span><a id="present" href="#present-1" hidden>Present</a>${download}</div>`}
</header>
<main>
${slides.length > 5 ? `<details class="index"><summary>Slide index</summary>${navigation}</details>` : navigation}
${sections}${!single ? `
<nav class="playback" aria-label="Presentation controls" id="playback">
  <div class="segments" aria-hidden="true">${slides.map(() => '<span></span>').join('')}</div>
  <button type="button" id="previous">Previous</button><output id="position" aria-label="Slide position"></output><button type="button" id="next">Next</button>
</nav>` : ''}
</main>
${fontNotice}${!single ? `
<script>${playbackScript}</script>` : ''}
</body>
</html>
`;
}
