import { expect } from '@playwright/test';

export function studioPage(page) {
  return {
    editor: page.getByRole('textbox', { name: 'Presentation JSON' }),
    template: page.getByRole('combobox', { name: 'Template / component' }),
    select: name => page.getByRole('combobox', { name, exact: true }),
    button: name => page.getByRole('button', { name, exact: true }),
    checkbox: name => page.getByRole('checkbox', { name, exact: true }),
    svg: page.locator('.canvas > svg'),
    svgTitle: page.locator('.canvas > svg > title'),
    status: page.locator('[role="status"][data-state]'),
    details: name => page.locator('summary').filter({ hasText: name }),
  };
}

export async function openStudio(page) {
  const studio = studioPage(page);
  const response = await page.goto('./');
  expect(response?.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("script-src 'self'");
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await expect(studio.svg).toBeVisible();
  return studio;
}

export async function selectFixture(studio, value, title) {
  await studio.template.selectOption(value);
  await expect(studio.svgTitle).toHaveText(title);
}
