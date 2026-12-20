import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { createCatalog } from '../../studio/catalog.mjs';
import templates from '../../templates/registry.json' with { type: 'json' };
import deck from '../../examples/json/deck.json' with { type: 'json' };
import table from '../../examples/json/component-table.json' with { type: 'json' };
import { htmlEntries } from '../../frontend/interactive/catalog.mjs';
import { componentList } from '../../frontend/interactive/components.mjs';
import { studioPage } from './studio-page.mjs';

const json = createCatalog(templates).entries;
const groups = [
  ['json-components', 'JSON components', json.filter(entry => entry.category === 'component').map(entry => 'json:' + entry.id)],
  ['json-templates', 'JSON reference templates', templates.map(entry => 'json:' + entry.id)],
  ['html-components', 'HTML components', componentList.map(entry => 'html:' + entry.type)],
  ['html-templates', 'HTML reference templates', htmlEntries.filter(entry => entry.group === 'composition').map(entry => 'html:' + entry.id)],
];

const cards = page => page.locator('button[data-entry]');
const card = (page, key) => page.locator('button[data-entry="' + key + '"]');
const search = page => page.getByRole('searchbox', { name: 'Search library' });
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const preview = page => page.getByRole('dialog').filter({
  has: button(page, 'Close preview'),
});
const frame = (dialog, title) => dialog.locator('iframe[title="' + title + ' preview"]');
const workspaceFrame = page => page.frameLocator('iframe.interactive-frame');
const keys = page => cards(page).evaluateAll(nodes => nodes.map(node => node.dataset.entry).sort());

async function expectScope(page, scope) {
  const visible = groups.filter(([id]) => scope === 'all' || id === scope || id.startsWith(scope + '-'));
  await expect.poll(() => keys(page), scope + ' cards').toEqual(visible.flatMap(([, , entries]) => entries).sort());
  const nav = page.getByRole('navigation', { name: 'Library', exact: true });
  await expect(nav.locator('[aria-current="page"]')).toHaveAttribute('href', scope === 'all' ? '#' : '#' + scope);
  for (const [, title] of visible) {
    await expect(page.getByRole('region', { name: title, exact: true })).toBeVisible();
  }
}

test('library navigation shows the exact catalog keys in every scope', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1, name: 'Studio library' })).toBeVisible();
  await expect(studioPage(page).editor).toHaveCount(0);
  await expectScope(page, 'all');
  await page.evaluate(() => { window.__sameLibraryDocument = true; });
  const nav = page.getByRole('navigation', { name: 'Library', exact: true });
  for (const scope of ['json', 'json-components', 'json-templates', 'html', 'html-components', 'html-templates']) {
    await nav.locator('a[href="#' + scope + '"]').click();
    await expect(page).toHaveURL(new RegExp('#' + scope + '$'));
    await expectScope(page, scope);
  }
  await page.goBack();
  await expectScope(page, 'html-components');
  await page.goForward();
  await expectScope(page, 'html-templates');
  await button(page.getByRole('navigation', { name: 'Breadcrumb' }), 'Library').click();
  await expectScope(page, 'all');
  expect(await page.evaluate(() => window.__sameLibraryDocument)).toBe(true);
  await page.goto('./#unknown');
  await expectScope(page, 'all');
});

test('search supports a keyboard shortcut, case-insensitive matching and scoped results', async ({ page }) => {
  await page.goto('./#json-components');
  await expectScope(page, 'json-components');
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await search(page).fill('table');
  await expect(card(page, 'json:component-table')).toBeVisible();
  const narrowed = await keys(page);
  const [, , components] = groups[0];
  expect(narrowed.length).toBeLessThan(components.length);
  expect(narrowed.every(key => components.includes(key))).toBe(true);
  await search(page).fill('TABLE');
  await expect.poll(() => keys(page)).toEqual(narrowed);
  await search(page).fill('no-library-matches-zzz');
  await expect(page.getByRole('heading', { name: 'No matches' })).toBeVisible();
  await expect(cards(page)).toHaveCount(0);
  await button(page, 'Clear search').click();
  await expect(search(page)).toBeFocused();
  await expectScope(page, 'json-components');
});

