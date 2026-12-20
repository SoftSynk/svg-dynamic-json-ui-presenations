import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openStudio, studioPage } from './studio-page.mjs';

test('catalog links resolve components and templates with bounded slide numbers', async ({ page }) => {
  const studio = studioPage(page);
  for (const [query, selected, title] of [
    ['component-chart&slide=2', 'component-chart', 'Chart component'],
    ['deck&slide=2', 'deck', 'Architectural trade-offs'],
    ['unknown&slide=-1', 'architecture', 'AI system architecture'],
  ]) {
    await page.goto('./?example=' + query);
    await expect(studio.template).toHaveAttribute('data-template', selected);
    await expect(studio.svgTitle).toHaveText(title);
  }
});

test('app screen patterns are discoverable, editable and export as SVG', async ({ page }) => {
  const studio = studioPage(page);
  await page.goto('./?example=app-screen-patterns&slide=2');
  await expect(studio.template).toHaveAttribute('data-template', 'app-screen-patterns');
  await expect(studio.svg.locator('[data-wireframe]')).toHaveCount(4);
  await page.goto('./?example=app-screen-patterns');
  await expect(studio.svgTitle).toHaveText('App catalogue');
  const deck = JSON.parse(await studio.editor.inputValue());
  deck.slides[0].root.children[0].props.rows[0].title = 'New field guide';
  await studio.editor.fill(JSON.stringify(deck));
  await studio.openView();
  await studio.select('Width').selectOption('360');
  await expect(studio.svg.getByText('New field guide', { exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await studio.button('Export SVG').click();
  const svg = await readFile(await (await download).path(), 'utf8');
  expect(svg).toContain('width="360"');
  expect(svg).toContain('New field guide');
  expect(svg).not.toMatch(/<(image|foreignObject)\b/u);
});

for (const prior of [false, true]) {
  test('a failed pending save keeps the edit exportable and retryable ' + (prior ? 'with' : 'without') + ' an earlier draft', async ({ page }) => {
    const studio = await openStudio(page);
    const key = 'visual-presentation-draft-v1';
    const initial = await studio.editor.inputValue();
    const earlier = JSON.stringify({ ...JSON.parse(initial), title: 'Earlier recovery' });
    if (prior) {
      await studio.editor.fill(earlier);
      await expect(studio.svgTitle).toHaveText('Earlier recovery');
    }
    let discard = false;
    const dialogs = [];
    page.on('dialog', async dialog => {
      dialogs.push(dialog.message());
      if (discard) await dialog.accept();
      else await dialog.dismiss();
    });
    const raw = JSON.stringify({ ...JSON.parse(initial), title: 'Keep this pending edit' });
    await page.evaluate(({ key, raw }) => {
      const write = Storage.prototype.setItem;
      window.failDraftWrite = true;
      Storage.prototype.setItem = function (name, value) {
        if (name === key && window.failDraftWrite) throw new DOMException('Storage is full', 'QuotaExceededError');
        write.call(this, name, value);
      };
      const editor = document.querySelector('textarea');
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, raw);
      editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
      document.querySelector('button[aria-label="Reset example"]').click();
    }, { key, raw });
    const warning = page.getByRole('alert').filter({ hasText: 'Browser storage' });
    await expect(warning).toBeVisible();
    await expect(studio.editor).toHaveValue(raw);
    await expect(studio.svgTitle).toHaveText('Keep this pending edit');
    expect(dialogs).toEqual([expect.stringContaining('Discard the edit')]);
    const restore = studio.button('Restore draft');
    if (prior) {
      await expect(restore).toBeEnabled();
      await restore.click();
      await expect(studio.editor).toHaveValue(raw);
    } else {
      await expect(restore).toBeDisabled();
    }
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(prior ? earlier : null);
    const downloaded = page.waitForEvent('download');
    await studio.button('Export JSON').click();
    expect(await readFile(await (await downloaded).path(), 'utf8')).toBe(raw);
    await expect(warning).toBeVisible();

    discard = true;
    await studio.button('Reset example').click();
    await expect(studio.editor).toHaveValue(initial);
    await expect(warning).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(prior ? earlier : null);
    if (prior) {
      await restore.click();
      await expect(studio.editor).toHaveValue(earlier);
    }

    const promptCount = dialogs.length;
    await studio.editor.fill(raw);
    await expect(warning).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
    await page.evaluate(() => { window.failDraftWrite = false; });
    await studio.button('Reset example').click();
    await expect(studio.editor).toHaveValue(initial);
    await expect(warning).toHaveCount(0);
    expect(await page.evaluate(key => localStorage.getItem(key), key)).toBe(raw);
    await restore.click();
    await expect(studio.editor).toHaveValue(raw);
    expect(dialogs).toHaveLength(promptCount);
  });
}

test('a failed example reset preserves the recoverable draft', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openTemplate('dashboard');
  await expect(studio.svgTitle).toHaveText('Platform overview');
  const raw = JSON.stringify({ ...JSON.parse(await studio.editor.inputValue()), title: 'Pending review' });
  await studio.editor.fill(raw);
  await expect(studio.button('Restore draft')).toBeEnabled();
  await page.route('**/assets/dashboard-*.json', route => route.abort());
  await studio.button('Reset example').click();
  await expect(page.getByRole('alert')).toContainText('Could not load the selected example.');
  await expect(studio.button('Restore draft')).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem('visual-presentation-draft-v1'))).toBe(raw);
  await expect(studio.editor).toHaveValue(raw);
});

