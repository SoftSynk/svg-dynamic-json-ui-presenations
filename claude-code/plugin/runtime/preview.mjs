import { diagramInterFace, diagramUsesInter } from './vendor/rendering-engine/diagram.mjs';
import { esc } from './vendor/rendering-engine/primitives.mjs';
import { diagramFontData, diagramFontLicense } from './vendor/playground/diagram-font.generated.mjs';

/** Wrap validated renderer output in an offline, accessible deck preview. */
export function previewHtml(title, theme, colors, slides, source) {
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
  <h2 class="visually-hidden" id="title-${index + 1}">${esc(title)}</h2>
  <div class="artwork">
    ${medium
      ? `<div class="wide">${wide.svg}</div><div class="medium">${medium.svg}</div><div class="narrow">${narrow.svg}</div>`
      : wide.svg}
  </div>
  <div class="slide-tools"><details><summary>Slide transcript</summary><p>${esc(transcript)}</p></details>${single ? download : ''}</div>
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
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src data:; base-uri 'none'; form-action 'none'">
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
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media screen and (max-width:50rem){.medium{display:block}.wide{display:none}}
@media screen and (max-width:34rem){.narrow{display:block}.medium{display:none}.slide-tools details[open]{flex-basis:100%}}
@media print{
  nav,.tools,.slide-tools,details,footer{display:none}
  body{background:white}
  section{break-inside:avoid}
}
</style>
</head>
<body>
<header>
  <h1${artTitleIsHeading ? ' class="visually-hidden"' : ''}>${esc(title)}</h1>
  ${single ? '' : `<div class="tools"><span>${slides.length} slides</span>${download}</div>`}
</header>
<main>
${slides.length > 5 ? `<details class="index"><summary>Slide index</summary>${navigation}</details>` : navigation}
${sections}
</main>
${fontNotice}
</body>
</html>
`;
}
