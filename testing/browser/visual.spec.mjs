import { expect, test } from '@playwright/test';
import { openStudio, selectFixture } from './studio-page.mjs';

const reviewedPlatform = process.platform === 'darwin' && process.arch === 'arm64';
const variants = [
  { width: 360, theme: 'light', id: 'dashboard', title: 'Platform overview' },
  { width: 360, theme: 'dark', id: 'architecture', title: 'AI system architecture' },
  { width: 840, theme: 'light', id: 'comparison', title: 'Pragmatic vs. strict DDD' },
  { width: 840, theme: 'dark', id: 'analytics', title: 'Analytical views' },
  { width: 1280, theme: 'light', id: 'composition', title: 'Composable rendering primitives' },
  { width: 1280, theme: 'dark', id: 'roadmap', title: 'Implementation roadmap' },
];
const diff = { threshold: 0.15, maxDiffPixelRatio: 0.003 };

for (const { width, theme, id, title } of variants) {
  test('visual baseline for ' + id + ' at ' + width + ' ' + theme, async ({ page }) => {
    test.skip(!reviewedPlatform, 'Reviewed pixels are tied to Chromium on Apple Silicon macOS system fonts.');
    const studio = await openStudio(page);
    await selectFixture(studio, id, title);
    await studio.select('Width').selectOption(String(width));
    await studio.select('Theme').selectOption(theme);
    await expect(studio.svg).toHaveAttribute('width', String(width));
    await expect(studio.svg.locator(':scope > rect')).toHaveAttribute('fill', theme === 'dark' ? '#171717' : '#ffffff');
    await expect(studio.svg).toHaveScreenshot(id + '-' + width + '-' + theme + '.png', diff);
  });
}

for (const width of [360, 1280]) {
  test('studio shell at viewport ' + width, async ({ page }) => {
    test.skip(!reviewedPlatform, 'Reviewed pixels are tied to Chromium on Apple Silicon macOS system fonts.');
    await page.setViewportSize({ width, height: 900 });
    await openStudio(page);
    await expect(page).toHaveScreenshot('studio-' + width + '.png', diff);
  });
}
