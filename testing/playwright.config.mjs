import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.STUDIO_TEST_PORT || 4178);
const baseURL = 'http://127.0.0.1:' + port + '/studio/';
const brands = (process.env.STUDIO_TEST_CHANNELS || '').split(',').filter(Boolean);
const resultsDirectory = process.env.STUDIO_TEST_ARTIFACTS || './test-results';

export default defineConfig({
  testDir: './browser',
  outputDir: resultsDirectory,
  snapshotPathTemplate: '{testDir}/visual-baselines/{arg}{ext}',
  updateSnapshots: 'none',
  timeout: 35_000,
  expect: { timeout: 6_000 },
  workers: 2,
  reporter: [['list'], ['json', { outputFile: resultsDirectory + '/results.json' }]],
  use: {
    baseURL,
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' }, testIgnore: /visual\.spec\.mjs/ },
    { name: 'webkit', use: { browserName: 'webkit' }, testIgnore: /visual\.spec\.mjs/ },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec\.mjs/ },
    { name: 'mobile-webkit', use: { ...devices['iPhone 15'] }, testMatch: /mobile\.spec\.mjs/ },
    ...brands.map(channel => ({
      name: channel,
      use: {
        browserName: 'chromium',
        channel,
        launchOptions: channel === 'msedge' && process.env.STUDIO_EDGE_EXECUTABLE
          ? { executablePath: process.env.STUDIO_EDGE_EXECUTABLE }
          : undefined,
      },
      testMatch: /studio\.spec\.mjs/,
    })),
  ],
  webServer: {
    command: 'node serve-production.mjs',
    cwd: fileURLToPath(new URL('.', import.meta.url)),
    url: baseURL,
    timeout: 10_000,
  },
});
