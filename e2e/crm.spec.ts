import AxeBuilder from '@axe-core/playwright';
import { expect, Locator, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Customers', exact: true })).toBeVisible();
}

async function menu(page: Page, top: string, item: RegExp) {
  await page.getByRole('menubar').getByRole('menuitem', { name: top }).click();
  await page.getByRole('menu', { name: top }).getByRole('menuitem', { name: item }).click();
}

const tree = (page: Page) => page.getByRole('tree', { name: 'Customers' });

/** Expands CRM › Customers and returns the customer rows (level 3). */
async function customers(page: Page): Promise<Locator> {
  const root = tree(page).getByRole('treeitem', { name: /^CRM \(/ });
  await root.click();
  if ((await root.getAttribute('aria-expanded')) !== 'true')
    await page.keyboard.press('ArrowRight');
  const folder = tree(page).getByRole('treeitem', { name: 'Customers', exact: true });
  await folder.click();
  if ((await folder.getAttribute('aria-expanded')) !== 'true')
    await page.keyboard.press('ArrowRight');
  const rows = tree(page).locator('[role="treeitem"][aria-level="3"]');
  await expect(rows.first()).toBeVisible();
  return rows;
}

/** Right-clicks `item` and returns the labels of its context menu, without mnemonics or keys. */
async function contextMenu(page: Page, item: Locator): Promise<string[]> {
  await item.click({ button: 'right' });
  return menuLabels(page);
}

/** The labels of the open context menu. */
async function menuLabels(page: Page): Promise<string[]> {
  const items = page.locator('.mp-context-menu').getByRole('menuitem');
  await expect(items.first()).toBeVisible();
  return items.evaluateAll((elements) =>
    elements.map((e) => e.querySelector('mp-mnemonic-label')?.textContent.trim() ?? ''),
  );
}

test.describe('CRM Studio', () => {
  test('explores customers, orders and products, and shows the outline table', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Data: IndexedDB')).toBeVisible();
    const rows = await customers(page);
    const first = rows.first();
    await first.click();
    await page.keyboard.press('ArrowRight');
    await expect(tree(page).locator('[role="treeitem"][aria-level="4"]').first()).toContainText(
      'O-',
    );
    await expect(tree(page).locator('[aria-level="3"]')).not.toHaveCount(0);
    expect(await tree(page).getAttribute('aria-label')).toBe('Customers');

    await page.getByRole('button', { name: 'Show as table' }).click();
    const grid = page.getByRole('treegrid', { name: 'Customers table' });
    await expect(grid.getByRole('columnheader', { name: 'Credit limit' })).toBeVisible();
    await expect(grid.locator('[role="row"][data-node]').first()).toBeVisible();
    await page.getByRole('button', { name: 'Show as table' }).click();
    await expect(tree(page)).toBeVisible();
  });

  test('opens a customer in the MultiView editor, edits the form with undo, saves, and the explorer follows', async ({
    page,
  }) => {
    await open(page);
    const rows = await customers(page);
    const first = rows.first();
    const name = (await first.textContent())?.trim() ?? '';
    await first.dblclick();
    const editor = page.locator('mp-multiview-editor');
    await expect(editor.getByRole('tab', { name: 'Form' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(editor.getByRole('tablist').getByRole('tab')).toHaveText([
      'Form',
      'JSON Source',
      'History',
    ]);
    const nameField = editor.getByLabel('Name', { exact: true });
    await expect(nameField).toHaveValue(name);

    await editor.getByLabel('E-mail').fill('not-an-email');
    await expect(editor.getByText('Enter a valid e-mail address.')).toBeVisible();
    await menu(page, 'Edit', /^Undo/);
    await expect(editor.getByText('Enter a valid e-mail address.')).toBeHidden();

    await nameField.fill(`${name} Renamed`);
    const tab = page.getByRole('tab', { name: new RegExp(`^${name} Renamed`) });
    await expect(tab).toHaveAccessibleName(/modified/);
    await editor.getByRole('tab', { name: 'JSON Source' }).click();
    await expect(editor.getByRole('textbox', { name: /^Source of/ })).toHaveValue(/Renamed/);
    await editor.getByRole('tab', { name: 'History' }).click();
    await expect(editor.getByRole('list', { name: 'History' })).toContainText(`Name: ${name}`);

    await editor.getByRole('tab', { name: 'Form' }).click();
    await nameField.focus();
    await page.keyboard.press('Control+S');
    await expect(tab).not.toHaveAccessibleName(/modified/);
    await expect(tree(page).getByRole('treeitem', { name: `${name} Renamed` })).toBeVisible();
  });

  test('the customer form draws text, select, number and date fields at one height', async ({
    page,
  }) => {
    await open(page);
    const rows = await customers(page);
    await rows.first().dblclick();
    const editor = page.locator('mp-multiview-editor');
    await expect(editor.getByLabel('Name', { exact: true })).toBeVisible();
    const heights = await Promise.all(
      ['Name', 'Kind', 'E-mail', 'Segment', 'Credit limit', 'Customer since'].map(
        async (label) => (await editor.getByLabel(label, { exact: true }).boundingBox())?.height,
      ),
    );
    expect(new Set(heights).size).toBe(1);
  });

  test('the Navigator follows the selected customer, and Properties edit one or many', async ({
    page,
  }) => {
    await open(page);
    await menu(page, 'Window', /^Navigator/);
    await menu(page, 'Window', /^Properties/);
    const rows = await customers(page);
    await rows.nth(0).click();
    const navigator = page.locator('mp-navigator-view');
    await expect(navigator.getByRole('table', { name: 'Orders' })).toBeVisible();
    await expect(navigator).toContainText('Total');
    const properties = page.locator('mp-properties-view');
    const city = properties.getByLabel('City');
    await city.fill('Springfield');
    await city.press('Enter');
    await expect(rows.nth(0)).toBeVisible();

    await rows.nth(1).click({ modifiers: ['Control'] });
    await expect(properties.getByLabel('City')).toHaveValue('');
    await properties.getByLabel('Country').fill('Utopia');
    await properties.getByLabel('Country').press('Enter');
    await rows.nth(1).click();
    await expect(properties.getByLabel('Country')).toHaveValue('Utopia');
    await rows.nth(0).click();
    await expect(properties.getByLabel('Country')).toHaveValue('Utopia');
    await expect(properties.getByLabel('City')).toHaveValue('Springfield');
  });

  test('the tree keeps its expanded nodes across a reload', async ({ page }) => {
    await open(page);
    const rows = await customers(page);
    // Names repeat in the sample data; the tooltip adds the city.
    const title = (await rows.nth(1).getAttribute('title')) ?? '';
    await rows.nth(1).click();
    await page.keyboard.press('ArrowRight');
    const customer = tree(page).locator(`[role="treeitem"][title="${title}"]`);
    await expect(customer).toHaveAttribute('aria-expanded', 'true');

    // Let the debounced save run, then reload.
    await page.waitForTimeout(600);
    await page.reload();
    await expect(customer).toHaveAttribute('aria-expanded', 'true');
    await expect(tree(page).locator('[role="treeitem"][aria-level="4"]').first()).toContainText(
      'O-',
    );
    await expect(
      tree(page).locator('[role="treeitem"][aria-level="3"][aria-posinset="1"]'),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  test('moves an order to another customer by drag and drop', async ({ page }) => {
    await open(page);
    const rows = await customers(page);
    await rows.nth(0).click();
    await page.keyboard.press('ArrowRight');
    const order = tree(page).locator('[role="treeitem"][aria-level="4"]').first();
    const orderName = (await order.textContent())?.trim() ?? '';
    const target = rows.nth(1);
    await order.dragTo(target);
    await target.click();
    if ((await target.getAttribute('aria-expanded')) !== 'true')
      await page.keyboard.press('ArrowRight');
    await expect(tree(page).getByRole('treeitem', { name: orderName })).toHaveAttribute(
      'aria-level',
      '4',
    );
    await expect(tree(page).getByRole('treeitem', { name: orderName })).toHaveCount(1);
  });

  test('every item has a context menu with the actions that apply to it', async ({ page }) => {
    await open(page);
    const root = tree(page).getByRole('treeitem', { name: /^CRM \(/ });
    expect(await contextMenu(page, root)).toEqual(['Refresh']);
    await page.keyboard.press('Escape');

    const rows = await customers(page);
    const folder = tree(page).getByRole('treeitem', { name: 'Customers', exact: true });
    expect(await contextMenu(page, folder)).toEqual(['New Customer…', 'Refresh']);
    await page.keyboard.press('Escape');

    const first = rows.nth(0);
    expect(await contextMenu(page, first)).toEqual([
      'Open',
      'Export to CSV',
      'Copy',
      'Delete',
      'Rename',
      'Refresh',
      'Properties',
    ]);
    await page.keyboard.press('Escape');

    await first.click();
    await page.keyboard.press('ArrowRight');
    const order = tree(page).locator('[role="treeitem"][aria-level="4"]').first();
    const orderName = (await order.textContent())?.trim() ?? '';
    expect(await contextMenu(page, order)).toEqual(['Open Customer', 'Cut', 'Copy', 'Properties']);
    await page.locator('.mp-context-menu').getByRole('menuitem', { name: 'Cut' }).click();

    // A cut order pastes onto another customer, which then offers Paste.
    const target = rows.nth(1);
    const targetMenu = await contextMenu(page, target);
    expect(targetMenu).toContain('Paste');
    await page.locator('.mp-context-menu').getByRole('menuitem', { name: 'Paste' }).click();
    await target.click();
    if ((await target.getAttribute('aria-expanded')) !== 'true')
      await page.keyboard.press('ArrowRight');
    const moved = tree(page).getByRole('treeitem', { name: orderName });
    await expect(moved).toHaveCount(1);
    await contextMenu(page, moved);
    await page.locator('.mp-context-menu').getByRole('menuitem', { name: 'Open Customer' }).click();
    await expect(
      page.locator('mp-multiview-editor').getByRole('tab', { name: 'Form' }),
    ).toBeVisible();

    // Collapse Customers so Products is in view, then use the keyboard on a product.
    await folder.click();
    await page.keyboard.press('ArrowLeft');
    const products = tree(page).getByRole('treeitem', { name: 'Products', exact: true });
    expect(await contextMenu(page, products)).toEqual(['Refresh']);
    await page.keyboard.press('Escape');
    await products.click();
    await page.keyboard.press('ArrowRight');
    await expect(products).toHaveAttribute('aria-expanded', 'true');
    await expect(
      tree(page)
        .getByRole('treeitem', { name: /^Hardware/ })
        .first(),
    ).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Shift+F10');
    expect(await menuLabels(page)).toEqual(['Copy', 'Properties']);
  });

  test('creates a customer with the New Customer wizard and deletes it again', async ({ page }) => {
    await open(page);
    await menu(page, 'Customers', /^New Customer/);
    const wizard = page.getByRole('dialog', { name: 'New Customer' });
    await expect(
      wizard.getByRole('navigation', { name: 'Steps' }).getByRole('listitem'),
    ).toHaveText(['Customer Type', 'Company', 'Contact and Credit']);
    await wizard.getByRole('radio', { name: 'A person' }).check();
    await expect(
      wizard.getByRole('navigation', { name: 'Steps' }).getByRole('listitem'),
    ).toHaveText(['Customer Type', 'Person', 'Contact and Credit']);
    await wizard.getByRole('button', { name: 'Next' }).click();
    await expect(wizard.getByRole('button', { name: 'Next' })).toBeDisabled();
    await wizard.getByLabel('First name:').fill('Zelda');
    await wizard.getByLabel('Last name:').fill('Zuse');
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByLabel('E-mail:').fill('zelda@');
    await expect(wizard).toContainText('Enter a valid e-mail address.');
    await wizard.getByLabel('E-mail:').fill('zelda@example.com');
    await wizard.getByLabel('City:').fill('Berlin');
    await wizard.getByRole('button', { name: 'Finish' }).click();
    await expect(wizard).toBeHidden();
    await expect(page.getByRole('tab', { name: /^Zelda Zuse/ })).toBeVisible();

    const rows = await customers(page);
    // The customers are sorted and virtualised: type-ahead scrolls to the new one.
    await page.keyboard.type('Zelda');
    const created = tree(page).getByRole('treeitem', { name: 'Zelda Zuse' });
    await expect(created).toHaveAttribute('aria-selected', 'true');
    await created.click({ button: 'right' });
    await page
      .locator('.mp-context-menu')
      .getByRole('menuitem', { name: /^Delete/ })
      .click();
    await page
      .getByRole('alertdialog', { name: 'Confirm Object Deletion' })
      .getByRole('button', { name: 'Yes' })
      .click();
    await expect(created).toHaveCount(0);
    await expect(rows.first()).toBeVisible();
  });

  test('exports customers to CSV with progress into the Output window', async ({ page }) => {
    await open(page);
    const rows = await customers(page);
    await rows.nth(0).click();
    await rows.nth(2).click({ modifiers: ['Shift'] });
    await menu(page, 'Customers', /^Export to CSV/);
    const log = page.getByRole('log', { name: 'Export' });
    await expect(log).toContainText('id,name,kind,email');
    await expect(page.getByRole('status').filter({ hasText: 'Export finished' })).toContainText(
      '3 customers',
    );
    await expect(log).toContainText('Exported 3 customers.');
  });

  test('the Output window renders only the lines in view of a long export', async ({ page }) => {
    await open(page);
    const rows = await customers(page);
    await rows.nth(0).click();
    await page.keyboard.press('Shift+End');
    await menu(page, 'Customers', /^Export to CSV/);
    const log = page.getByRole('log', { name: 'Export' });
    // It follows the end as lines arrive.
    await expect(log).toContainText('Exported 200 customers.', { timeout: 15_000 });
    const lines = log.locator('.line');
    expect(await lines.count()).toBeLessThan(100);
    await log.evaluate((element) => {
      element.scrollTop = 0;
    });
    await expect(log).toContainText('Exporting 200 customers');
    await expect(log).not.toContainText('Exported 200 customers.');
    // It stays where the user scrolled to: rendering a line must not scroll to it.
    await page.waitForTimeout(300);
    expect(await log.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await lines.count()).toBeLessThan(100);
  });

  test('finds customers and orders with Quick Search', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+I');
    await page.keyboard.type('O-00001');
    const results = page.getByRole('listbox', { name: 'Quick Search results' });
    const order = results.getByRole('option', { name: /O-00001 ·/ });
    await expect(order).toBeVisible();
    await order.click();
    await expect(
      page.locator('mp-multiview-editor').getByRole('tab', { name: 'Form' }),
    ).toBeVisible();
  });

  test('enabling crm.data.rest swaps the data source live', async ({ page }) => {
    await open(page);
    await expect(page.getByText('Data: IndexedDB')).toBeVisible();
    await menu(page, 'Tools', /^Plugins/);
    const manager = page.locator('mp-plugin-manager');
    await manager.getByRole('tab', { name: /^Installed/ }).click();
    const rest = manager.getByRole('row', { name: /CRM Data \(REST API\)/ });
    await expect(rest).toContainText('Disabled');
    await rest.getByRole('button', { name: 'Enable' }).click();
    await expect(rest).toContainText('Enabled');
    await expect(page.getByText('Data: REST API')).toBeVisible();
    await expect(tree(page).getByRole('treeitem', { name: 'CRM (REST API)' })).toBeVisible();
    await manager
      .getByRole('row', { name: /CRM Data \(REST API\)/ })
      .getByRole('button', { name: 'Disable' })
      .click();
    await expect(page.getByText('Data: IndexedDB')).toBeVisible();
  });

  test('installing crm.reports adds the dashboard, an Insights element, options, a role and the eager bridge', async ({
    page,
  }) => {
    await open(page);
    await menu(page, 'Tools', /^Plugins/);
    const manager = page.locator('mp-plugin-manager');
    await manager
      .getByRole('row', { name: /CRM Reports/ })
      .getByRole('button', { name: 'Install' })
      .click();
    const wizard = page.getByRole('dialog', { name: 'Install CRM Reports' });
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByRole('checkbox', { name: /I accept/ }).check();
    await wizard.getByRole('button', { name: 'Finish' }).click();
    await expect(wizard).toBeHidden({ timeout: 20_000 });

    await menu(page, 'Reports', /^Sales Dashboard/);
    const dashboard = page.locator('crm-sales-dashboard');
    await expect(dashboard.getByRole('figure', { name: 'Revenue, last 12 months' })).toBeVisible();
    await expect(
      dashboard.getByRole('list', { name: 'Key figures' }).getByRole('listitem'),
    ).toHaveCount(4);
    const topCustomers = dashboard.getByRole('figure', { name: 'Top customers' });
    await topCustomers.getByRole('button').first().hover();
    await expect(dashboard.locator('.tooltip')).toBeVisible();
    await dashboard
      .getByRole('figure', { name: 'Orders by status' })
      .getByRole('button', { name: /^Open \d/ })
      .click();
    await expect(
      dashboard.getByRole('heading', { name: /^Open orders, last 12 months: \d+ orders?$/ }),
    ).toBeFocused();
    await expect(
      dashboard
        .getByRole('table', { name: /^Open orders/ })
        .getByRole('row')
        .nth(1),
    ).toContainText('Open');
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .include('crm-sales-dashboard')
      .analyze();
    expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

    const rows = await customers(page);
    await rows.first().dblclick();
    const editor = page.locator('mp-multiview-editor');
    await expect(editor.getByRole('tablist').getByRole('tab')).toHaveText([
      'Form',
      'JSON Source',
      'Insights',
      'History',
    ]);
    await editor.getByRole('tab', { name: 'Insights' }).click();
    await expect(editor.getByText('Average order')).toBeVisible();

    await menu(page, 'Window', /^Navigator/);
    await rows.first().click();
    const navigator = page.locator('mp-navigator-view');
    await navigator.getByRole('combobox').selectOption({ label: 'Sales Trend' });
    await expect(navigator.getByRole('img')).toBeVisible();

    await page.keyboard.press('Control+Alt+S');
    const options = page.getByRole('dialog', { name: 'Options' });
    await options.getByRole('tab', { name: 'Reports' }).click();
    await options.getByLabel('Months on the revenue chart:').selectOption('6');
    await options.getByRole('button', { name: 'OK' }).click();
    await page.getByRole('tab', { name: /^Sales Dashboard/ }).click();
    await expect(dashboard.getByRole('figure', { name: 'Revenue, last 6 months' })).toBeVisible();
    await expect(dashboard.getByLabel('Period:')).toHaveValue('6');

    const top = topCustomers.getByRole('button').first();
    const name = (await top.locator('text.label').textContent())?.trim() ?? '';
    await top.click();
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await expect(page.getByRole('tab', { name: new RegExp(`^${escaped}`) })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await page.getByRole('menubar').getByRole('menuitem', { name: 'Window' }).click();
    await page
      .getByRole('menu', { name: 'Window' })
      .getByRole('menuitem', { name: /^Layouts/ })
      .click();
    await expect(
      page
        .getByRole('menu', { name: 'Layouts' })
        .getByRole('menuitemcheckbox', { name: 'Reports' }),
    ).toBeVisible();
  });
});
