import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome', exact: true })).toBeVisible();
}

async function openPlugins(page: Page) {
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Tools' }).click();
  await page
    .getByRole('menu', { name: 'Tools' })
    .getByRole('menuitem', { name: /^Plugins/ })
    .click();
  const manager = page.locator('mp-plugin-manager');
  await expect(manager).toBeVisible();
  return manager;
}

const reportsMenu = (page: Page) =>
  page.getByRole('menubar').getByRole('menuitem', { name: 'Reports' });

test.describe('plugins', () => {
  test('installs the remote crm.reports plugin, disables, enables and uninstalls it', async ({
    page,
  }) => {
    await open(page);
    await expect(reportsMenu(page)).toHaveCount(0);
    const manager = await openPlugins(page);
    const row = manager.getByRole('row', { name: /CRM Reports/ });
    await expect(row).toContainText('Apache-2.0');
    await row.getByRole('button', { name: 'Install' }).click();

    const wizard = page.getByRole('dialog', { name: 'Install CRM Reports' });
    await expect(wizard).toContainText('CRM Reports 0.1.0');
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect(wizard).toContainText('Apache License, Version 2.0');
    await expect(wizard.getByRole('button', { name: 'Finish' })).toBeDisabled();
    await wizard.getByRole('checkbox', { name: /I accept/ }).check();
    await wizard.getByRole('button', { name: 'Finish' }).click();
    await expect(wizard).toBeHidden({ timeout: 20_000 });

    // The remote's view renders in the host's window system: the singletons are shared.
    await reportsMenu(page).click();
    await page
      .getByRole('menu', { name: 'Reports' })
      .getByRole('menuitem', { name: /Sales Dashboard/ })
      .click();
    await expect(page.getByRole('heading', { name: 'Sales Dashboard' })).toBeVisible();
    await expect(page.getByText('Loaded at runtime from the crm.reports plugin.')).toBeVisible();

    await page.getByRole('tab', { name: /^Plugins/ }).click();
    await manager.getByRole('tab', { name: /^Installed/ }).click();
    const installed = manager.getByRole('row', { name: /CRM Reports/ });
    await expect(installed).toContainText('Enabled');
    await installed.getByRole('button', { name: 'Disable' }).click();
    await expect(installed).toContainText('Disabled');
    await expect(reportsMenu(page)).toHaveCount(0);
    await installed.getByRole('button', { name: 'Enable' }).click();
    await expect(installed).toContainText('Enabled');
    await expect(reportsMenu(page)).toBeVisible();

    // Installed plugins load again at startup.
    await page.reload();
    await expect(reportsMenu(page)).toBeVisible({ timeout: 20_000 });

    const again = await openPlugins(page);
    await again.getByRole('tab', { name: /^Installed/ }).click();
    await again
      .getByRole('row', { name: /CRM Reports/ })
      .getByRole('button', { name: 'Uninstall' })
      .click();
    await page
      .getByRole('alertdialog', { name: 'Uninstall Plugin' })
      .getByRole('button', { name: 'Yes' })
      .click();
    await expect(reportsMenu(page)).toHaveCount(0);
    await again.getByRole('tab', { name: /^Available/ }).click();
    await expect(again.getByRole('row', { name: /CRM Reports/ })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('tab', { name: 'Welcome', exact: true })).toBeVisible();
    await expect(reportsMenu(page)).toHaveCount(0);
  });
});
