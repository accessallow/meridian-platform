import { defineConfig, devices } from '@playwright/test';

const PORT = 4310;
const isCI = !!process.env['CI'];

/** End-to-end tests run against the CRM Studio host app served by the Angular dev server. */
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
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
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
      timeout: 120_000,
    },
  ],
});
