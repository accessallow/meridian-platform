import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome' })).toBeVisible();
}

/** Opens a view from the Window menu. */
async function openView(page: Page, name: string) {
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Window' }).click();
  await page.getByRole('menu', { name: 'Window' }).getByRole('menuitem', { name }).click();
  await expect(page.getByRole('tab', { name })).toBeVisible();
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Sample data' });
const item = (page: Page, name: string) => tree(page).getByRole('treeitem', { name, exact: true });

async function openExplorer(page: Page) {
  await open(page);
  await openView(page, 'Sample Explorer');
  await expect(item(page, 'Sample data')).toBeVisible();
}

test.describe('explorer', () => {
  test('navigates the tree with the keyboard', async ({ page }) => {
    await openExplorer(page);
    await item(page, 'Sample data').click();
    await page.keyboard.press('ArrowDown');
    await expect(item(page, 'Accounts')).toHaveAttribute('aria-selected', 'true');
    await expect(item(page, 'Accounts')).toHaveAttribute('aria-expanded', 'false');
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'Accounts')).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('ArrowRight');
    await expect(item(page, 'Acme Corporation')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.type('ho');
    await expect(item(page, 'Hooli')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Shift+ArrowUp');
    await expect(item(page, 'Umbrella Retail')).toHaveAttribute('aria-selected', 'true');
    await expect(item(page, 'Hooli')).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('ArrowLeft');
    await expect(item(page, 'Accounts')).toHaveAttribute('aria-selected', 'true');
    await expect(tree(page)).toBeFocused();
  });

  test('the Properties view follows the selection and edits it', async ({ page }) => {
    await openExplorer(page);
    await openView(page, 'Properties');
    const properties = page.locator('mp-properties-view');
    await expect(properties).toContainText('No selection.');
    await item(page, 'Sample data').click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await item(page, 'Globex').click();
    await expect(properties.getByLabel('Name')).toHaveValue('Globex');
    await expect(properties.getByLabel('Id')).toHaveAttribute('readonly', '');

    const revenue = properties.getByLabel('Revenue');
    await revenue.fill('-5');
    await revenue.press('Enter');
    await expect(properties.getByRole('alert')).toContainText('Revenue cannot be negative.');
    await revenue.fill('999');
    await revenue.press('Enter');
    await expect(properties.getByRole('alert')).toHaveCount(0);

    const name = properties.getByLabel('Name');
    await name.fill('Globex Energy');
    await name.press('Enter');
    await expect(item(page, 'Globex Energy')).toBeVisible();
    // The Properties view keeps showing the node while it is itself active.
    await expect(properties.getByLabel('Revenue')).toHaveValue('999');
  });

  test('renames in place with F2 and deletes from the context menu', async ({ page }) => {
    await openExplorer(page);
    await item(page, 'Sample data').click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await item(page, 'Initech').click();
    await page.keyboard.press('F2');
    const field = tree(page).getByRole('textbox');
    await expect(field).toBeFocused();
    await field.fill('Initrode');
    await field.press('Enter');
    await expect(item(page, 'Initrode')).toBeVisible();
    await expect(tree(page)).toBeFocused();

    await page.keyboard.press('Shift+F10');
    const menu = page.locator('.mp-context-menu');
    await expect(menu.getByRole('menuitem', { name: 'Rename' })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'Delete' }).click();
    const confirm = page.getByRole('alertdialog', { name: 'Confirm Object Deletion' });
    await confirm.getByRole('button', { name: 'Yes' }).click();
    await expect(item(page, 'Initrode')).toHaveCount(0);
  });

  test('moves nodes by drag and drop, and copies with Copy and Paste', async ({ page }) => {
    await openExplorer(page);
    await item(page, 'Sample data').click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await item(page, 'Hooli').dragTo(item(page, 'Archive'));
    await expect(item(page, 'Archive')).toHaveAttribute('aria-expanded', 'true');
    await expect(item(page, 'Hooli')).toHaveAttribute('aria-level', '3');
    await expect(tree(page).getByRole('treeitem').filter({ hasText: 'Hooli' })).toHaveCount(1);

    await item(page, 'Acme Corporation').click();
    await page.keyboard.press('Control+C');
    await item(page, 'Archive').click();
    await page.keyboard.press('Control+V');
    await expect(item(page, 'Copy of Acme Corporation')).toBeVisible();
    await expect(item(page, 'Acme Corporation')).toBeVisible();
  });

  test('loads children asynchronously and virtualises 10,000 rows', async ({ page }) => {
    await openExplorer(page);
    await item(page, 'Generated (10,000)').click();
    await page.keyboard.press('ArrowRight');
    await expect(tree(page).getByRole('treeitem', { name: 'Please wait…' })).toBeVisible();
    await expect(item(page, 'Item 1')).toBeVisible();
    expect(await tree(page).getByRole('treeitem').count()).toBeLessThan(120);
    await page.keyboard.press('End');
    await expect(item(page, 'Item 10000')).toHaveAttribute('aria-selected', 'true');
    await expect(item(page, 'Item 10000')).toBeInViewport();
    expect(await tree(page).getByRole('treeitem').count()).toBeLessThan(120);
    await page.keyboard.press('Home');
    await expect(item(page, 'Sample data')).toBeInViewport();
  });

  test('sorts the outline view by a column', async ({ page }) => {
    await open(page);
    await openView(page, 'Sample Table');
    const grid = page.getByRole('treegrid', { name: 'Accounts' });
    const rows = grid.locator('[role="row"][data-node]');
    await expect(rows.first()).toContainText('Acme Corporation');
    await grid.getByRole('button', { name: 'Revenue' }).click();
    await expect(grid.getByRole('columnheader', { name: 'Revenue' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await expect(rows.first()).toContainText('Initech');
    await grid.getByRole('button', { name: 'Revenue' }).click();
    await expect(rows.first()).toContainText('Hooli');
  });
});