test('unfinished JSON stays editable until explicitly discarded', async ({ page }) => {
  const studio = await openStudio(page);
  const initial = await studio.editor.inputValue();
  const earlier = JSON.stringify({ ...JSON.parse(initial), title: 'Recovery copy' });
  const invalid = '{"unfinished":';
  await studio.editor.fill(earlier);
  await expect(studio.svgTitle).toHaveText('Recovery copy');
  await studio.editor.fill(invalid);
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');

  let discard = false;
  const messages = [];
  page.on('dialog', async dialog => {
    messages.push(dialog.message());
    if (discard) await dialog.accept();
    else await dialog.dismiss();
  });
  await studio.openView();
  await studio.select('Width').selectOption('360');
  await studio.openTemplate('dashboard');
  await expect.poll(() => messages.length).toBe(1);
  await expect(studio.template).toHaveAttribute('data-template', 'architecture');
  await expect(studio.editor).toHaveValue(invalid);

  await page.locator('[aria-labelledby="source-title"] input[type=file]').setInputFiles({
    name: 'presentation.json', mimeType: 'application/json', buffer: Buffer.from(initial),
  });
  await expect.poll(() => messages.length).toBe(2);
  await studio.button('Restore draft').click();
  await expect.poll(() => messages.length).toBe(3);
  await expect(studio.editor).toHaveValue(invalid);
  expect(messages.every(message => message.includes('The current JSON is invalid'))).toBe(true);

  discard = true;
  await studio.button('Reset example').click();
  await expect(studio.editor).toHaveValue(initial);
  await studio.button('Restore draft').click();
  await expect(studio.editor).toHaveValue(earlier);
  expect(messages).toHaveLength(4);
});

test('a view failure does not block navigation within a validated deck', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openView();
  await studio.select('Width').selectOption('360');
  await expect(studio.svg).toHaveAttribute('width', '360');
  const leaf = { id: 'inner-text', type: 'text', props: { text: 'Nested content' } };
  const narrowRoot = Array.from({ length: 8 }).reduce((child, _, index) => ({
    id: 'card-' + index,
    type: 'card',
    props: { title: 'Container ' + index },
    children: [child],
  }), leaf);
  const deck = {
    version: '1.0',
    title: 'Two-slide draft',
    slides: [
      { id: 'narrow', title: 'Too narrow', root: narrowRoot },
      { id: 'ordinary', title: 'Fits mobile', root: { ...leaf, id: 'ordinary-text' } },
    ],
  };
  await studio.editor.fill(JSON.stringify(deck));
  await expect(studio.status).toHaveText('View error');
  await expect(studio.editor).toHaveAttribute('aria-invalid', 'false');
  await expect(studio.svgTitle).toHaveText('AI system architecture');
  await expect(studio.select('Slide').locator('option')).toHaveText(['Too narrow', 'Fits mobile']);
  await studio.button('Next slide').click();
  await expect(studio.svgTitle).toHaveText('Fits mobile');
  await expect(studio.status).toHaveAttribute('data-state', 'valid');

  await studio.button('Previous slide').click();
  await expect(studio.status).toHaveText('View error');
  await expect(studio.svgTitle).toHaveText('Fits mobile');
  await studio.button('Next slide').click();
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
});