test('list view and previews follow filtered results and survive an editor visit', async ({ page }) => {
  await page.goto('./#json-components');
  const category = page.getByRole('combobox', { name: 'Category' });
  await category.selectOption('Data display');
  await button(page, 'List view').click();
  const filtered = await keys(page);
  expect(filtered).toEqual(['chart', 'metric', 'progress', 'record-list', 'table'].map(id => 'json:component-' + id));
  const [first, second] = await cards(page).evaluateAll(nodes => nodes.map(node => node.dataset.entry));
  const secondTitle = await card(page, second).locator('.home-card-title').textContent();
  await card(page, first).press('Enter');
  const dialog = preview(page);
  await expect(button(dialog, 'Previous item')).toBeDisabled();
  await button(dialog, 'Next item').click();
  await expect(dialog).toHaveAccessibleName(secondTitle);
  await page.keyboard.press('Escape');
  await expect(card(page, second)).toBeFocused();

  await search(page).fill('table');
  await button(page, 'Open editor').click();
  await button(page, 'Library home').click();
  await expect(search(page)).toHaveValue('table');
  await expect(category).toHaveValue('Data display');
  await expect(button(page, 'List view')).toHaveAttribute('aria-pressed', 'true');
  await expect(card(page, 'json:component-table')).toBeVisible();
  await search(page).fill('no matches here');
  await button(page, 'Clear filters').click();
  await expectScope(page, 'json-components');
  await category.selectOption('Content');
  await page.locator('a[href="#html-components"]').click();
  await expect(category).toHaveValue('');
  await button(page, 'Grid view').click();
  await expectScope(page, 'html-components');
});

test('first editor visit follows the library format, then resumes that workspace', async ({ page }) => {
  await page.goto('./#html-components');
  await button(page, 'Open editor').click();
  await expect(page.locator('#html-source')).toBeVisible();
  await button(page, 'Library home').click();
  await page.locator('a[href="#json"]').click();
  await button(page, 'Open editor').click();
  await expect(page.locator('#html-source')).toBeVisible();
});

test('editor deep links remain available', async ({ page }) => {
  const studio = studioPage(page);
  for (const [route, ready] of [
    ['./?mode=json', () => expect(studio.editor).toBeVisible()],
    ['./?example=dashboard', () => expect(studio.svgTitle).toHaveText('Platform overview')],
    ['./?example=deck&slide=2', () => expect(studio.svgTitle).toHaveText('Architectural trade-offs')],
    ['./?mode=html&example=request-volume', () => expect(workspaceFrame(page).locator('h1')).toHaveText('Request volume')],
  ]) {
    await page.goto(route);
    await ready();
    await expect(search(page)).toHaveCount(0);
    await expect(button(page, 'Library home')).toBeVisible();
  }
});

test('component preview copies the exact block, returns focus and can open the editor', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => { window.copiedBlock = text; } } });
  });
  await page.goto('./#json-components');
  const trigger = card(page, 'json:component-table');
  await trigger.press('Enter');
  const dialog = preview(page);
  const close = button(dialog, 'Close preview');
  await expect(close).toBeFocused();
  const image = dialog.getByRole('img', { name: 'Table preview' });
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  await button(dialog, 'Copy block JSON').click();
  await expect.poll(() => page.evaluate(() => window.copiedBlock)).toBe(JSON.stringify(table.slides[0].root, null, 2));
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/#json-components$/);

  await trigger.click();
  await button(dialog, 'Open example in editor').click();
  await expect(page).toHaveURL(/[?&]example=component-table(?:&|$)/);
  await expect(studioPage(page).status).toHaveAttribute('data-state', 'valid');
  await expect(search(page)).toHaveCount(0);
});

