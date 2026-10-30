import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome' })).toBeVisible();
}

const steps = (page: Page) =>
  page
    .getByRole('dialog', { name: 'New' })
    .getByRole('navigation', { name: 'Steps' })
    .getByRole('listitem');

test.describe('dialogs and wizards', () => {
  test('creates an account with the branching New wizard', async ({ page }) => {
    await open(page);
    await page.getByRole('menubar').getByRole('menuitem', { name: 'File' }).click();
    await page.getByRole('menu', { name: 'File' }).getByRole('menuitem', { name: /New…/ }).click();

    const dialog = page.getByRole('dialog', { name: 'New' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('option', { name: 'CRM Samples' }).click();
    await expect(
      dialog
        .getByRole('listbox', { name: 'Categories:' })
        .getByRole('option', { name: 'CRM Samples' }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(dialog.getByRole('option', { name: 'Sample Account' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(dialog.getByRole('region', { name: 'Description:' })).toContainText(
      'branching wizard',
    );
    await expect(steps(page)).toHaveText(['Choose Template', 'Account Type', 'Company', 'Sales']);
    await expect(dialog.getByRole('button', { name: 'Back' })).toBeDisabled();

    await dialog.getByRole('button', { name: 'Next' }).click();
    await expect(dialog.getByRole('radio', { name: 'A business' })).toBeFocused();
    await dialog.getByRole('radio', { name: 'An individual person' }).check();
    await expect(steps(page)).toHaveText(['Choose Template', 'Account Type', 'Person', 'Sales']);

    await page.keyboard.press('Enter');
    await expect(dialog.getByLabel('First name:')).toBeFocused();
    await expect(dialog).toContainText('Enter the first and last name.');
    await expect(dialog.getByRole('button', { name: 'Next' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Finish' })).toBeDisabled();
    await dialog.getByLabel('First name:').fill('Ada');
    await dialog.getByLabel('Last name:').fill('Lovelace');
    await page.keyboard.press('Enter');
    await expect(dialog.getByLabel('Annual revenue (thousands):')).toBeFocused();

    await dialog.getByRole('button', { name: 'Back' }).click();
    await expect(dialog.getByLabel('First name:')).toHaveValue('Ada');
    await dialog.getByRole('button', { name: 'Next' }).click();

    const revenue = dialog.getByLabel('Annual revenue (thousands):');
    await revenue.fill('-1');
    await expect(dialog).toContainText('Revenue cannot be negative.');
    await expect(dialog.getByRole('button', { name: 'Finish' })).toBeDisabled();
    await revenue.fill('42');
    await dialog.getByRole('button', { name: 'Finish' }).click();
    await expect(dialog.getByRole('progressbar')).toBeVisible();
    await expect(dialog).toBeHidden();

    const balloon = page.getByRole('status').filter({ hasText: 'Account created' });
    await expect(balloon).toContainText('Ada Lovelace was added to Accounts.');
    await balloon.getByRole('button', { name: 'Show Sample Explorer' }).click();
    const tree = page.getByRole('tree', { name: 'Sample data' });
    await tree.getByRole('treeitem', { name: 'Sample data', exact: true }).click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await expect(tree.getByRole('treeitem', { name: 'Ada Lovelace' })).toBeVisible();
  });

  test('opens New with its shortcut and cancels with Escape, restoring the focus', async ({
    page,
  }) => {
    await open(page);
    const tab = page.getByRole('tab', { name: 'Welcome' });
    await tab.click();
    await expect(tab).toBeFocused();
    await page.keyboard.press('Control+Alt+N');
    const dialog = page.getByRole('dialog', { name: 'New' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('option', { name: 'Customer', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(tab).toBeFocused();
  });

  test('asks before deleting and keeps the node on No, pressed with Alt+N', async ({ page }) => {
    await open(page);
    await page.getByRole('menubar').getByRole('menuitem', { name: 'Window' }).click();
    await page
      .getByRole('menu', { name: 'Window' })
      .getByRole('menuitem', { name: 'Sample Explorer' })
      .click();
    const tree = page.getByRole('tree', { name: 'Sample data' });
    await tree.getByRole('treeitem', { name: 'Sample data', exact: true }).click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await tree.getByRole('treeitem', { name: 'Globex' }).click();
    await page.keyboard.press('Delete');
    const confirm = page.getByRole('alertdialog', { name: 'Confirm Object Deletion' });
    await expect(confirm).toContainText('Are you sure you want to delete "Globex"?');
    await expect(confirm.getByRole('button', { name: 'Yes' })).toBeFocused();
    await expect(confirm.getByRole('button', { name: 'No' })).toHaveAttribute(
      'aria-keyshortcuts',
      'Alt+N',
    );
    // Alt and the underlined letter presses No (Alt+N would otherwise reach the menu bar).
    await page.keyboard.press('Alt+N');
    await expect(confirm).toBeHidden();
    await expect(tree.getByRole('treeitem', { name: 'Globex' })).toBeVisible();
    await expect(tree).toBeFocused();
  });
});
