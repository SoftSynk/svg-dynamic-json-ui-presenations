import { expect, test } from '@playwright/test';
import { openStudio, selectFixture, studioPage } from './studio-page.mjs';
import { componentList } from '../../frontend/interactive/components.mjs';
import { contracts } from '../../rendering-engine/contract.generated.mjs';

function fitsViewport(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

test('touch HTML selection persists through a workspace switch',async({page},info)=>{
  test.skip(!info.project.name.startsWith('mobile-'),'Touch browser only.');
  await page.setViewportSize({width:320,height:760});
  await page.goto('./?mode=html&example=request-volume');
  const inner=page.frameLocator('.interactive-frame');
  await inner.getByRole('button',{name:'30 days'}).tap();
  await expect(inner.locator('.value')).toHaveText('43,140');
  await expect(page.locator('.export-scope')).toContainText('Selected player 30 rows');
  await page.getByRole('button',{name:'Presentation JSON'}).tap();
  await page.getByRole('button',{name:'Interactive HTML'}).tap();
  await expect(inner.locator('.value')).toHaveText('43,140');
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button',{name:/^Library(?! home)/}).tap();
  const dialog = page.locator('.studio-library');
  const dialogFits = () => dialog.evaluate(node => node.scrollWidth <= node.clientWidth + 1
    && node.getBoundingClientRect().right <= window.innerWidth + 1);
  await expect(dialog.locator('.library-count')).toHaveText('22 templates');
  await expect.poll(dialogFits).toBe(true);
  await dialog.getByRole('button', { name: 'Components', exact: true }).tap();
  const allComponents = componentList.length + Object.keys(contracts).length;
  await expect(dialog.locator('.library-count')).toHaveText(allComponents + ' components');
  const category = dialog.getByRole('combobox', { name: 'Category' });
  await category.selectOption('Time and diagnostics');
  await expect(category).toHaveValue('Time and diagnostics');
  await expect(page.locator('[data-entry="html:date-range"]')).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('calendar');
  await page.locator('[data-entry="html:calendar"]').tap();
  await expect(dialog.frameLocator('iframe[title="Calendar preview"]').getByRole('button').first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Copy block JSON', exact: true })).toBeEnabled();
  await expect.poll(dialogFits).toBe(true);
  expect(await fitsViewport(page)).toBe(true);
  await dialog.getByRole('button', { name: 'Open example in editor', exact: true }).tap();
  await expect(dialog).not.toBeVisible();
  await expect(inner.locator('h1')).toHaveText('Calendar');
  expect(await fitsViewport(page)).toBe(true);
});

test('tablet workspace format and companion controls fit with draft recovery available', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  await page.setViewportSize({ width: 681, height: 900 });
  await page.addInitScript(() => sessionStorage.setItem('visual-presentation-unfinished-v1', '{"title":"Unfinished"'));
  const studio = await openStudio(page);
  await expect(studio.button('Recover unfinished edit')).toBeVisible();

  const formats = page.getByRole('group', { name: 'Workspace format' });
  const companion = studio.button('Open HTML companion');
  await expect(formats).toBeInViewport({ ratio: 1 });
  await expect(companion).toBeInViewport({ ratio: 1 });
  const [modes, action] = await Promise.all([formats.boundingBox(), companion.boundingBox()]);
  const overlapWidth = Math.min(modes.x + modes.width, action.x + action.width) - Math.max(modes.x, action.x);
  const overlapHeight = Math.min(modes.y + modes.height, action.y + action.height) - Math.max(modes.y, action.y);
  expect(Math.min(overlapWidth, overlapHeight), 'workspace format and companion overlap').toBeLessThanOrEqual(0);
});

test('touch workspace opens in Preview and preserves source across pane switches', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  const studio = await openStudio(page);
  await expect(studio.template).toBeVisible();
  await expect(studio.button('Preview')).toHaveAttribute('aria-pressed', 'true');
  await expect(studio.editor).toBeHidden();
  await expect(studio.svg).toBeInViewport();

  await selectFixture(studio, 'dashboard', 'Platform overview');
  await studio.openView();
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

test('preview settings and canvas fit in both interface themes at 320px', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'This check uses touch device profiles.');
  await page.setViewportSize({ width: 320, height: 760 });
  await page.emulateMedia({ colorScheme: 'light' });
  const studio = await openStudio(page);
  for (const theme of ['light', 'dark']) {
    await expect(page.locator('.studio')).toHaveAttribute('data-theme', theme);
    await studio.button('View').tap();
    await expect(studio.select('Width')).toBeInViewport();
    await studio.select('Theme').selectOption(theme);
    expect(await fitsViewport(page)).toBe(true);
    await studio.button('View').tap();
    await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', theme === 'dark' ? '#171717' : '#ffffff');
    await expect(studio.svg).toBeInViewport();
    await expect(studio.select('Canvas zoom')).toHaveValue('fit');
    expect(await fitsViewport(page)).toBe(true);
    if (theme === 'light') await studio.button('Dark interface').tap();
  }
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
  await studio.openView();
  for (const select of [studio.template, studio.button('View'), ...['Slide', 'Width', 'Theme', 'Aspect'].map(studio.select)]) {
    expect((await select.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await studio.button('View').tap();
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
  await studio.openView();
  await studio.select('Width').selectOption('840');
  await studio.button('View').tap();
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

test('touch users select a library section, preview a block and reach the editor', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'Touch browser only.');
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('./');
  const section = page.getByRole('combobox', { name: 'Library section' });
  await expect(section).toBeVisible();
  await section.selectOption('html-components');
  await expect(page).toHaveURL(/#html-components$/);
  await expect(section).toHaveValue('html-components');
  const category = page.getByRole('combobox', { name: 'Category' });
  await category.selectOption('Time and diagnostics');
  await expect(category).toHaveValue('Time and diagnostics');
  expect(await fitsViewport(page)).toBe(true);

  const search = page.getByRole('searchbox', { name: 'Search library' });
  await search.fill('calendar');
  const calendar = page.locator('[data-entry="html:calendar"]');
  await calendar.tap();
  const dialog = page.getByRole('dialog', { name: 'Calendar' });
  const frame = dialog.locator('iframe[title="Calendar preview"]');
  await expect(frame).toBeVisible();
  await expect(frame).toHaveAttribute('sandbox', 'allow-scripts');
  const box = await dialog.boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(321);
  expect(await fitsViewport(page)).toBe(true);

  await dialog.getByRole('button', { name: 'Close preview', exact: true }).tap();
  await expect(dialog).toBeHidden();
  await expect(calendar).toBeFocused();
  await page.getByRole('button', { name: 'Open editor', exact: true }).tap();
  await expect(page.getByRole('group', { name: 'Workspace format' })).toBeVisible();
  await page.getByRole('button', { name: 'Library home', exact: true }).tap();
  await expect(section).toHaveValue('html-components');
  await expect(category).toHaveValue('Time and diagnostics');
  await expect(search).toHaveValue('calendar');
  expect(await fitsViewport(page)).toBe(true);
});

test('a narrow deck preview scrolls at 200% text size', async ({ page }, info) => {
  test.skip(!info.project.name.startsWith('mobile-'), 'Touch browser only.');
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto('./#json-templates');
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const trigger = page.locator('[data-entry="json:illustrated-architecture"]');
  await trigger.tap();

  const dialog = page.getByRole('dialog', { name: 'An illustrated architecture walkthrough' });
  const image = dialog.getByRole('img', { name: /preview, slide 2 of 3$/ });
  await dialog.getByRole('button', { name: 'Next slide' }).tap();
  await expect(image).toHaveAttribute('src', /^blob:/);
  await image.scrollIntoViewIfNeeded();
  await expect(image).toBeInViewport();
  await expect.poll(() => image.evaluate(node => {
    const { left, top, width, height } = node.getBoundingClientRect();
    return document.elementFromPoint(left + width / 2, top + height / 2) === node;
  })).toBe(true);

  const close = dialog.getByRole('button', { name: 'Close preview' });
  await close.scrollIntoViewIfNeeded();
  await close.tap();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});