test('theme controls retain the validated override when its requested preview fails', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openView();
  await studio.select('Theme').selectOption('dark');
  await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', '#171717');
  await studio.details('Theme tokens').click();

  const draft = JSON.parse(await studio.editor.inputValue());
  draft.tokens = { text: '#242424' };
  await studio.editor.fill(JSON.stringify(draft));
  await expect(studio.status).toHaveText('View error');
  await expect(page.getByLabel('text color', { exact: true })).toHaveValue('#242424');
  await studio.openView();
  await studio.select('Theme').selectOption('document');
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await expect(studio.svg.locator('text[fill="#242424"]').first()).toBeVisible();
});

test('a delayed copy cannot replace the result of a newer editor action', async ({ page }) => {
  const studio = await openStudio(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => new Promise(resolve => { window.testFinishCopy = resolve; }) },
    });
  });
  await studio.openMoreExports();
  await studio.button('Copy SVG').click();
  await expect.poll(() => page.evaluate(() => typeof window.testFinishCopy)).toBe('function');
  await studio.editor.fill('{');
  await studio.button('Format').click();
  const notice = page.locator('.workspace-notice');
  await expect(notice).toHaveAttribute('role', 'alert');
  const newMessage = await notice.textContent();
  await page.evaluate(async () => {
    window.testFinishCopy();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(notice).toHaveText(newMessage);
});

test('a page hidden before the debounce preserves the pending valid draft', async ({ page }) => {
  const studio = await openStudio(page);
  const initial = await studio.editor.inputValue();
  const draft = JSON.stringify({ ...JSON.parse(initial), title: 'Draft without waiting for preview' });
  const storageKey = 'visual-presentation-draft-v1';

  const setInputDuringPageHide = (raw) => page.evaluate(({ raw, storageKey }) => {
    const editor = document.querySelector('textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(editor, raw);
    editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
    return localStorage.getItem(storageKey);
  }, { raw, storageKey });

  expect(await setInputDuringPageHide(draft)).toBe(draft);
  expect(await setInputDuringPageHide('{')).toBe(draft);
  await page.reload();
  await studio.button('Restore draft').click();
  await expect(studio.editor).toHaveValue(draft);
  await expect(studio.svgTitle).toHaveText('Draft without waiting for preview');
});

test('inspection reports nested cards in the presentation canvas coordinate space', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openTemplate('deck');
  await expect(studio.svgTitle).toHaveText('Executive overview');
  await studio.openView();
  await studio.checkbox('Inspect').check();
  const inspect = studio.select('Inspect node');
  const detail = page.getByRole('region', { name: 'Layout inspection' }).locator('pre');
  const boundsOf = async (id) => {
    await inspect.selectOption(id);
    return JSON.parse(await detail.textContent()).bounds;
  };
  const left = await boundsOf('n30');
  const right = await boundsOf('n31');
  expect(left.x).toBeGreaterThan(0);
  expect(left.y).toBeGreaterThan(0);
  expect(right.x).toBeGreaterThan(left.x + left.width - 1);
  expect(right.y).toBeCloseTo(left.y);

  // The SVG scales to fit this viewport without changing its 840 px native layout.
  await page.setViewportSize({ width: 760, height: 900 });
  expect(await boundsOf('n30')).toEqual(left);
  expect(await boundsOf('n31')).toEqual(right);
});

