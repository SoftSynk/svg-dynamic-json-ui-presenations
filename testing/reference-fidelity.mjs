import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { chromium } from '@playwright/test';
import { renderNormalized, parsePresentation, normalize } from '../rendering-engine/index.mjs';
import { diagramInterFace } from '../rendering-engine/diagram.mjs';
import { diagramFontData } from '../playground/diagram-font.generated.mjs';
import { referenceDeck } from '../examples/reference-scenes/deck.mjs';

const root = new URL('../', import.meta.url);
const [deckId, directory, sceneModule, first = '1'] = process.argv.slice(2);
const output = resolve(directory || 'testing/test-results/reference-fidelity');
const firstSlide = Number(first);
if (!/^[a-z0-9-]+-reference$/.test(deckId ?? '') || (sceneModule && !/^[a-z0-9-]+$/.test(sceneModule)) ||
    !Number.isInteger(firstSlide) || firstSlide < 1) {
  throw new Error('Usage: node testing/reference-fidelity.mjs <deck-id> [output-dir] [scene-module first-slide-number]');
}
const doc = sceneModule
  ? normalize(referenceDeck(deckId, (await import(new URL(`examples/reference-scenes/${sceneModule}.mjs`, root))).default))
  : parsePresentation(await readFile(new URL(`examples/json/${deckId}.json`, root), 'utf8'));

await mkdir(output, { recursive: true });
const browser = await chromium.launch();
const reports = [];
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  await page.setContent('<!doctype html><style>body { margin: 0 } svg { display: block }</style><main></main>');
  await page.evaluate(async ({ family, data }) => {
    const font = new FontFace(family, `url(${data})`, { weight: '100 900' });
    document.fonts.add(await font.load());
  }, { family: diagramInterFace, data: diagramFontData });
  for (let slideIndex = 0; slideIndex < doc.slides.length; slideIndex++) {
    const number = slideIndex + firstSlide;
    const name = `${deckId}--s${number}`;
    const original = await readFile(new URL(`reference-assets/screenshots/${name}.png`, root));
    const { svg, width, height } = renderNormalized(doc, { width: 'original', theme: 'light', slideIndex });
    assert.deepEqual([width, height], [original.readUInt32BE(16), original.readUInt32BE(20)], name);
    await page.setViewportSize({ width, height });
    await page.evaluate(svg => { document.querySelector('main').innerHTML = svg; }, svg);
    await page.evaluate(() => document.fonts.ready);
    const raster = await page.screenshot({ path: join(output, `${name}.png`), animations: 'disabled' });
    const score = await page.evaluate(async ({ source, actual, width, height }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { colorSpace: 'srgb', willReadFrequently: true });
      async function rgba(data) {
        const image = new Image();
        image.src = 'data:image/png;base64,' + data;
        await image.decode();
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, width, height).data;
      }
      const expected = await rgba(source);
      const rendered = await rgba(actual);
      let absolute = 0, near = 0, inkPixels = 0, inkAbsolute = 0;
      for (let offset = 0; offset < expected.length; offset += 4) {
        const red = Math.abs(expected[offset] - rendered[offset]);
        const green = Math.abs(expected[offset + 1] - rendered[offset + 1]);
        const blue = Math.abs(expected[offset + 2] - rendered[offset + 2]);
        const difference = red + green + blue;
        absolute += difference;
        if (Math.max(red, green, blue) <= 4) near++;
        if (Math.min(expected[offset + 1], rendered[offset + 1]) < 180) {
          inkPixels++;
          inkAbsolute += difference;
        }
      }
      const pixels = width * height;
      return {
        meanRgbError: +(absolute / (3 * pixels)).toFixed(3),
        pixelsWithinFourPercent: +(100 * near / pixels).toFixed(2),
        inkMeanRgbError: inkPixels ? +(inkAbsolute / (3 * inkPixels)).toFixed(3) : 0,
      };
    }, { source: original.toString('base64'), actual: raster.toString('base64'), width, height });
    const row = { slide: number, title: doc.slides[slideIndex].title, width, height, ...score };
    reports.push(row);
    console.log(`${name}: ${width} × ${height}, mean RGB error ${score.meanRgbError}`);
  }
  await writeFile(join(output, 'fidelity.json'), JSON.stringify(reports, null, 2) + '\n');
} finally {
  await browser.close();
}
