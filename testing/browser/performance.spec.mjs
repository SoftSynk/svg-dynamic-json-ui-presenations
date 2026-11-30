import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { openStudio } from './studio-page.mjs';
import { stressPresentation } from './stress-data.mjs';

const sample = JSON.parse(await readFile(new URL('../../examples/json/analytics.json', import.meta.url), 'utf8'));

const stats = measurements => {
  const values = [...measurements].sort((a, b) => a - b);
  const percentile = fraction => Math.round(values[Math.ceil(fraction * values.length) - 1]);
  return { samples: values.length, p50ms: percentile(0.5), p95ms: percentile(0.95) };
};

test('ordinary and 200-node input remain usable under simulated CPU slowdown', async ({ page, context, browserName }, info) => {
  test.skip(browserName !== 'chromium', 'CPU simulation uses the Chromium DevTools protocol.');
  test.setTimeout(65_000);
  const studio = await openStudio(page);
  const session = await context.newCDPSession(page);
  async function measure(doc) {
    await page.evaluate(title => {
      window.__studioMeasuredUpdate = new Promise(resolve => {
        let start = 0;
        const observe = new MutationObserver(() => {
          const currentTitle = document.querySelector('.canvas > svg > title');
          if (start && currentTitle?.textContent === title) {
            observe.disconnect();
            requestAnimationFrame(() => resolve(performance.now() - start));
          }
        });
        document.querySelector('textarea').addEventListener('input', () => {
          start = performance.now();
        }, { capture: true, once: true });
        observe.observe(document.querySelector('.preview-panel'), { childList: true, subtree: true });
      });
    }, doc.title);
    await studio.editor.fill(JSON.stringify(doc));
    await expect(studio.svgTitle).toHaveText(doc.title);
    return page.evaluate(() => window.__studioMeasuredUpdate);
  }

  const reports = [];
  for (const slowdown of [1, 4]) {
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    const ordinary = [];
    const stress = [];
    await studio.select('Width').selectOption('840');
    await expect(studio.svg).toHaveAttribute('width', '840');
    for (let i = 0; i < 12; i++) {
      ordinary.push(await measure({ ...sample, title: `Analytics performance ${slowdown}-${i}` }));
    }
    await studio.select('Width').selectOption('360');
    await expect(studio.svg).toHaveAttribute('width', '360');
    for (let i = 0; i < 6; i++) {
      stress.push(await measure(stressPresentation(`Stress presentation ${slowdown}-${i}`)));
    }
    reports.push({ slowdown, ordinary: stats(ordinary), stress: stats(stress) });
  }

  await expect(studio.svg.locator('[data-node]')).toHaveCount(200);
  const graph = studio.svg.locator('[data-node="stress-flow"]');
  await expect(graph).toContainText('Handoff 13');
  await expect(studio.status).toHaveAttribute('data-state', 'valid');
  await info.attach('performance.json', {
    body: JSON.stringify(reports, null, 2),
    contentType: 'application/json',
  });
  console.log('Chromium editor input to render frame', JSON.stringify(reports));
  expect(reports[0].ordinary.p95ms).toBeLessThan(500);
  expect(reports[1].stress.p95ms).toBeLessThan(1800);

  const [download] = await Promise.all([page.waitForEvent('download'), studio.button('Export PNG').click()]);
  const pngPath = info.outputPath('bounded.png');
  await download.saveAs(pngPath);
  const png = await readFile(pngPath);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect(height).toBe(4096);
  expect(width * height).toBeLessThanOrEqual(16_000_000);

  const overLimit = stressPresentation();
  overLimit.slides[0].root.children[3].children.push({ id: 'extra', type: 'text', props: { text: 'Too many nodes' } });
  await studio.editor.fill(JSON.stringify(overLimit));
  await expect(studio.status).toHaveAttribute('data-state', 'invalid');
  await expect(studio.svgTitle).toHaveText('Stress presentation 4-5');
});
