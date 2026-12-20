import { readdir, readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { renderPresentation } from '../../rendering-engine/index.mjs';
import { diagramInterFace } from '../../rendering-engine/diagram.mjs';
import { diagramFontData } from '../../playground/diagram-font.generated.mjs';
import { stressPresentation } from './stress-data.mjs';

const exampleDirectory = new URL('../../examples/json/', import.meta.url);
const widths = [360, 840, 1280];
const themes = ['light', 'dark'];

async function renderCatalog() {
  const filenames = (await readdir(exampleDirectory)).filter(name => name.endsWith('.json')).sort();
  const documents = await Promise.all(filenames.map(async filename => ({
    filename,
    doc: JSON.parse(await readFile(new URL(filename, exampleDirectory), 'utf8')),
  })));
  return documents.flatMap(({ filename, doc }) =>
    doc.slides.flatMap((_, slideIndex) =>
      widths.flatMap(width => themes.map(theme => ({
        name: filename.replace(/\.json$/, '') + '-s' + (slideIndex + 1),
        width,
        theme,
        ...renderPresentation(doc, { width, theme, slideIndex }),
      }))),
    ),
  );
}

async function findLayoutDefects(page, rendered) {
  await page.setContent('<!DOCTYPE html><style>body { margin: 0 }</style><main></main>');
  return page.evaluate(async ({ cases, fontFamily, fontData }) => {
    const host = document.querySelector('main');
    const face = new FontFace(fontFamily, `url(${fontData})`, { weight: '100 900' });
    document.fonts.add(await face.load());
    const measure = document.createElement('canvas').getContext('2d');
    const defects = [];
    await document.fonts.ready;
    for (const { name, width, theme, svg } of cases) {
      host.innerHTML = svg;
      const root = host.firstElementChild;
      const boundary = root.getBoundingClientRect();
      const text = [];
      for (const element of root.querySelectorAll('text,rect,path,line,circle')) {
        let box = element.getBoundingClientRect();
        if (element.tagName === 'text' && element.closest('[data-type="diagram"]') && !element.hasAttribute('transform')) {
          // Dense authored lines may share their font's line box. Check ink ascent and descent.
          const style = getComputedStyle(element);
          measure.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
          const ink = measure.measureText(element.textContent);
          const transform = element.getScreenCTM();
          const baseline = new DOMPoint(element.x.baseVal.getItem(0).value, element.y.baseVal.getItem(0).value).matrixTransform(transform).y;
          const top = baseline - ink.actualBoundingBoxAscent * transform.d;
          const bottom = baseline + ink.actualBoundingBoxDescent * transform.d;
          box = new DOMRect(box.left, top, box.width, bottom - top);
        }
        if (box.left < boundary.left - 2 || box.right > boundary.right + 2 ||
            box.top < boundary.top - 2 || box.bottom > boundary.bottom + 2) {
          defects.push({ name, width, theme, drawable: element.tagName, text: element.textContent.slice(0, 60), defect: 'canvas bounds' });
        }
        if (element.tagName === 'text' && box.width > 0 && box.height > 0) {
          text.push({ box, label: element.textContent.trim().slice(0, 60) });
        }
      }
      text.sort((a, b) => a.box.top - b.box.top);
      for (let first = 0; first < text.length; first++) {
        const earlier = text[first];
        for (let next = first + 1; next < text.length; next++) {
          const later = text[next];
          if (later.box.top >= earlier.box.bottom) break;
          const across = Math.min(earlier.box.right, later.box.right) - Math.max(earlier.box.left, later.box.left);
          const down = Math.min(earlier.box.bottom, later.box.bottom) - later.box.top;
          // SVG font bounds include whitespace around ink. Require a meaningful intersection.
          const smaller = Math.min(earlier.box.width * earlier.box.height, later.box.width * later.box.height);
          if (across > 4 && down > 3 && across * down / smaller > 0.20) {
            defects.push({ name, width, theme, labels: [earlier.label, later.label], defect: 'label overlap' });
          }
        }
      }
    }
    return defects;
  }, { cases: rendered, fontFamily: diagramInterFace, fontData: diagramFontData });
}

async function captureCatalog(page, cases, info) {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.setContent(`<!DOCTYPE html><style>
    body { margin: 18px; background: #ececec; font: 12px ui-monospace, monospace; }
    h1 { font: 600 20px system-ui, sans-serif; }
    main { columns: 5; gap: 12px; }
    figure { break-inside: avoid; margin: 0 0 12px; }
    figcaption { padding: 5px 3px; }
    svg { display: block; width: 100%; height: auto; border: 1px solid #ccc; }
  </style><h1></h1><main></main>`);
  for (const width of widths) {
    for (const theme of themes) {
      const variants = cases.filter(entry => entry.width === width && entry.theme === theme);
      await page.evaluate(({ width, theme, variants }) => {
        document.querySelector('h1').textContent = `Catalog · ${width} px · ${theme}`;
        document.querySelector('main').replaceChildren(...variants.map(({ name, svg }) => {
          const figure = document.createElement('figure');
          const caption = document.createElement('figcaption');
          caption.textContent = name;
          figure.innerHTML = svg;
          figure.prepend(caption);
          return figure;
        }));
      }, { width, theme, variants });
      await page.screenshot({
        path: info.outputPath(`catalog-${width}-${theme}.png`),
        fullPage: true,
        animations: 'disabled',
      });
    }
  }
}

test('catalog renders all slides and components at 360, 840 and 1280 in both themes', async ({ page, browserName }, info) => {
  const catalog = await renderCatalog();
  expect(catalog.length).toBeGreaterThanOrEqual(228);
  const stress = {
    name: 'stress',
    width: 360,
    theme: 'light',
    ...renderPresentation(stressPresentation(), { width: 360 }),
  };
  const defects = await findLayoutDefects(page, [...catalog, stress]);
  await info.attach('native-svg-geometry.json', {
    body: JSON.stringify({ catalogCases: catalog.length, stressCases: 1, defects }, null, 2),
    contentType: 'application/json',
  });
  expect(defects.slice(0, 12)).toEqual([]);
  if (browserName === 'chromium' && process.env.STUDIO_CAPTURE_CATALOG === '1') {
    await captureCatalog(page, catalog, info);
  }
});

test('screen controls and records wrap wide Latin and Unicode labels without collisions', async ({ page }) => {
  const source = JSON.parse(await readFile(new URL('app-screen-patterns.json', exampleDirectory), 'utf8'));
  const cases = ['m', 'w', 'ǅ', 'Й'].flatMap(char => {
    const doc = structuredClone(source);
    const { props: chrome, children: [{ props: list }] } = doc.slides[0].root;
    const long = char.repeat(30);
    Object.assign(chrome, { brand: long, navigation: [long, 'Next', 'Settings'], activeNav: 0, action: long });
    Object.assign(list, {
      tabs: [long, 'Next'], search: long, filter: long, summary: long, pagination: long,
      rows: [{ title: long, description: long, status: long, icon: 'box' }],
    });
    return [320, 552, 600, 840].map(width => ({
      name: char, theme: 'light', ...renderPresentation(doc, { width }),
    }));
  });
  expect(await findLayoutDefects(page, cases)).toEqual([]);
});