test('same-origin tabs share the latest draft without replacing active source', async ({ page, context }) => {
  const studio = await openStudio(page);
  const otherPage = await context.newPage();
  await otherPage.goto(page.url());
  const other = studioPage(otherPage);
  await expect(other.status).toHaveAttribute('data-state', 'valid');
  const initial = await studio.editor.inputValue();
  const draft = JSON.parse(initial);
  const restore = studio.button('Restore draft');

  await expect(restore).toBeDisabled();
  await other.editor.fill(JSON.stringify({ ...draft, title: 'Draft from another tab' }));
  await expect(other.svgTitle).toHaveText('Draft from another tab');
  await expect(restore).toBeEnabled();
  await expect(studio.editor).toHaveValue(initial);

  await studio.editor.fill('{');
  await other.editor.fill(JSON.stringify({ ...draft, title: 'Newer draft from another tab' }));
  await expect(other.svgTitle).toHaveText('Newer draft from another tab');
  await expect(studio.editor).toHaveValue('{');
  page.once('dialog', dialog => dialog.accept());
  await restore.click();
  await expect(studio.svgTitle).toHaveText('Newer draft from another tab');

  const latest = JSON.stringify({ ...draft, title: 'Most recent save in the first tab' });
  await studio.editor.fill(latest);
  await expect(studio.svgTitle).toHaveText('Most recent save in the first tab');
  await other.button('Reset example').click();
  await expect(other.editor).toHaveValue(initial);
  await expect(restore).toBeEnabled();
  await other.button('Restore draft').click();
  await expect(other.editor).toHaveValue(latest);

  await other.editor.fill(JSON.stringify({ ...draft, title: 'Draft before storage clear' }));
  await expect(other.svgTitle).toHaveText('Draft before storage clear');
  await expect(restore).toBeEnabled();
  await otherPage.evaluate(() => localStorage.clear());
  await expect(restore).toBeDisabled();
  await expect(studio.editor).toHaveValue(latest);
  await otherPage.close();
});

test('dense but compact valid JSON keeps the editor responsive without an unbounded syntax overlay', async ({ page }) => {
  const studio = await openStudio(page);
  const original = await studio.editor.inputValue();
  const draft = { ...JSON.parse(original), data: { values: Array(16_000).fill(0) } };
  const dense = JSON.stringify(draft);
  expect(dense.length).toBeLessThan(40_000);
  const editorFrame = page.locator('[aria-labelledby="source-title"] .json-editor');

  await studio.editor.fill(dense);
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await expect(editorFrame).toHaveAttribute('data-highlight', 'false');
  await expect(editorFrame.locator('pre')).toHaveCount(0);
  await expect(studio.editor).toHaveValue(dense);

  await studio.editor.fill(original);
  await expect(editorFrame).toHaveAttribute('data-highlight', 'true');
  await expect(editorFrame.locator('.syntax-key').first()).toBeVisible();
});

test('restored syntax overlay follows the scrolled editor', async ({ page }) => {
  const studio = await openStudio(page);
  const source = ((await studio.editor.inputValue()) + '\n'.repeat(600)).padEnd(40_001, ' ');
  await studio.editor.fill(source);
  const frame = page.locator('[aria-labelledby="source-title"] .json-editor');
  await expect(frame).toHaveAttribute('data-highlight', 'false');
  await studio.editor.evaluate(editor => { editor.scrollTop = 600; });
  await expect.poll(() => studio.editor.evaluate(editor => editor.scrollTop)).toBe(600);

  // Simulate an edit at the current scroll position that crosses the overlay threshold.
  await studio.editor.evaluate(editor => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(editor, editor.value.slice(0, -1));
    editor.dispatchEvent(new InputEvent('input', { bubbles: true }));
  });
  await expect(frame).toHaveAttribute('data-highlight', 'true');
  await expect.poll(() => frame.locator('pre').evaluate(pre => pre.scrollTop)).toBe(600);
});

