import { defineConfig, devices } from '@playwright/test';

const PORT = 4310;
/** The public website, with Mission Control's production build in it (e2e/mission, ADR 030). */
const MISSION_URL = 'http://localhost:4312/meridian-platform/demo/';
const isCI = !!process.env['CI'];

/**
 * End-to-end tests run against the CRM Studio host app served by the Angular dev server, and
 * against Mission Control's production build served as a static host would.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${String(PORT)}`,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: ['mission/**', 'performance.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'mission',
      testDir: './e2e/mission',
      // Without a graphics card the globe is drawn in software, and a start can take nearly 5 seconds.
      expect: { timeout: 15_000 },
      use: { ...devices['Desktop Chrome'], baseURL: MISSION_URL },
    },
    {
      // Times are only worth measuring on a machine that is not running the other tests too.
      name: 'performance',
      testMatch: 'performance.spec.ts',
      dependencies: ['chromium', 'mission'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      // The remote plugins and their catalogue (builds them if needed).
      command: 'node tools/plugin-server.mjs --port 4311',
      url: 'http://localhost:4311/catalog.json',
      reuseExistingServer: !isCI,
      timeout: 300_000,
    },
    {
      command: `npx ng serve crm-studio --port ${String(PORT)}`,
      url: `http://localhost:${String(PORT)}`,
      reuseExistingServer: !isCI,
      timeout: 300_000,
    },
    {
      // Always rebuilt, so that the tests never pass against an old build.
      command: 'node tools/static-server.mjs --site --base /meridian-platform/ --port 4312 --build',
      url: MISSION_URL,
      reuseExistingServer: !isCI,
      timeout: 300_000,
    },
  ],
});
