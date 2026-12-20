import { expect, test } from '@playwright/test';
import tokens from '../../design-system/tokens.json' with { type: 'json' };
import { openStudio } from './studio-page.mjs';

test('formatting and theme edits preserve original JSON literals', async ({ page }) => {
  const studio = await openStudio(page);
  const original = (await studio.editor.inputValue()).trimEnd();
  const literal = String.raw`"integer":9007199254740993,"escaped":"\u0061"`;
  await studio.editor.fill(original.slice(0, -1) + ',"data":{' + literal + '}}');
  await studio.button('Format').click();
  const formatted = await studio.editor.inputValue();
  expect(formatted).toContain('"integer": 9007199254740993');
  expect(formatted).toContain(String.raw`"escaped": "\u0061"`);

  await studio.details('Theme tokens').click();
  await page.getByLabel('text color', { exact: true }).evaluate(input => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '#242424');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  const edited = await studio.editor.inputValue();
  expect(JSON.parse(edited).tokens.text).toBe('#242424');
  expect(edited).toContain('"integer": 9007199254740993');
  expect(edited).toContain(String.raw`"escaped": "\u0061"`);
});

test('a validated edit can be restored even if the requested view cannot render', async ({ page }) => {
  const studio = await openStudio(page);
  await studio.openView();
  await studio.select('Theme').selectOption('dark');
  await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', '#171717');

  const draft = JSON.parse(await studio.editor.inputValue());
  draft.title = 'Draft saved despite preview contrast';
  draft.tokens = { text: '#171717' };
  await studio.editor.fill(JSON.stringify(draft));
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await expect(studio.editor).toHaveAttribute('aria-invalid', 'false');
  await expect(studio.svgTitle).not.toHaveText(draft.title);
  await expect(studio.button('Restore draft')).toBeEnabled();

  await page.reload();
  await studio.button('Restore draft').click();
  await expect(studio.svgTitle).toHaveText(draft.title);
});

test('token pickers edit the document palette while previewing the opposite theme', async ({ page }) => {
  const studio = await openStudio(page);
  const original = JSON.parse(await studio.editor.inputValue());
  const picker = page.getByLabel('info color', { exact: true });
  await studio.details('Theme tokens').click();

  for (const [theme, opposite] of [['light', 'dark'], ['dark', 'light']]) {
    await studio.editor.fill(JSON.stringify({ ...original, theme, tokens: {} }));
    await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', tokens[theme].canvas);
    await studio.openView();
    await studio.select('Theme').selectOption(opposite);
    await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', tokens[opposite].canvas);
    await expect(picker).toHaveValue(tokens[theme].info);

    const override = theme === 'light' ? '#1e40af' : '#a5d0ff';
    await picker.fill(override);
    await expect(studio.status).toHaveText('View error');
    await expect(studio.editor).toHaveAttribute('aria-invalid', 'false');
    await expect(picker).toHaveValue(override);
    expect(JSON.parse(await studio.editor.inputValue()).tokens).toEqual({ info: override });

    await studio.openView();
    await studio.select('Theme').selectOption('document');
    await expect(studio.status).toHaveAttribute('data-state', 'valid');
    await expect(picker).toHaveValue(override);
  }
});
