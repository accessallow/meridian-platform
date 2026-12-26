import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// These tests run against the production build, served from a sub-folder by
// tools/static-server.mjs: what a static host such as GitHub Pages does (ADR 030).

/** Collects page errors, console errors and failed requests; the page must have none. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`${String(response.status())} ${response.url()}`);
  });
  return problems;
}

test('Mission Control runs from a sub-folder of a static host', async ({ page, baseURL }) => {
  const problems = watch(page);
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && !url.startsWith(baseURL ?? '')) outside.push(url);
  });

  await page.goto('./');

  await expect(page).toHaveTitle('Meridian Mission Control');
  await expect(page.getByRole('menubar', { name: 'Main menu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Your shift begins' })).toBeVisible();
  expect(problems).toEqual([]);
  expect(outside).toEqual([]);
});

test('the Plugin Manager reads the catalogue beside the page', async ({ page, baseURL }) => {
  const problems = watch(page);
  await page.goto('./');
  const catalogue = page.waitForResponse(`${baseURL ?? ''}plugins/catalog.json`);
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Tools' }).click();
  await page
    .getByRole('menu', { name: 'Tools' })
    .getByRole('menuitem', { name: /^Plugins/ })
    .click();
  await expect(page.locator('mp-plugin-manager')).toBeVisible();
  expect((await catalogue).status()).toBe(200);
  expect(problems).toEqual([]);
});

test('the layout survives a reload', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Window' }).click();
  await page
    .getByRole('menu', { name: 'Window' })
    .getByRole('menuitem', { name: /^Properties/ })
    .click();
  const properties = page.getByRole('tab', { name: 'Properties', exact: true });
  await expect(properties).toBeVisible();
  // Let the debounced save run, then reload.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(properties).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`the first screen is accessible (axe, WCAG 2.2 AA, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('./');
    await expect(page.getByRole('heading', { name: 'Your shift begins' })).toBeVisible();
    await page.getByRole('button', { name: 'What Is Real Here' }).click();
    await expect(page.getByRole('heading', { name: 'What is real here' })).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
