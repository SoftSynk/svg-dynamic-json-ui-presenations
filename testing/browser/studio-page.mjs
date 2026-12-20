import { expect } from '@playwright/test';

export function studioPage(page) {
  const button = name => page.getByRole('button', { name, exact: true });
  return {
    editor: page.getByRole('textbox', { name: 'Presentation JSON' }),
    template: page.getByRole('button', { name: /^Library(?! home)/ }),
    async openTemplate(id) {
      await this.template.click();
      await page.locator('.studio-library').getByRole('searchbox').fill(id);
      await page.locator('[data-entry="json:'+id+'"]').click();
      await expect(page.locator('.studio-library')).not.toBeVisible();
    },
    select: name => page.getByRole('combobox', { name, exact: true }),
    button,
    async openView() {
      await button('View').click();
      await expect(button('View')).toHaveAttribute('aria-expanded', 'true');
    },
    async openMoreExports() {
      await button('More exports').click();
      await expect(button('More exports')).toHaveAttribute('aria-expanded', 'true');
    },
    checkbox: name => page.getByRole('checkbox', { name, exact: true }),
    svg: page.locator('.canvas > svg'),
    svgTitle: page.locator('.canvas > svg > title'),
    status: page.locator('[aria-labelledby="source-title"] [role="status"][data-state]'),
    details: name => page.locator('summary').filter({ hasText: name }),
  };
}

export async function openStudio(page) {
  const studio = studioPage(page);
  const response = await page.goto('./?mode=json');
  expect(response?.status()).toBe(200);
  expect(response.headers()['content-security-policy']).toContain("script-src 'self'");
  expect(response.headers()['x-content-type-options']).toBe('nosniff');
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await expect(studio.svg).toBeVisible();
  return studio;
}

export async function selectFixture(studio, value, title) {
  await studio.openTemplate(value);
  await expect(studio.svgTitle).toHaveText(title);
}
