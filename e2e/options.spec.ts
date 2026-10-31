import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome', exact: true })).toBeVisible();
}

async function menu(page: Page, top: string, item: RegExp) {
  await page.getByRole('menubar').getByRole('menuitem', { name: top }).click();
  await page.getByRole('menu', { name: top }).getByRole('menuitem', { name: item }).click();
}

const options = (page: Page) => page.getByRole('dialog', { name: 'Options' });

test.describe('options, branding and theming', () => {
  test('switches the theme, density and contrast, and keeps them after a reload', async ({
    page,
  }) => {
    await open(page);
    await menu(page, 'Tools', /^Options/);
    const dialog = options(page);
    await dialog.getByRole('tab', { name: 'Appearance' }).click();
    await dialog.getByRole('radio', { name: 'Dark' }).check();
    await dialog.getByRole('radio', { name: 'Comfortable' }).check();
    await dialog.getByLabel('Font size (pixels):').fill('15');
    await dialog.getByRole('button', { name: 'Apply' }).click();
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-mp-theme', 'dark');
    await expect(root).toHaveAttribute('data-mp-density', 'comfortable');
    await dialog.getByRole('checkbox', { name: 'High contrast' }).check();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await expect(root).toHaveAttribute('data-mp-contrast', 'high');
    const background = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--mp-color-background'),
    );
    expect(background.trim()).toBe('#000000');

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-mp-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-mp-contrast', 'high');
    const size = await page.evaluate(() =>
      document.documentElement.style.getPropertyValue('--mp-font-size'),
    );
    expect(size).toBe('15px');
  });

  test('searches options, cancels edits, and opens panels from Quick Search', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+Alt+S');
    const dialog = options(page);
    await dialog.getByRole('searchbox', { name: 'Search options' }).fill('contrast');
    await expect(dialog.getByRole('tablist', { name: 'Categories' }).getByRole('tab')).toHaveText([
      'Appearance',
    ]);
    await dialog.getByRole('radio', { name: 'Light' }).check();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('html')).not.toHaveAttribute('data-mp-theme', 'light');

    await page.keyboard.press('Control+I');
    await page.keyboard.type('keymap');
    await page
      .getByRole('listbox', { name: 'Quick Search results' })
      .getByRole('option', { name: /Keymap › Keymap/ })
      .click();
    await expect(dialog.getByRole('textbox', { name: 'Shortcut for Copy' })).toBeVisible();
  });

  test('changes a key binding in the Keymap panel', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+Alt+S');
    const dialog = options(page);
    await dialog.getByRole('tab', { name: 'Keymap' }).click();
    await dialog.getByLabel('Filter:').fill('quick search');
    const field = dialog.getByRole('textbox', { name: 'Shortcut for Quick Search' });
    await expect(field).toHaveValue('Ctrl+I');
    await field.focus();
    await page.keyboard.press('Control+Shift+F');
    await expect(field).toHaveValue('Ctrl+Shift+F');
    await dialog.getByRole('button', { name: 'OK' }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole('tab', { name: 'Welcome', exact: true }).click();
    await page.keyboard.press('Control+Shift+F');
    await expect(page.getByRole('combobox', { name: 'Quick Search' })).toBeFocused();
  });

  test('draws check boxes and radio buttons in the theme colours', async ({ page }) => {
    await open(page);
    await menu(page, 'Tools', /^Options/);
    const dialog = options(page);
    await dialog.getByRole('tab', { name: 'Appearance' }).click();
    const token = (name: string) =>
      page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);
    const colour = (value: string) =>
      page.evaluate((v) => {
        const probe = document.createElement('i');
        probe.style.color = v;
        document.body.append(probe);
        const rgb = getComputedStyle(probe).color;
        probe.remove();
        return rgb;
      }, value.trim());
    const style = (name: string) =>
      dialog.getByRole(name === 'Light' ? 'radio' : 'checkbox', { name }).evaluate((input) => {
        const computed = getComputedStyle(input);
        return { appearance: computed.appearance, background: computed.backgroundColor };
      });
    const accent = await colour(await token('--mp-color-accent'));
    const surface = await colour(await token('--mp-color-surface'));
    expect(await style('High contrast')).toEqual({ appearance: 'none', background: surface });
    await dialog.getByRole('checkbox', { name: 'High contrast' }).check();
    expect(await style('High contrast')).toEqual({ appearance: 'none', background: accent });
    await dialog.getByRole('radio', { name: 'Light' }).check();
    expect((await style('Light')).background).toBe(accent);
  });

  test('turns off the delete confirmation in General', async ({ page }) => {
    await open(page);
    await page.keyboard.press('Control+Alt+S');
    const dialog = options(page);
    await dialog.getByRole('checkbox', { name: 'Ask before deleting' }).uncheck();
    await dialog.getByRole('button', { name: 'OK' }).click();
    await menu(page, 'Window', /^Sample Explorer/);
    const tree = page.getByRole('tree', { name: 'Sample data' });
    await tree.getByRole('treeitem', { name: 'Sample data', exact: true }).click();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await tree.getByRole('treeitem', { name: 'Hooli' }).click();
    await page.keyboard.press('Delete');
    await expect(tree.getByRole('treeitem', { name: 'Hooli' })).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
  });

  test('customises the toolbars and keeps the change after a reload', async ({ page }) => {
    await open(page);
    const edit = page.getByRole('toolbar', { name: 'Edit' });
    await expect(edit.getByRole('button', { name: 'Copy' })).toBeVisible();
    await menu(page, 'View', /^Customize Toolbars/);
    const dialog = page.getByRole('dialog', { name: 'Customize Toolbars' });
    await dialog
      .getByRole('list', { name: 'Edit buttons' })
      .getByRole('checkbox', { name: 'Copy' })
      .uncheck();
    await expect(edit.getByRole('button', { name: 'Copy' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Close' }).click();
    await page.reload();
    await expect(
      page.getByRole('toolbar', { name: 'Edit' }).getByRole('button', { name: 'Undo' }),
    ).toBeVisible();
    await expect(
      page.getByRole('toolbar', { name: 'Edit' }).getByRole('button', { name: 'Copy' }),
    ).toHaveCount(0);
  });

  test('shows the CRM branding', async ({ page }) => {
    await open(page);
    await expect(page).toHaveTitle('Meridian CRM Studio');
    expect(await page.locator('link[rel~="icon"]').getAttribute('href')).toMatch(
      /^data:image\/svg/,
    );
    const accent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--mp-color-accent'),
    );
    expect(['#0b6b73', '#4fc3c9']).toContain(accent.trim());
    await menu(page, 'Help', /^About/);
    const about = page.getByRole('dialog', { name: 'About Meridian CRM Studio' });
    await expect(about).toContainText('Meridian CRM Studio 0.1.0');
    await expect(about).toContainText('a NetBeans-style framework for Angular');
    await about.getByRole('button', { name: 'OK' }).click();
    await page.getByRole('button', { name: /^Notifications/ }).click();
    await expect(page.getByRole('dialog', { name: 'Notifications' })).toContainText(
      'You are all caught up.',
    );
  });
});
