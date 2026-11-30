import { expect, test } from '@playwright/test';
import { openStudio, selectFixture } from './studio-page.mjs';

test('small touch viewport exposes the editor and reflowed native preview', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  const studio = await openStudio(page);
  await selectFixture(studio, 'dashboard', 'Platform overview');
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

  await studio.editor.fill('{');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await expect(studio.svgTitle).toHaveText('Platform overview');

  await studio.button('Reset example').tap();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});

test('the controls and preview reflow to a narrow viewport at enlarged text size', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile-'), 'Desktop equivalent viewport and text scaling.');
  await page.setViewportSize({ width: 720, height: 900 });
  const studio = await openStudio(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await studio.editor.focus();
  await expect(studio.editor).toBeFocused();
  await expect(studio.svg).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