test('HTML quick preview runs an interactive sandbox and removes it when closed', async ({ page }) => {
  await page.goto('./#html-components');
  const trigger = card(page, 'html:request-volume');
  await trigger.click();
  const dialog = preview(page);
  const player = frame(dialog, 'Request volume');
  await expect(player).toHaveAttribute('sandbox', 'allow-scripts');
  await button(player.contentFrame(), '30 days').click();
  await expect(player.contentFrame().locator('.value')).toHaveText('43,140');
  await expect(button(dialog, 'Copy block JSON')).toBeEnabled();
  await button(dialog, 'Close preview').click();
  await expect(page.locator('iframe')).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect(page).toHaveURL(/#html-components$/);
});

test('JSON deck and HTML templates preview before opening in the editor', async ({ page }) => {
  await page.goto('./#json-templates');
  await card(page, 'json:deck').click();
  const dialog = preview(page);
  const previous = button(dialog, 'Previous slide');
  const next = button(dialog, 'Next slide');
  await expect(previous).toBeDisabled();
  const slide = number => dialog.getByRole('img', { name: new RegExp('preview, slide ' + number + ' of ' + deck.slides.length + '$') });
  await expect(slide(1)).toHaveAttribute('src', /^blob:/);
  const first = await slide(1).getAttribute('src');
  await next.click();
  await expect(slide(2)).not.toHaveAttribute('src', first);
  await expect(slide(2)).toHaveAttribute('src', /^blob:/);
  await previous.click();
  await expect(slide(1)).toBeVisible();
  await button(dialog, 'Open in editor').click();
  await expect(page).toHaveURL(/[?&]example=deck(?:&|$)/);
  await expect(studioPage(page).status).toHaveAttribute('data-state', 'valid');

  await page.goto('./#html-templates');
  await card(page, 'html:product-review').click();
  const title = 'Compare launch options';
  await expect(frame(dialog, title).contentFrame().locator('h1')).toHaveText(title);
  await button(dialog, 'Open in editor').click();
  await expect(workspaceFrame(page).locator('h1')).toHaveText(title);
  await expect(page).toHaveURL(/[?&]example=product-review(?:&|$)/);
  await expect(search(page)).toHaveCount(0);
});

test('editor and library history preserve theme, valid JSON and unfinished edits', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('./#json');
  await button(page, 'Dark interface').click();
  await button(page, 'Open editor').click();
  const studio = studioPage(page);
  await expect(studio.button('Light interface')).toBeVisible();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  const edited = JSON.stringify({ ...JSON.parse(await studio.editor.inputValue()), title: 'Round trip title' });
  await studio.editor.fill(edited);
  await expect(studio.svgTitle).toHaveText('Round trip title');
  await studio.button('Library home').click();
  await expectScope(page, 'json');
  await expect(button(page, 'Light interface')).toBeVisible();

  await page.goBack();
  await expect(studio.editor).toHaveValue(edited);
  await page.goForward();
  await expect(search(page)).toBeVisible();
  await button(page, 'Open editor').click();
  await studio.editor.fill('{"title":');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await studio.button('Library home').click();
  await button(page, 'Open editor').click();
  await expect(studio.editor).toHaveValue('{"title":');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
});

test('HTML editor draft survives a library visit and replacement requires confirmation', async ({ page }) => {
  await page.goto('./?mode=html&example=request-volume');
  const inner = workspaceFrame(page);
  const source = page.locator('#html-source');
  await expect(inner.locator('h1')).toHaveText('Request volume');
  const edited = (await source.inputValue()).replace('Request volume', 'Library visit draft');
  await source.fill(edited);
  await button(page, 'Run preview').click();
  await expect(inner.locator('h1')).toHaveText('Library visit draft');
  await button(page, 'Library home').click();
  await button(page, 'Open editor').click();
  await expect(source).toHaveValue(edited);
  await expect(inner.locator('h1')).toHaveText('Library visit draft');

  await button(page, 'Library home').click();
  await card(page, 'html:product-review').click();
  await button(preview(page), 'Open in editor').click();
  const replace = page.getByRole('dialog', { name: 'Replace draft?' });
  await expect(replace).toBeVisible();
  await button(replace, 'Replace').click();
  await expect(inner.locator('h1')).toHaveText('Compare launch options');
});

test('library home passes axe WCAG A/AA rules', async ({ page }) => {
  await page.goto('./');
  // Firefox can crash during axe after Playwright checks the landmarks' visibility.
  await expect(cards(page)).toHaveCount(groups.flatMap(([, , entries]) => entries).length);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
});
