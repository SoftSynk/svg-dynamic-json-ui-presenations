import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { openStudio, studioPage } from './studio-page.mjs';

test('desktop preview focus is keyboard-operable and preserves the source draft', async ({ page }) => {
  const studio = await openStudio(page);
  await expect(studio.editor).toBeVisible();
  const input = (await studio.editor.inputValue()).replace('AI system architecture', 'Workspace draft');
  await studio.editor.fill(input);
  await expect(studio.svgTitle).toHaveText('Workspace draft');

  const focus = studio.button('Focus preview');
  await expect(focus).toBeVisible();
  await focus.focus();
  await focus.press('Enter');
  await expect(studio.editor).toBeHidden();
  await expect(studio.template).toBeVisible();
  await expect(studio.svgTitle).toHaveText('Workspace draft');

  const showSource = studio.button('Show source panel');
  await expect(showSource).toBeFocused();
  await showSource.press('Enter');
  await expect(studio.editor).toBeVisible();
  await expect(studio.editor).toHaveValue(input);
});

test('desktop preview controls fit when text is enlarged', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  const studio = await openStudio(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect(studio.select('Aspect')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

  await studio.select('Aspect').focus();
  await expect(studio.select('Aspect')).toBeFocused();
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});

test('canvas zoom preserves SVG export dimensions and does not widen the page', async ({ page }) => {
  const studio = studioPage(page);
  await page.goto('./?example=backend-architecture-reference&slide=2');
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1554 856');
  const zoom = studio.select('Canvas zoom');
  await expect(zoom).toHaveValue('fit');
  const originalSize = await studio.svg.boundingBox();
  const original = await studio.svg.evaluate(svg => svg.outerHTML);

  await zoom.selectOption('200');
  await expect.poll(async () => (await studio.svg.boundingBox())?.width).toBeGreaterThan(3000);
  await expect(studio.svg).toHaveAttribute('width', '1554');
  await expect(studio.svg).toHaveAttribute('height', '856');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

  const downloadPromise = page.waitForEvent('download');
  await studio.button('Export SVG').click();
  const svg = await readFile(await (await downloadPromise).path(), 'utf8');
  expect(await page.evaluate(markup => {
    const root = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
    return [root.getAttribute('width'), root.getAttribute('height'), root.getAttribute('viewBox')];
  }, svg)).toEqual(['1554', '856', '0 0 1554 856']);
  expect(await studio.svg.evaluate(svgElement => svgElement.outerHTML)).toBe(original);

  await zoom.selectOption('fit');
  await expect.poll(async () => (await studio.svg.boundingBox())?.width).toBeCloseTo(originalSize.width, 0);
});

test('screenshot comparison shares a display scale and can overlay at adjustable opacity', async ({ page }) => {
  const studio = studioPage(page);
  await page.goto('./?example=backend-architecture-reference&slide=2');
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1554 856');
  await studio.checkbox('Reference').check();
  const image = page.getByAltText('Source screenshot for the selected slide');
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBe(1554);

  async function difference(property) {
    const [art, source] = await Promise.all([studio.svg.boundingBox(), image.boundingBox()]);
    if (!art || !source) return Infinity;
    return Math.abs(art[property] - source[property]);
  }

  await expect.poll(() => difference('width')).toBeLessThanOrEqual(2);
  await expect.poll(() => difference('height')).toBeLessThanOrEqual(3);
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  await expect.poll(() => difference('width')).toBeLessThanOrEqual(2);
  await expect.poll(() => difference('height')).toBeLessThanOrEqual(3);

  await studio.select('Width').selectOption('original');
  const mode = studio.select('Comparison mode');
  await expect(mode).toBeVisible();
  await mode.selectOption({ label: 'Overlay' });
  await expect.poll(() => difference('x')).toBeLessThanOrEqual(2);
  await expect.poll(() => difference('y')).toBeLessThanOrEqual(2);
  await expect.poll(() => difference('width')).toBeLessThanOrEqual(2);
  await expect.poll(() => difference('height')).toBeLessThanOrEqual(3);

  const opacity = page.getByRole('slider', { name: 'Reference opacity' });
  await expect(opacity).toBeVisible();
  const imageOpacity = () => image.evaluate(element => {
    let value = 1;
    for (let layer = element; layer; layer = layer.parentElement) {
      value *= Number(getComputedStyle(layer).opacity);
    }
    return value;
  });
  await opacity.focus();
  await opacity.press('Home');
  await expect(opacity).toBeFocused();
  await expect(opacity).toHaveAttribute('aria-valuetext', '0%');
  await expect.poll(imageOpacity).toBe(0);
  await opacity.press('End');
  await expect(opacity).toHaveAttribute('aria-valuetext', '100%');
  await expect.poll(imageOpacity).toBe(1);

  await mode.selectOption({ label: 'Side by side' });
  await expect.poll(() => difference('x')).toBeGreaterThan(100);
});
