import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// Debris Watch installed at runtime from the files beside the production build (ADR 037).

const menu = (page: Page, name: string) =>
  page.getByRole('menubar').getByRole('menuitem', { name, exact: true });
const badge = (page: Page) => page.locator('mc-alarm-badge');
const manager = (page: Page) => page.locator('mp-plugin-manager');

async function choose(page: Page, name: string, item: RegExp) {
  await menu(page, name).click();
  await page.getByRole('menu', { name }).getByRole('menuitem', { name: item }).click();
}

async function install(page: Page) {
  await choose(page, 'Tools', /^Plugins/);
  await manager(page)
    .getByRole('row', { name: /Debris Watch/ })
    .getByRole('button', { name: 'Install' })
    .click();
  const wizard = page.getByRole('dialog', { name: 'Install Debris Watch' });
  await wizard.getByRole('button', { name: 'Next' }).click();
  await expect(wizard).toContainText('Permission is hereby granted');
  await wizard.getByRole('checkbox', { name: /I accept/ }).check();
  await wizard.getByRole('button', { name: 'Finish' }).click();
  await expect(wizard).toBeHidden({ timeout: 20_000 });
}

test('installing Debris Watch adds a menu, a view and alarms, without a reload', async ({
  page,
}) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  const files: string[] = [];
  page.on('request', (request) => {
    const [, file] = request.url().split('/plugins/debris/');
    if (file) files.push(file);
  });
  await page.goto('./');
  await expect(badge(page)).toHaveText('No open alarms');
  await expect(menu(page, 'Debris')).toHaveCount(0);
  await install(page);

  await expect(menu(page, 'Debris')).toBeVisible();
  await expect(badge(page)).toHaveText('1 alarm, 1 warning');
  // The plugin runs on the console's own Angular and platform; it brought no second one.
  expect(files.length).toBeGreaterThan(1);
  expect(files.filter((f) => /^_(angular|meridian|mc)_/.test(f))).toEqual([]);

  // From the alarm to the approach, and every view turns to the satellite.
  await badge(page).getByRole('button').click();
  await page.getByRole('row', { name: /Heron 1 · Close approach/ }).dblclick();
  const view = page.locator('mc-approaches-view');
  await expect(view.locator('figcaption')).toContainText('passes Heron 1 at 0.62 km');
  await expect(page.locator('mc-values-view caption')).toContainText('Heron 1');
  await expect(view.getByRole('row', { name: /Petrel 1 · Fragment/ }).first()).toBeVisible();

  // It is there again after a reload, and gone when it is disabled.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(menu(page, 'Debris')).toBeVisible();
  await expect(view).toBeVisible();
  await choose(page, 'Tools', /^Plugins/);
  await manager(page)
    .getByRole('tab', { name: /^Installed/ })
    .click();
  await manager(page)
    .getByRole('row', { name: /Debris Watch/ })
    .getByRole('button', { name: 'Disable' })
    .click();
  await expect(menu(page, 'Debris')).toHaveCount(0);
  await expect(view).toHaveCount(0);
  await expect(badge(page)).toHaveText('No open alarms');
  expect(problems).toEqual([]);
});

for (const theme of ['light', 'dark'] as const) {
  test(`Debris Watch is accessible (axe, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('./');
    await install(page);
    await choose(page, 'Debris', /^Close Approaches/);
    const row = page.locator('mc-approaches-view').getByRole('row', { name: /Petrel 1/ });
    await row.first().click();
    await expect(page.locator('mc-approaches-view figcaption')).toContainText('passes Petrel 1');
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([]);
  });
}
