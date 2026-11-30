import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

const runtime = fileURLToPath(new URL('../../claude-code/plugin/runtime/cli.mjs', import.meta.url));
let workspace;
test.beforeAll(async () => { workspace = await mkdtemp(join(tmpdir(), 'session-preview-')); });
test.afterAll(async () => { if (workspace) await rm(workspace, { recursive: true, force: true }); });

function render(mode, input) {
  const output = execFileSync(process.execPath, [runtime, mode, workspace], { input, encoding: 'utf8' });
  return JSON.parse(output);
}

function tabToLink(page, browserName) {
  // WebKit on macOS uses Option+Tab to visit links with default keyboard settings.
  const key = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  return page.keyboard.press(key);
}

test('offline session progress stays legible from a phone to a full-width preview', async ({ page, context, browserName }) => {
  const requests = [];
  page.on('request', request => { if (/^https?:/u.test(request.url())) requests.push(request.url()); });
  await context.setOffline(true);
  const card = render('demo');
  await page.goto(pathToFileURL(card.previewPath).href);
  for (const width of [320, 577, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const art = page.getByRole('img', { name: card.title, exact: true });
    await expect(art).toBeVisible();
    const evidence = art.locator('text').filter({ hasText: 'Illustrative run' });
    const visiblePx = await evidence.evaluate(el => parseFloat(getComputedStyle(el).fontSize) * el.getScreenCTM().a);
    expect(visiblePx).toBeGreaterThanOrEqual(10);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.locator('summary').first().press('Enter');
  const transcript = page.locator('details[open] p').first();
  await expect(transcript).toContainText('8 API checks passed');
  await page.setViewportSize({ width: 320, height: 800 });
  const textWidth = await transcript.evaluate(el => el.clientWidth / el.closest('section').clientWidth);
  expect(textWidth).toBeGreaterThan(.9);
  await tabToLink(page, browserName);
  const source = page.getByRole('link', { name: 'Download JSON' });
  await expect(source).toBeFocused();
  expect((await source.boundingBox()).height).toBeGreaterThanOrEqual(32);
  const belowArtwork = await source.evaluate(link => {
    const art = document.querySelector('.artwork').getBoundingClientRect();
    return link.getBoundingClientRect().top >= art.bottom;
  });
  expect(belowArtwork).toBe(true);
  expect(requests).toEqual([]);
});

test('multi-slide preview supports keyboard navigation and downloads the exact source offline', async ({ page, context }) => {
  const input = await readFile(new URL('../../examples/json/deck.json', import.meta.url), 'utf8');
  const deck = render('deck', input);
  await context.setOffline(true);
  await page.goto(pathToFileURL(deck.previewPath).href);
  const anchors = page.getByRole('navigation', { name: 'Slides' }).getByRole('link');
  await expect(anchors).toHaveCount(deck.slideCount);
  await anchors.nth(1).press('Enter');
  await expect(page).toHaveURL(/#slide-2$/u);
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download JSON' }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('presentation.json');
  expect(await readFile(await download.path(), 'utf8')).toBe(input);
});

test('the blocker and next action are visible on the first phone screen of a busy session', async ({ page }) => {
  const progress = {
    title: 'Checkout release',
    summary: 'Staging is waiting for database access.',
    items: [
      { label: 'Duplicate payments', status: 'done', evidence: 'Payments suite · 18 passed' },
      { label: 'Production rollout', status: 'pending', detail: 'Release after staging passes.' },
      { label: 'Order history', status: 'unverified', detail: 'Check purchase timestamps.' },
      { label: 'Database migration', status: 'blocked', detail: 'Grant access to the staging role.' },
      { label: 'Event replay', status: 'in_progress', detail: 'Reconcile the imported orders.' },
    ],
    next: 'Rerun the migration.',
  };
  const card = render('progress', JSON.stringify(progress));
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(pathToFileURL(card.previewPath).href);
  const art = page.getByRole('img', { name: progress.title, exact: true });
  for (const text of ['Database migration', 'Rerun the migration.']) {
    const line = art.locator('text').filter({ hasText: text });
    await expect(line).toBeInViewport({ ratio: 1 });
  }
  await page.locator('summary').first().press('Enter');
  const transcript = page.locator('details[open] p').first();
  for (const item of progress.items) {
    await expect(transcript).toContainText(item.label);
    await expect(transcript).toContainText(item.detail ?? item.evidence);
  }
});

test('a long deck opens at its artwork and reveals a keyboard-accessible slide index on request', async ({ page, browserName }) => {
  const input = await readFile(new URL('../../examples/json/architecture-patterns-reference.json', import.meta.url), 'utf8');
  const deck = render('deck', input);
  await page.setViewportSize({ width: 360, height: 640 });
  await page.goto(pathToFileURL(deck.previewPath).href);
  const index = page.locator('summary').filter({ hasText: 'Slide index' });
  const links = page.getByRole('navigation', { name: 'Slides' }).getByRole('link');
  await expect(index).toBeInViewport({ ratio: 1 });
  await expect(links).toHaveCount(0);
  await expect(page.getByRole('img').first()).toBeInViewport();
  await index.press('Enter');
  await expect(links).toHaveCount(deck.slideCount);
  await tabToLink(page, browserName);
  await expect(links.first()).toBeFocused();
  await links.nth(9).press('Enter');
  await expect(page).toHaveURL(/#slide-10$/u);
  await expect(page.locator('#slide-10')).toBeInViewport();
});