test('replacing a saved JSON draft keeps it recoverable after a reload, import or template edit', async ({ page }) => {
  const studio = await openStudio(page);
  const initial = await studio.editor.inputValue();
  const titled = title => JSON.stringify({ ...JSON.parse(initial), title });
  const recover = studio.button('Recover previous draft');
  const importJson = raw => page.locator('[aria-labelledby="source-title"] input[type=file]').setInputFiles({
    name: 'presentation.json', mimeType: 'application/json', buffer: Buffer.from(raw),
  });
  page.on('dialog', () => { throw new Error('A valid draft must not prompt'); });

  await studio.editor.fill(titled('Saved work'));
  await expect(studio.svgTitle).toHaveText('Saved work');
  await expect(recover).toHaveCount(0);
  await page.reload();
  await studio.button('Restore draft').click();
  await expect(studio.svgTitle).toHaveText('Saved work');
  await importJson(titled('Imported'));
  await expect(studio.svgTitle).toHaveText('Imported');
  await studio.editor.fill(titled('Imported and edited'));
  await expect(studio.svgTitle).toHaveText('Imported and edited');

  await page.reload();
  await recover.click();
  await expect(studio.editor).toHaveValue(titled('Saved work'));
  await recover.click();
  await expect(studio.editor).toHaveValue(titled('Imported and edited'));

  await studio.openTemplate('dashboard');
  await expect(studio.svgTitle).toHaveText('Platform overview');
  const dashboard = JSON.parse(await studio.editor.inputValue());
  await studio.editor.fill(JSON.stringify({ ...dashboard, title: 'Edited dashboard' }));
  await recover.click();
  await expect(studio.editor).toHaveValue(titled('Imported and edited'));
});

test('an unrelated JSON edit keeps earlier unfinished text recoverable', async ({ page }) => {
  const studio = await openStudio(page);
  const initial = await studio.editor.inputValue();
  const unfinished = '{"earlier":';
  const recover = studio.button('Recover unfinished edit');
  await studio.editor.fill(unfinished);
  await expect(recover).toBeVisible();
  await page.reload();

  await studio.editor.fill(JSON.stringify({ ...JSON.parse(initial), title: 'Unrelated' }));
  await expect(studio.svgTitle).toHaveText('Unrelated');
  await expect(recover).toBeVisible();
  await studio.editor.fill('{"later":');
  await expect(page.getByRole('alert').filter({ hasText: 'An earlier unfinished edit is waiting' })).toBeVisible();
  const prompted = page.waitForEvent('dialog').then(async dialog => {
    const message = dialog.message();
    await dialog.accept();
    return message;
  });
  await recover.click();
  expect(await prompted).toContain('could not be saved for recovery');
  await expect(studio.editor).toHaveValue(unfinished);
});

for (const stale of [false, true]) {
  test('a refused unfinished JSON save warns until storage accepts it ' + (stale ? 'after an earlier copy' : 'without a copy'), async ({ page }) => {
    const key = 'visual-presentation-unfinished-v1';
    await page.addInitScript(key => {
      const write = Storage.prototype.setItem;
      Storage.prototype.setItem = function (name, value) {
        if (name === key && window.failUnfinishedWrite) throw new DOMException('Storage is full', 'QuotaExceededError');
        write.call(this, name, value);
      };
    }, key);
    const studio = await openStudio(page);
    const initial = await studio.editor.inputValue();
    const stored = () => page.evaluate(key => sessionStorage.getItem(key), key);
    const warning = page.getByRole('alert').filter({ hasText: 'Browser storage could not save this edit' });
    const earlier = '{"draft":';
    if (stale) {
      await studio.editor.fill(earlier);
      await expect.poll(stored).toBe(earlier);
      await expect(warning).toHaveCount(0);
    }

    await page.evaluate(() => { window.failUnfinishedWrite = true; });
    await studio.editor.fill('{"draft":1');
    await expect(studio.status).toHaveAttribute('data-state', 'invalid');
    await expect(warning).toBeVisible();
    expect(await stored()).toBe(stale ? earlier : null);

    // The next flush saves the same text once storage is available, without another edit.
    await page.evaluate(() => {
      window.failUnfinishedWrite = false;
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    await expect(warning).toHaveCount(0);
    expect(await stored()).toBe('{"draft":1');

    await page.evaluate(() => { window.failUnfinishedWrite = true; });
    await studio.editor.fill('{"draft":12');
    await expect(warning).toBeVisible();
    await studio.editor.fill(initial);
    await expect(studio.status).toHaveAttribute('data-state', 'valid');
    await expect(warning).toHaveCount(0);
    expect(await stored()).toBeNull();
  });
}
