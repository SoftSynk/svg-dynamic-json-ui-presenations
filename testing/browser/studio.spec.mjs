import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { contrast } from '../../rendering-engine/validate.mjs';
import tokens from '../../design-system/tokens.json' with { type: 'json' };
import { openStudio, selectFixture } from './studio-page.mjs';

const examples = fileURLToPath(new URL('../../examples/json/', import.meta.url));
const fixtureText = id => readFile(join(examples, id + '.json'), 'utf8');

async function saveDownload(page, action, info, extension) {
  const [download] = await Promise.all([page.waitForEvent('download'), action.click()]);
  expect(download.suggestedFilename()).toMatch(new RegExp('\\.' + extension + '$'));
  const path = info.outputPath('download.' + extension);
  await download.saveAs(path);
  expect(await download.failure()).toBeNull();
  return path;
}

test('subpath build renders local assets and preserves preview on invalid edits', async ({ page, baseURL }) => {
  const errors = [];
  const external = [];
  const failed = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') errors.push({ message: message.text(), url: message.location().url });
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && url.origin !== new URL(baseURL).origin) {
      external.push(url.href);
    }
  });
  page.on('response', response => {
    if (response.status() >= 400) failed.push(response.url());
  });

  const studio = await openStudio(page);
  await expect(page).toHaveURL(/\/studio\/\?mode=json$/);
  await selectFixture(studio, 'dashboard', 'Platform overview');
  const original = await studio.svg.evaluate(svg => svg.outerHTML);
  await studio.editor.fill('{');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await expect(page.getByRole('alert').first()).toBeVisible();
  expect(await studio.svg.evaluate(svg => svg.outerHTML)).toBe(original);

  page.once('dialog', dialog => dialog.accept());
  await studio.button('Reset example').click();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await expect(studio.svgTitle).toHaveText('Platform overview');
  await studio.openView();
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  await studio.select('Theme').selectOption('dark');
  await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', '#171717');

  await studio.checkbox('Reference').check();
  const reference = page.getByRole('img', { name: /reference/i }).last();
  await expect(reference).toBeVisible();
  await expect.poll(() => reference.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);

  expect(external).toEqual([]);
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});

test('the settings validation slide keeps both outgoing branches on a narrow artboard', async ({ page }) => {
  const studio = await openStudio(page);
  await selectFixture(studio, 'composition', 'Settings validation');
  await studio.openView();
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  for (const destination of ['Database', 'Cache']) {
    await expect(studio.svg.getByText(`Settings engine → ${destination}`, { exact: true })).toBeVisible();
  }
  await expect(studio.svg.getByText('Validation rule', { exact: true })).toBeVisible();
});

