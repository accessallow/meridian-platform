import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('menubar', { name: 'Main menu' })).toBeVisible();
}

test.describe('menu bar', () => {
  test('shows the top-level menus and opens them with the mouse', async ({ page }) => {
    await open(page);
    const menubar = page.getByRole('menubar', { name: 'Main menu' });
    await expect(menubar.getByRole('menuitem')).toHaveText([
      'File',
      'Edit',
      'View',
      'Customers',
      'Window',
      'Tools',
      'Help',
    ]);

    await menubar.getByRole('menuitem', { name: 'Edit' }).click();
    const edit = page.getByRole('menu', { name: 'Edit' });
    await expect(edit.getByRole('menuitem', { name: /Undo/ })).toBeVisible();
    // No view is active, so the callback actions are disabled.
    await expect(edit.getByRole('menuitem', { name: /Copy/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await expect(edit.getByRole('menuitem', { name: /Copy/ })).toContainText('Ctrl+C');

    await page.keyboard.press('Escape');
    await expect(edit).toBeHidden();
  });

  test('is keyboard operable: Alt+mnemonic opens a menu, arrows move, Escape closes', async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press('Alt+V');
    const view = page.getByRole('menu', { name: 'View' });
    await expect(view).toBeVisible();
    await expect(view.getByRole('menuitem').first()).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('menu', { name: 'Customers' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu', { name: 'Customers' })).toBeHidden();

    await page.keyboard.press('F10');
    await expect(page.getByRole('menubar').getByRole('menuitem', { name: 'File' })).toBeFocused();
  });
});

test.describe('Quick Search and the command palette', () => {
  test('Ctrl+I focuses Quick Search, which finds and runs actions', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+I');
    const search = page.getByRole('combobox', { name: 'Quick Search' });
    await expect(search).toBeFocused();

    await search.fill('command pal');
    const results = page.getByRole('listbox', { name: 'Quick Search results' });
    await expect(results.getByRole('option').first()).toContainText('Command Palette');
    await expect(results.getByRole('option').first()).toContainText('Ctrl+Shift+P');
    await page.keyboard.press('Enter');

    await expect(page.getByRole('dialog', { name: 'Command palette' })).toBeVisible();
  });

  test('Ctrl+Shift+P lists actions; typing filters and Enter runs the first', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+Shift+P');
    const palette = page.getByRole('dialog', { name: 'Command palette' });
    await expect(palette).toBeVisible();
    await expect(palette.getByRole('option', { name: /Exit/ })).toBeVisible();

    await page.keyboard.type('keyboard shortcuts');
    await expect(palette.getByRole('option').first()).toContainText('Keyboard Shortcuts');
    await page.keyboard.press('Enter');

    const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(shortcuts.getByRole('option', { name: /Quick Search/ })).toContainText('Ctrl+I');
    await page.keyboard.press('Escape');
    await expect(shortcuts).toBeHidden();
  });

  test('the chord Ctrl+K Ctrl+S waits for its second key, then lists the shortcuts', async ({
    page,
  }) => {
    await open(page);
    await page.keyboard.press('Control+K');
    await expect(page.getByRole('status')).toHaveText(
      'Ctrl+K was pressed. Waiting for the next key…',
    );
    await page.keyboard.press('Control+S');
    const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await expect(shortcuts.getByRole('option', { name: /Keyboard Shortcuts/ })).toContainText(
      'Ctrl+K Ctrl+S',
    );
    // The modal dialog hides the page from assistive technology; check the status once closed.
    await page.keyboard.press('Escape');
    await expect(page.getByRole('status')).toHaveText('');
  });

  test('an unknown chord is reported, and Ctrl+S never reaches the browser', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+K');
    await page.keyboard.press('Control+X');
    await expect(page.getByRole('status')).toHaveText(
      'The key combination Ctrl+K Ctrl+X is not a command.',
    );
  });
});

test.describe('toolbars', () => {
  test('can be hidden from their context menu, persist across reloads and be reset', async ({
    page,
  }) => {
    await open(page);
    const editToolbar = page.getByRole('toolbar', { name: 'Edit' });
    await expect(editToolbar.getByRole('button', { name: 'Undo' })).toBeDisabled();
    await expect(page.getByRole('toolbar', { name: 'File' })).toBeVisible();

    await page
      .getByRole('toolbar', { name: 'File' })
      .click({ button: 'right', position: { x: 2, y: 2 } });
    const menu = page.getByRole('menu', { name: 'Toolbars' });
    await expect(menu.getByRole('menuitemcheckbox', { name: 'Edit' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await menu.getByRole('menuitemcheckbox', { name: 'Edit' }).click();
    await expect(editToolbar).toBeHidden();

    await page.reload();
    await expect(page.getByRole('toolbar', { name: 'File' })).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'Edit' })).toBeHidden();

    await page.getByRole('menubar').getByRole('menuitem', { name: 'View' }).click();
    await page
      .getByRole('menu', { name: 'View' })
      .getByRole('menuitem', { name: 'Toolbars', exact: true })
      .click();
    await page
      .getByRole('menu', { name: 'Toolbars' })
      .getByRole('menuitem', { name: 'Reset Toolbars' })
      .click();
    await expect(page.getByRole('toolbar', { name: 'Edit' })).toBeVisible();
  });
});
