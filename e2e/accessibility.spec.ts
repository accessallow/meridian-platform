import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

/** WCAG 2.2 A and AA rules. */
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Customers', exact: true })).toBeVisible();
}

async function menu(page: Page, top: string, item: RegExp) {
  await page.getByRole('menubar').getByRole('menuitem', { name: top }).click();
  await page.getByRole('menu', { name: top }).getByRole('menuitem', { name: item }).click();
}

/** Runs axe and fails with a readable list of the violations. */
async function expectAccessible(page: Page, include?: string) {
  let builder = new AxeBuilder({ page }).withTags(TAGS);
  if (include) builder = builder.include(include);
  const { violations } = await builder.analyze();
  const report = violations.map(
    (v) =>
      `${v.id} (${v.impact ?? ''}): ${v.help}\n  ${v.nodes
        .map((n) => n.target.join(' '))
        .slice(0, 5)
        .join('\n  ')}`,
  );
  expect(report, report.join('\n')).toEqual([]);
}

test.describe('accessibility (axe, WCAG 2.2 AA)', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`the workbench with the explorer, an editor, Properties and the Navigator (${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme });
      await open(page);
      await menu(page, 'Window', /^Properties/);
      await menu(page, 'Window', /^Navigator/);
      const tree = page.getByRole('tree', { name: 'Customers' });
      await tree.getByRole('treeitem', { name: /^CRM \(/ }).click();
      await page.keyboard.press('ArrowRight');
      await tree.getByRole('treeitem', { name: 'Customers', exact: true }).click();
      await page.keyboard.press('ArrowRight');
      const first = tree.locator('[role="treeitem"][aria-level="3"]').first();
      await first.click();
      await first.dblclick();
      await expect(
        page.locator('mp-multiview-editor').getByLabel('Name', { exact: true }),
      ).toBeVisible();
      await expectAccessible(page);
    });
  }

  for (const theme of ['light', 'dark'] as const) {
    test(`the Contribution Inspector, used with the keyboard (${theme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme });
      await open(page);
      await menu(page, 'Tools', /^Contribution Inspector/);
      const folders = page.getByRole('listbox', { name: 'Folders' });
      await folders.focus();
      await page.keyboard.press('End');
      await expect(folders.getByRole('option').last()).toHaveAttribute('aria-selected', 'true');
      await page.getByRole('searchbox', { name: 'Filter folders and entries' }).fill('Menu/Edit');
      await expect(page.locator('mp-contribution-inspector h3')).toContainText('Menu/Edit');
      await expect(page.locator('mp-contribution-inspector tbody tr').first()).toBeVisible();
      await expectAccessible(page, 'mp-contribution-inspector');
    });
  }

  test('dialogs: the New wizard, Options and About', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+Alt+N');
    await expect(page.getByRole('dialog', { name: 'New' })).toBeVisible();
    await expectAccessible(page, '.cdk-overlay-container');
    await page.keyboard.press('Escape');

    await page.keyboard.press('Control+Alt+S');
    await expect(page.getByRole('dialog', { name: 'Options' })).toBeVisible();
    await expectAccessible(page, '.cdk-overlay-container');
    await page
      .getByRole('dialog', { name: 'Options' })
      .getByRole('tab', { name: 'Keymap' })
      .click();
    await expect(page.getByRole('textbox', { name: 'Shortcut for Copy' })).toBeVisible();
    await expectAccessible(page, '.cdk-overlay-container');
    await page.keyboard.press('Escape');

    await menu(page, 'Help', /^About/);
    await expect(page.getByRole('dialog', { name: /^About/ })).toBeVisible();
    await expectAccessible(page, '.cdk-overlay-container');
  });

  test('the Plugin Manager, the Output window and the notification centre', async ({ page }) => {
    await open(page);
    await menu(page, 'Tools', /^Plugins/);
    await expect(
      page.locator('mp-plugin-manager').getByRole('row', { name: /CRM Reports/ }),
    ).toBeVisible();
    await page.getByRole('menubar').getByRole('menuitem', { name: 'Tools' }).click();
    await page
      .getByRole('menu', { name: 'Tools' })
      .getByRole('menuitem', { name: 'Samples' })
      .click();
    await page
      .getByRole('menu', { name: 'Samples' })
      .getByRole('menuitem', { name: /Run Sample Task/ })
      .click();
    await expect(page.getByRole('status').filter({ hasText: 'Sample task finished' })).toBeVisible({
      timeout: 15_000,
    });
    await expectAccessible(page);
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
    await expectAccessible(page, '.cdk-overlay-container');
  });
});
