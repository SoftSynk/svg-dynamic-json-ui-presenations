import { diagramInterFace, diagramUsesInter } from '../rendering-engine/diagram.mjs';
import { esc } from '../rendering-engine/primitives.mjs';
import { diagramFontData, diagramFontLicense } from './diagram-font.generated.mjs';

const fontSource = `url(${diagramFontData}) format("woff2")`;
const fontCss = `@font-face{font-family:"${diagramInterFace}";src:${fontSource};font-weight:100 900}`;
let fontReady;

/** Load the local font on the first render that uses it. */
export function loadDiagramFont() {
  if (fontReady || typeof FontFace !== 'function') return fontReady;
  const font = new FontFace(diagramInterFace, fontSource, { weight: '100 900' });
  document.fonts.add(font);
  fontReady = font.load().catch(() => { document.fonts.delete(font); });
  return fontReady;
}

/** @param {string} svg SVG produced by the validated rendering engine. */
export function withDiagramFont(svg) {
  if (!diagramUsesInter(svg)) return svg;
  return svg.replace('</desc>', () => `</desc><style>${fontCss}</style><metadata>${esc(diagramFontLicense)}</metadata>`);
}
