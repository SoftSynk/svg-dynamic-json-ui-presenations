import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { openStudio, studioPage } from './studio-page.mjs';

test('regular examples download their source only when selected', async ({ page }) => {
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const studio = await openStudio(page);
  const dashboardSources = () => requests.filter(path => /\/assets\/dashboard-[\w-]+\.json$/.test(path));
  expect(dashboardSources()).toHaveLength(0);
  await studio.openTemplate('dashboard');
  await expect(studio.svgTitle).toHaveText('Platform overview');
  expect(dashboardSources()).toHaveLength(1);
});

test('screenshot examples load editable artboards and compare to the corresponding capture', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openTemplate('visual-reference');
  await expect(studio.select('Slide').locator('option')).toHaveCount(6);
  await studio.openView();
  await expect(studio.select('Width')).toHaveValue('original');
  await expect(studio.svg).toHaveAttribute('width', '1104');
  await expect(studio.svg).toHaveAttribute('height', '1668');
  await expect(studio.svg.locator('image')).toHaveCount(0);
  await expect(studio.svg.getByText('A. Layout components')).toBeVisible();
  await studio.checkbox('Reference').check();
  const image = page.getByAltText('Source screenshot for the selected slide');
  await expect.poll(() => image.evaluate(element => [element.naturalWidth, element.naturalHeight]))
    .toEqual([1104, 1668]);
  await studio.select('Slide').selectOption('5');
  await expect(studio.svg).toHaveAttribute('height', '604');
  await expect.poll(() => image.evaluate(element => element.naturalHeight)).toBe(604);
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  await studio.select('Theme').selectOption('dark');
  await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', '#171717');
});

test('quality gate opens at its original size and exports its keyboard-controlled state', async ({ page }) => {
  const studio = studioPage(page);
  await page.goto('./?example=engineering-reference&slide=14');
  await expect(studio.svgTitle).toHaveText('Interactive quality gate');
  await expect(studio.select('Slide').locator('option')).toHaveCount(19);
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1368 786');
  await expect(studio.svg.getByText('PASS', { exact: true })).toBeVisible();
  const check = studio.checkbox('Required tests passed');
  await check.focus();
  await check.press('Space');
  await expect(check).toBeFocused();
  await expect(check).toHaveAttribute('aria-checked', 'false');
  await expect(studio.svg.getByText('FAIL', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await studio.button('Export SVG').click();
  const saved = await download;
  const svg = await readFile(await saved.path(), 'utf8');
  expect(svg).toContain('Completion blocked.');
  expect(svg).toContain('data:font/woff2;base64,');
  expect(svg).not.toContain('Completion permitted.');
  await check.press('Space');
  await expect(studio.svg.getByText('PASS', { exact: true })).toBeVisible();
});

test('switching to a reference deck preserves an edit still waiting for autosave', async ({ page }) => {
  const studio = await openStudio(page);
  const edited = (await studio.editor.inputValue()).replace('AI system architecture', 'Edited architecture example');
  await studio.editor.fill(edited);
  await studio.openTemplate('engineering-reference');
  await expect(studio.svgTitle).toHaveText('Engineering Control Plane', { ignoreCase: true });
  await studio.button('Restore draft').click();
  await expect(studio.editor).toHaveValue(edited);
});

test('the architecture patterns load their source, font, and compares only when needed', async ({ page }) => {
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const studio = await openStudio(page);
  const assets = fragment => requests.filter(path => path.includes('/assets/' + fragment));
  expect(assets('architecture-patterns-reference')).toHaveLength(0);
  expect(assets('diagram-font-')).toHaveLength(0);
  await studio.openTemplate('architecture-patterns-reference');
  await expect(studio.select('Slide').locator('option')).toHaveCount(19);
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1536 1058');
  await expect(studio.svg.getByText('Transactional outbox')).toBeVisible();
  await studio.select('Slide').selectOption('17');
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1522 1064');
  await expect(studio.svg.getByText('Final consolidated task', { exact: true })).toBeVisible();
  await expect.poll(() => assets('diagram-font-').length).toBe(1);
  expect(assets('architecture-patterns-reference--')).toHaveLength(0);
  await studio.openView();
  await studio.checkbox('Reference').check();
  const photo = page.getByAltText('Source screenshot for the selected slide');
  await expect.poll(() => photo.evaluate(image => [image.naturalWidth, image.naturalHeight]))
    .toEqual([1522, 1064]);
  expect(assets('architecture-patterns-reference--')).toHaveLength(1);
  await studio.openMoreExports();
  const download = page.waitForEvent('download');
  await studio.button('Export PNG').click();
  const png = await readFile(await (await download).path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([3044, 2128]);
});

test('backend examples retain overlapping strokes and original-size comparisons', async ({ page }) => {
  const studio = studioPage(page);
  await page.goto('./?example=backend-architecture-reference&slide=2');
  await expect(studio.select('Slide').locator('option')).toHaveCount(4);
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1554 856');
  await expect(studio.svg.locator('line[stroke-opacity="0.65"]')).toHaveCount(11);
  await studio.openView();
  await studio.checkbox('Reference').check();
  const image = page.getByAltText('Source screenshot for the selected slide');
  await expect.poll(() => image.evaluate(element => [element.naturalWidth, element.naturalHeight]))
    .toEqual([1554, 856]);
  await studio.select('Slide').selectOption('3');
  await expect(studio.svg).toHaveAttribute('viewBox', '0 0 1552 438');
  await expect(studio.svg.getByText('Snapshot at event 900', { exact: true })).toBeVisible();
  await expect.poll(() => image.evaluate(element => element.naturalHeight)).toBe(438);
});