test('slide controls, token override, layout inspector and transcript are operable', async ({ page }) => {
  const studio = await openStudio(page);
  await selectFixture(studio, 'deck', 'Executive overview');
  await studio.button('Next slide').focus();
  await page.keyboard.press('Enter');
  await expect(studio.svgTitle).toHaveText('Architectural trade-offs');
  await studio.select('Slide').selectOption('2');
  await expect(studio.svgTitle).toHaveText('Implementation sequence');
  await studio.openView();
  await studio.select('Aspect').selectOption('1:1');
  await expect.poll(async () => Number(await studio.svg.getAttribute('height'))).toBeGreaterThanOrEqual(840);
  await studio.button('Previous slide').click();
  await expect(studio.svgTitle).toHaveText('Architectural trade-offs');

  await studio.details('Theme tokens').click();
  await page.getByLabel('text color', { exact: true }).evaluate(input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#242424');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect.poll(async () => JSON.parse(await studio.editor.inputValue()).tokens?.text).toBe('#242424');
  await expect(studio.svg.locator('text[fill="#242424"]').first()).toBeVisible();

  await studio.openView();
  await studio.checkbox('Inspect').check();
  const inspect = studio.select('Inspect node');
  await expect(inspect).toBeVisible();
  await inspect.focus();
  await expect(inspect).toBeFocused();
  await inspect.press('c');
  const bounds = page.getByRole('region', { name: 'Layout inspection' }).locator('pre');
  await expect(bounds).toContainText('"type": "comparison"');
  expect(JSON.parse(await bounds.textContent()).bounds.width).toBeGreaterThan(0);

  await studio.details('Accessible text / data').click();
  const transcript = studio.details('Accessible text / data').locator('..');
  await expect(transcript).toContainText('Direct settings dependency');
  expect(await transcript.ariaSnapshot()).toContain('Direct settings dependency');
  await studio.details('SVG source').click();
  await expect(studio.details('SVG source').locator('..')).toContainText('<svg');
});

test('real JSON, SVG and PNG downloads round-trip from the production app', async ({ page }, info) => {
  const studio = await openStudio(page);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    studio.button('Import JSON').click(),
  ]);
  await chooser.setFiles(join(examples, 'bindings.json'));
  await expect(studio.svgTitle).toHaveText('Runtime data binding');
  await expect(studio.template).toHaveAttribute('data-template', '');
  await studio.openView();
  await studio.checkbox('Reference').check();
  await expect(page.getByText('This slide has no reference.')).toBeVisible();

  await studio.editor.fill(JSON.stringify(JSON.parse(await fixtureText('bindings'))));
  await studio.button('Format').click();
  await expect(studio.editor).toHaveValue(JSON.stringify(JSON.parse(await fixtureText('bindings')), null, 2));
  await expect(studio.status).toHaveAttribute('data-state', 'valid');

  const jsonPath = await saveDownload(page, studio.button('Export JSON'), info, 'json');
  expect(JSON.parse(await readFile(jsonPath, 'utf8'))).toEqual(JSON.parse(await fixtureText('bindings')));
  const svgPath = await saveDownload(page, studio.button('Export SVG'), info, 'svg');
  const svg = await readFile(svgPath, 'utf8');
  expect(await page.evaluate(xml => {
    const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
    return {
      title: doc.querySelector('title')?.textContent,
      namespace: doc.documentElement.namespaceURI,
      rejected: doc.querySelectorAll('parsererror, script, foreignObject, image, [href]').length,
    };
  }, svg)).toEqual({
    namespace: 'http://www.w3.org/2000/svg',
    title: 'Runtime data binding',
    rejected: 0,
  });

  await studio.openMoreExports();
  const pngPath = await saveDownload(page, studio.button('Export PNG'), info, 'png');
  const png = await readFile(pngPath);
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  const naturalWidth = Number(await studio.svg.getAttribute('width'));
  const naturalHeight = Number(await studio.svg.getAttribute('height'));
  const scale = Math.min(2, 4096 / naturalWidth, 4096 / naturalHeight, Math.sqrt(16_000_000 / (naturalWidth * naturalHeight)));
  const expectedSize = [Math.max(1, Math.floor(naturalWidth * scale)), Math.max(1, Math.floor(naturalHeight * scale))];
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(expectedSize);
  const decodedSize = await page.evaluate(async data => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + data;
    await image.decode();
    return [image.naturalWidth, image.naturalHeight];
  }, png.toString('base64'));
  expect(decodedSize).toEqual(expectedSize);

  await studio.button('Reset example').click();
  await expect(studio.svgTitle).not.toHaveText('Runtime data binding');
  // The first import exercised the native chooser. Reimport the download without opening it twice in quick succession.
  await page.locator('[aria-labelledby="source-title"] input[type=file]').setInputFiles(jsonPath);
  await expect(studio.svgTitle).toHaveText('Runtime data binding');
});

