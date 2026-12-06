import { expect, test } from '@playwright/test';
import { openStudio, selectFixture, studioPage } from './studio-page.mjs';

function fitsViewport(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

test('touch workspace opens in Preview and preserves source across pane switches', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  const studio = await openStudio(page);
  await expect(studio.template).toBeVisible();
  await expect(studio.button('Preview')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.editor).toBeHidden();
  await expect(studio.svg).toBeInViewport();

  await selectFixture(studio, 'dashboard', 'Platform overview');
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  expect(await fitsViewport(page)).toBe(true);

  await studio.button('Source').tap();
  await expect(studio.button('Source')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.template).toBeVisible();
  await expect(studio.editor).toBeVisible();
  await expect(studio.svg).toBeHidden();
  await studio.editor.fill('{');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');

  await studio.button('Preview').tap();
  await expect(studio.editor).toBeHidden();
  await expect(studio.svg).toBeVisible();
  await expect(studio.svgTitle).toHaveText('Platform overview');

  await studio.button('Source').tap();
  await expect(studio.editor).toHaveValue('{');
  page.once('dialog', dialog => dialog.accept());
  await studio.button('Reset example').tap();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  expect(await fitsViewport(page)).toBe(true);
});

test('both workspace panes reflow at enlarged text size and remain keyboard-operable', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile-'), 'Desktop equivalent viewport and text scaling.');
  await page.setViewportSize({ width: 720, height: 900 });
  const studio = await openStudio(page);
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  await expect(studio.svg).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);

  const source = studio.button('Source');
  await expect(source).toBeVisible();
  await source.focus();
  await source.press('Enter');
  await studio.editor.focus();
  await expect(studio.editor).toBeFocused();
  expect(await fitsViewport(page)).toBe(true);

  const preview = studio.button('Preview');
  await preview.focus();
  await preview.press('Enter');
  await expect(studio.svg).toBeVisible();
  await expect(studio.editor).toBeHidden();
  expect(await fitsViewport(page)).toBe(true);
});

test('quality gate has usable touch controls at the narrowest viewport', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  await page.setViewportSize({ width: 320, height: 760 });
  const studio = studioPage(page);
  await page.goto('./?example=engineering-reference&slide=14');
  await expect(studio.svg.getByText('PASS', { exact: true })).toBeVisible();
  for (const select of [studio.template, ...['Slide', 'Width', 'Theme', 'Aspect'].map(studio.select)]) {
    expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  const check = studio.checkbox('Required tests passed');
  await expect(check).toHaveCount(1);
  await expect(check).toBeChecked();
  const hasTouchTarget = await check.evaluate(control => {
    const labels = control instanceof HTMLInputElement ? Array.from(control.labels ?? []) : [];
    return [control, ...labels].some(element => {
      const { width, height } = element.getBoundingClientRect();
      return width >= 44 && height >= 44;
    });
  });
  expect(hasTouchTarget).toBe(true);

  await check.tap();
  await expect(check).not.toBeChecked();
  await expect(studio.svg.getByText('FAIL', { exact: true })).toBeVisible();
  await check.tap();
  await expect(studio.svg.getByText('PASS', { exact: true })).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
});

test('a narrow tall diagram check remeasures on resize and updates the transcript', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  await page.setViewportSize({ width: 320, height: 760 });
  const studio = await openStudio(page);
  await studio.button('Source').tap();
  await studio.editor.fill(JSON.stringify({
    version: '1.0', title: 'Review', slides: [{ id: 'slide', root: {
      id: 'diagram', type: 'diagram', props: {
        width: 400, height: 240, fullBleed: true,
        checks: [{ id: 'review', label: 'Review complete', x: 10, y: 10, width: 48, height: 120 }],
        elements: [{ type: 'text', text: 'Review complete', x: 10, y: 30, size: 20 }],
      },
    } }],
  }));
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await studio.button('Preview').tap();
  await studio.select('Width').selectOption('840');
  const check = studio.checkbox('Review complete');
  await expect(check).toHaveCount(1);
  await expect(page.locator('.diagram-control-list')).toBeVisible();
  const target = await check.boundingBox();
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  await check.focus();
  await check.press('Space');
  await expect(check).not.toBeChecked();
  await studio.details('Accessible text / data').tap();
  await expect(page.getByLabel('Presentation transcript')).toContainText('Review complete (unchecked)');
  await check.focus();
  await page.setViewportSize({ width: 660, height: 760 });
  await expect(page.locator('.diagram-controls').getByRole('checkbox')).toBeVisible();
  await expect(check).toHaveCount(1);
  await expect(check).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.getByLabel('Presentation transcript')).toContainText('Review complete (checked)');
  await page.setViewportSize({ width: 320, height: 760 });
  await expect(page.locator('.diagram-control-list')).toBeVisible();
  await expect(check).toBeFocused();
});
