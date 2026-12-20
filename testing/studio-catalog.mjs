// Run against a production Studio on loopback. Optional arguments select entry IDs.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect as playwrightExpect } from '@playwright/test';
import { chromium } from 'playwright';
import templates from '../templates/registry.json' with { type: 'json' };
import { createCatalog } from '../studio/catalog.mjs';
import { htmlEntries } from '../frontend/interactive/catalog.mjs';
import { parseHtml } from '../frontend/interactive/profiles.mjs';

const base = new URL(process.env.STUDIO_URL ?? 'http://127.0.0.1:4178/studio/');
if (!['http:', 'https:'].includes(base.protocol) || !['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)
  || base.username || base.password) {
  throw new Error('STUDIO_URL must be an HTTP(S) Studio URL on loopback.');
}

const filters = process.argv.slice(2);
const entries = [
  ...createCatalog(templates).entries.map(entry => ({ ...entry, mode: 'json' })),
  ...htmlEntries.map(entry => ({ ...entry, mode: 'html' })),
];
for (const filter of filters) assert(entries.some(({ id }) => id === filter), 'Unknown entry: ' + filter);
const selected = filters.length ? entries.filter(({ id }) => filters.includes(id)) : entries;
const expect = playwrightExpect.configure({ timeout: 6500 });
const timeout = 7500;

/** @param {import('playwright').Page} page @param {{id: string, mode: string}} entry */
async function open(page, entry) {
  const url = new URL(base);
  url.hash = '';
  url.searchParams.set('example', entry.id);
  url.searchParams.delete('slide');
  if (entry.mode === 'html') url.searchParams.set('mode', 'html');
  else url.searchParams.delete('mode');
  const response = await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  assert(response?.ok(), 'Studio deep link did not load.');
  await expect(page.locator('.library-trigger')).toHaveAttribute('data-template', entry.id);
}

/** @param {import('playwright').Page} page @param {import('playwright').Locator} control @param {string} path */
async function downloadFile(page, control, path) {
  await expect(control).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download', { timeout }), control.click()]);
  await download.saveAs(path);
  assert.equal(await download.failure(), null);
  return readFile(path, 'utf8');
}

/** @param {import('playwright').Page} page @param {import('playwright').Locator} control @param {string} path */
async function importFile(page, control, path) {
  const [picker] = await Promise.all([page.waitForEvent('filechooser', { timeout }), control.click()]);
  await picker.setFiles(path);
}

/** @param {import('playwright').Page} page @param {import('playwright').Locator} editor @param {number} start @param {number} end @param {string} value */
async function replaceTitle(page, editor, start, end, value) {
  await editor.focus();
  await editor.evaluate((node, range) => node.setSelectionRange(...range), [start, end]);
  await page.keyboard.insertText(value);
}

/** @param {import('playwright').Page} page @param {{id: string, mode: string}} entry @param {string} directory */
async function checkJson(page, entry, directory) {
  const button = name => page.getByRole('button', { name, exact: true });
  const editor = page.getByRole('textbox', { name: 'Presentation JSON' });
  const status = page.locator('#source-panel .validation-status');
  const svgTitle = page.locator('.canvas > svg > title');
  await expect(status).toHaveAttribute('data-state', 'valid');
  await expect(svgTitle).not.toBeEmpty();

  const initial = await editor.inputValue();
  const document = JSON.parse(initial);
  const title = 'Catalog review · ' + entry.id;
  const slideStart = initial.indexOf('"slides"');
  const slideTitle = document.slides[0].title;
  const from = slideTitle ? slideStart : 0;
  const to = slideTitle ? initial.length : slideStart;
  const currentTitle = [...initial.slice(from, to).matchAll(/"title"\s*:\s*("(?:\\.|[^"\\])*")/gu)]
    .find(match => JSON.parse(match[1]) === (slideTitle || document.title));
  assert(currentTitle, 'Could not locate the displayed title in source.');
  const finish = from + currentTitle.index + currentTitle[0].length;
  const start = finish - currentTitle[1].length;
  const replacement = JSON.stringify(title);
  const edited = initial.slice(0, start) + replacement + initial.slice(finish);
  await replaceTitle(page, editor, start, finish, replacement);
  await expect(svgTitle).toHaveText(title);
  await expect(status).toHaveAttribute('data-state', 'valid');

  const sourcePath = join(directory, 'presentation.json');
  assert.equal(await downloadFile(page, button('Export JSON'), sourcePath), edited);
  const svg = await downloadFile(page, button('Export SVG'), join(directory, 'presentation.svg'));
  assert.equal(await page.evaluate(source => {
    const parsed = new DOMParser().parseFromString(source, 'image/svg+xml');
    if (parsed.querySelector('parsererror') || parsed.documentElement.localName !== 'svg') return null;
    return parsed.documentElement.querySelector('title')?.textContent;
  }, svg), title);

  await open(page, entry);
  await expect(editor).toHaveValue(initial);
  await importFile(page, button('Import JSON'), sourcePath);
  await expect(editor).toHaveValue(edited);
  await expect(svgTitle).toHaveText(title);
  await expect(status).toHaveAttribute('data-state', 'valid');
}

/** @param {import('playwright').FrameLocator} view */
async function expectInteractive(view) {
  await expect(view.locator('#content > *').first()).toBeAttached();
  await expect(view.locator('#summary[role="alert"]')).toHaveCount(0);
  await expect(view.locator('.composition-view [role="alert"]').filter({ hasText: /\S/ })).toHaveCount(0);
}

/** @param {import('playwright').Page} page @param {import('playwright').Page} offline @param {{id: string, mode: string, title: string}} entry @param {string} directory */
async function checkHtml(page, offline, entry, directory) {
  const button = name => page.getByRole('button', { name, exact: true });
  const editor = page.getByRole('textbox', { name: 'Interactive HTML' });
  const view = page.frameLocator('iframe.interactive-frame');
  const original = parseHtml(await editor.inputValue());
  assert.equal(original.id, entry.id);
  await expect(view.locator('#title')).toHaveText(original.title);
  await expectInteractive(view);
  const title = 'Catalog review · ' + entry.id;
  const initial = await editor.inputValue();
  const start = initial.indexOf('<h2>') + 4;
  const end = initial.indexOf('</h2>', start);
  assert(start >= 4 && end >= start, 'Could not locate the editable HTML heading.');
  const edited = initial.slice(0, start) + title + initial.slice(end);
  assert.deepEqual(parseHtml(edited), { ...original, title });

  await replaceTitle(page, editor, start, end, title);
  await button('Run preview').click();
  await expect(view.locator('#title')).toHaveText(title);
  await expectInteractive(view);
  const primary = view.locator('#content :is(button, input:not([type="hidden"]), select, textarea, summary):visible:enabled').first();
  await primary.focus();
  await expect(primary).toBeFocused();

  const volume = entry.id === 'request-volume';
  if (volume) {
    await view.getByRole('button', { name: '30 days' }).press('Enter');
    await expect(view.locator('#summary')).toContainText('43,140');
    await view.getByRole('button', { name: '7 days' }).press('Enter');
    await expect(view.locator('#summary')).toContainText('12,240');
  }
  const sourcePath = join(directory, 'interactive-source.html');
  assert.equal(await downloadFile(page, button('Download HTML source'), sourcePath), edited);
  const playerPath = join(directory, 'interactive-player.html');
  const player = await downloadFile(page, button(volume ? 'Export selected player' : 'Export full-data player'), playerPath);
  assert.match(player, /^<!doctype html>/i);
  await offline.goto(pathToFileURL(playerPath).href, { waitUntil: 'domcontentloaded' });
  await expect(offline).toHaveTitle(title);
  const offlineView = offline.frameLocator('iframe');
  await expect(offlineView.locator('#title')).toHaveText(title);
  await expectInteractive(offlineView);
  const snapshot = JSON.parse(await offlineView.locator('#snapshot').textContent());
  assert.equal(snapshot.doc.id, entry.id);
  if (volume) {
    assert.deepEqual(snapshot.doc.data.rows, original.data.rows.slice(-7));
    await expect(offlineView.locator('#summary')).toContainText('12,240');
  } else {
    assert.deepEqual(snapshot.doc.data, original.data);
  }

  await open(page, entry);
  await expect(editor).toHaveValue(initial);
  await importFile(page, button('Import HTML'), sourcePath);
  await expect(editor).toHaveValue(edited);
  await expect(view.locator('#title')).toHaveText(title);
  await expectInteractive(view);
}

const directory = await mkdtemp(join(tmpdir(), 'studio-catalog-'));
const issues = [];
const passed = { json: 0, html: 0 };
let current = '';
const browser = await chromium.launch().catch(async error => {
  await rm(directory, { recursive: true, force: true });
  throw error;
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
  const offlineContext = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  for (const session of [context, offlineContext]) {
    await session.route(/^https?:/u, async route => {
      const url = new URL(route.request().url());
      if (session === context && url.origin === base.origin) return route.continue();
      issues.push(current + ': blocked outbound request to ' + url.origin);
      return route.abort();
    });
  }
  for (const entry of selected) {
    current = entry.mode + '/' + entry.id;
    const page = await context.newPage();
    const offline = entry.mode === 'html' ? await offlineContext.newPage() : null;
    for (const tab of offline ? [page, offline] : [page]) {
      tab.setDefaultTimeout(timeout);
      tab.setDefaultNavigationTimeout(timeout);
      tab.on('pageerror', error => issues.push(current + ': ' + error.message));
      tab.on('console', message => {
        if (message.type() === 'error') issues.push(current + ': ' + message.text().slice(0, 280));
      });
    }

    try {
      await open(page, entry);
      if (offline) await checkHtml(page, offline, entry, directory);
      else await checkJson(page, entry, directory);
      passed[entry.mode]++;
    } catch (error) {
      const issue = current + ': ' + error.message.replace(/\u001b\[[0-9;]*m/g, '').slice(0, 1000);
      issues.push(issue);
      console.error(issue);
    } finally {
      await Promise.all([page.close(), offline?.close()]);
    }
    const total = passed.json + passed.html;
    if (total > 0 && total % 10 === 0) console.log(total + ' / ' + selected.length + ' catalog flows passed');
  }
} finally {
  try { await browser.close(); }
  finally { await rm(directory, { recursive: true, force: true }); }
}
console.log('Catalog flows passed: ' + passed.json + ' JSON and ' + passed.html + ' HTML.');
assert.deepEqual(issues, [], 'Catalog browser flow issues');