test('draft restore recovers a valid document after an invalid session edit', async ({ page }) => {
  const studio = await openStudio(page);
  const draft = JSON.parse(await fixtureText('bindings'));
  draft.title = 'A locally saved draft';
  await studio.editor.fill(JSON.stringify(draft));
  await expect(studio.svgTitle).toHaveText(draft.title);
  await studio.editor.fill('{');
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await page.reload();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await studio.button('Restore draft').click();
  await expect(studio.svgTitle).toHaveText(draft.title);
  await expect(studio.template).toHaveAttribute('data-template', '');
  await studio.openView();
  await studio.checkbox('Reference').check();
  await expect(page.getByText('This slide has no reference.')).toBeVisible();
  expect(JSON.parse(await studio.editor.inputValue())).toEqual(draft);
});

test('clipboard contains the current SVG', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Clipboard read permission is only implemented by Playwright for Chromium.');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const studio = await openStudio(page);
  await studio.openMoreExports();
  await studio.button('Copy SVG').click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('<svg');
});

test('light and dark interface states pass axe WCAG A/AA rules', async ({ page }) => {
  const studio = await openStudio(page);
  const audit = async state => {
    const { violations, incomplete } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })), state).toEqual([]);

    // Axe cannot resolve compositing behind the transparent edit layer and SVG text.
    const pairs = await page.evaluate(palette => {
      const editor = getComputedStyle(document.querySelector('.json-editor'));
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const rgb = value => {
        context.fillStyle = value;
        context.fillRect(0, 0, 1, 1);
        const pixel = Array.from(context.getImageData(0, 0, 1, 1).data).slice(0, 3);
        return '#' + pixel.map(channel => channel.toString(16).padStart(2, '0')).join('');
      };
      const editorBackground = rgb(editor.backgroundColor);
      const artboard = document.querySelector('.canvas > svg');
      const editorInks = [
        editor.color, ...['key', 'string', 'number', 'literal'].map(kind => editor.getPropertyValue('--code-' + kind)),
      ];
      const svgInks = [...new Set(Array.from(artboard.querySelectorAll('text'), item => rgb(getComputedStyle(item).fill)))];
      const svgBackgrounds = [rgb(getComputedStyle(artboard.querySelector(':scope > rect')).fill), palette.surface];
      return [
        ...editorInks.map(value => [rgb(value), editorBackground]),
        ...svgInks.flatMap(ink => svgBackgrounds.map(background => [ink, background])),
      ];
    }, tokens[state]);
    const lowestContrast = Math.min(...pairs.map(([ink, background]) => contrast(ink, background)));
    expect(lowestContrast, state + ' editor and SVG text contrast').toBeGreaterThanOrEqual(4.5);
    await test.info().attach('axe-review-' + state, {
      body: JSON.stringify({
        lowestContrast,
        incomplete: incomplete.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) })),
      }),
      contentType: 'application/json',
    });
  };
  await audit('light');
  await studio.button('Dark interface').click();
  await expect(studio.button('Light interface')).toBeVisible();
  await studio.openView();
  await studio.select('Theme').selectOption('dark');
  await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', '#171717');
  await studio.button('View').click();
  await audit('dark');
});

test('static deployment revalidates the entry and caches content-addressed assets', async ({ request, baseURL }) => {
  const redirect = await request.get(baseURL.slice(0, -1), { maxRedirects: 0 });
  expect(redirect.status()).toBe(308);
  expect(new URL(redirect.headers().location, baseURL).href).toBe(baseURL);

  const html = await request.get(baseURL);
  expect(html.status()).toBe(200);
  expect(html.headers()['cache-control']).toBe('no-cache');
  expect(html.headers()['content-security-policy']).toContain("style-src 'self';");
  const conditional = await request.get(baseURL, { headers: { 'If-None-Match': 'W/' + html.headers().etag } });
  expect(conditional.status()).toBe(304);
  expect(await conditional.body()).toHaveLength(0);

  const script = (await html.text()).match(/<script[^>]+src="([^"]+)"/)[1];
  const asset = await request.head(new URL(script, baseURL).href);
  expect(asset.status()).toBe(200);
  expect(asset.headers()['cache-control']).toContain('immutable');
  expect(Number(asset.headers()['content-length'])).toBeGreaterThan(0);
  expect(await asset.body()).toHaveLength(0);
});
