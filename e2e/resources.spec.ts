import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome', exact: true })).toBeVisible();
}

async function menu(page: Page, top: string, item: RegExp) {
  await page.getByRole('menubar').getByRole('menuitem', { name: top }).click();
  await page.getByRole('menu', { name: top }).getByRole('menuitem', { name: item }).click();
}

const files = (page: Page) => page.getByRole('tree', { name: 'Files' });
const file = (page: Page, name: string) => files(page).getByRole('treeitem', { name, exact: true });

async function openFiles(page: Page) {
  await open(page);
  await menu(page, 'Window', /^Files/);
  await file(page, 'Files').click();
  await page.keyboard.press('ArrowRight');
  await expect(file(page, 'Welcome.md')).toBeVisible();
}

test.describe('resources', () => {
  test('edits a file with undo, saves it with Ctrl+S, and keeps it across reloads', async ({
    page,
  }) => {
    await openFiles(page);
    await file(page, 'Welcome.md').dblclick();
    const tab = page.getByRole('tab', { name: /^Welcome\.md/ });
    await expect(tab).toBeVisible();
    const source = page.getByRole('textbox', { name: 'Source of Welcome.md' });
    await expect(source).toHaveValue(/Open files from the Files window/);
    await expect(page.getByRole('tab', { name: 'Source' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await source.fill('# Changed\n');
    await expect(tab).toHaveAccessibleName(/modified/);
    await menu(page, 'Edit', /^Undo/);
    await expect(source).toHaveValue(/Open files from the Files window/);
    await menu(page, 'Edit', /^Redo/);
    await expect(source).toHaveValue('# Changed\n');

    await source.focus();
    await page.keyboard.press('Control+S');
    await expect(tab).not.toHaveAccessibleName(/modified/);

    await page.reload();
    const restored = page.getByRole('textbox', { name: 'Source of Welcome.md' });
    await expect(restored).toHaveValue('# Changed\n');
  });

  test('Tab indents in the source, Ctrl+Z undoes it, and Escape then Tab leaves', async ({
    page,
  }) => {
    await openFiles(page);
    await file(page, 'Welcome.md').dblclick();
    const source = page.getByRole('textbox', { name: 'Source of Welcome.md' });
    await expect(source).toHaveAccessibleDescription(/Press Escape, then Tab/);
    await source.fill('a\nb');
    await source.focus();
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('Tab');
    await expect(source).toHaveValue('\ta\nb');
    await expect(source).toBeFocused();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Tab');
    await expect(source).toHaveValue('\t\ta\n\tb');
    await page.keyboard.press('Shift+Tab');
    await expect(source).toHaveValue('\ta\nb');
    // The field's own undo history still works.
    await page.keyboard.press('Control+Z');
    await expect(source).toHaveValue('\t\ta\n\tb');

    await page.keyboard.press('Escape');
    await page.keyboard.press('Tab');
    await expect(source).not.toBeFocused();
  });

  test('a background editor keeps its file after a rename and a reload', async ({ page }) => {
    await openFiles(page);
    await file(page, 'Welcome.md').dblclick();
    await file(page, 'Welcome.md').click();
    await page.keyboard.press('F2');
    const field = files(page).getByRole('textbox');
    await field.fill('Readme.md');
    await field.press('Enter');
    await file(page, 'notes').click();
    await page.keyboard.press('ArrowRight');
    await file(page, 'todo.txt').dblclick();
    await expect(page.getByRole('tab', { name: /^todo\.txt/ })).toBeVisible();

    // Let the debounced save run, then reload.
    await page.waitForTimeout(600);
    await page.reload();
    // The Readme tab has not been shown since the reload, and still shows its file's name.
    const readme = page.getByRole('tab', { name: /^Readme\.md/ });
    await expect(readme).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Document' })).toHaveCount(0);
    await file(page, 'Readme.md').dblclick();
    await expect(readme).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: /^Readme\.md/ })).toHaveCount(1);
    await expect(page.getByRole('textbox', { name: 'Source of Readme.md' })).toHaveValue(
      /Open files from the Files window/,
    );
  });

  test('asks to save when a modified editor closes', async ({ page }) => {
    await openFiles(page);
    await file(page, 'notes').click();
    await page.keyboard.press('ArrowRight');
    await file(page, 'todo.txt').dblclick();
    const source = page.getByRole('textbox', { name: 'Source of todo.txt' });
    await source.fill('Nothing to do\n');
    await page.keyboard.press('Control+Alt+W');
    const prompt = page.getByRole('alertdialog', { name: 'Save Changes' });
    await expect(prompt).toContainText('Save the changes to "todo.txt"?');
    await prompt.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('tab', { name: /^todo\.txt/ })).toBeVisible();

    await source.focus();
    await page.keyboard.press('Control+Alt+W');
    await prompt.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('tab', { name: /^todo\.txt/ })).toBeHidden();
    await file(page, 'todo.txt').dblclick();
    await expect(page.getByRole('textbox', { name: 'Source of todo.txt' })).toHaveValue(
      /Call Acme/,
    );
  });

  test('creates a JSON file from New… and formats it', async ({ page }) => {
    await openFiles(page);
    await page.keyboard.press('Control+Alt+N');
    const wizard = page.getByRole('dialog', { name: 'New' });
    await wizard.getByRole('option', { name: 'Other' }).click();
    await wizard.getByRole('option', { name: 'JSON File' }).click();
    await wizard.getByRole('button', { name: 'Next' }).click();
    await wizard.getByLabel('File name:').fill('customers');
    await wizard.getByLabel('Folder:').selectOption('/samples');
    await expect(wizard.locator('output')).toHaveText('/samples/customers.json');
    await wizard.getByRole('button', { name: 'Finish' }).click();

    const source = page.getByRole('textbox', { name: 'Source of customers.json' });
    await expect(source).toHaveValue('{\n}\n');
    await source.fill('{"a":[1,2]}');
    await page.getByRole('button', { name: 'Format JSON' }).click();
    await expect(source).toHaveValue('{\n  "a": [\n    1,\n    2\n  ]\n}\n');
    await page.getByRole('menubar').getByRole('menuitem', { name: 'File' }).click();
    await page
      .getByRole('menu', { name: 'File' })
      .getByRole('menuitem', { name: /Save All/ })
      .click();
    await expect(page.getByRole('tab', { name: /^customers\.json/ })).not.toHaveAccessibleName(
      /modified/,
    );
    await file(page, 'samples').click();
    await page.keyboard.press('ArrowRight');
    await expect(file(page, 'customers.json')).toBeVisible();
  });

  test('renames a file in place and its editor follows', async ({ page }) => {
    await openFiles(page);
    await file(page, 'Welcome.md').dblclick();
    await expect(page.getByRole('tab', { name: /^Welcome\.md/ })).toBeVisible();
    await file(page, 'Welcome.md').click();
    await page.keyboard.press('F2');
    const field = files(page).getByRole('textbox');
    await field.fill('Readme.md');
    await field.press('Enter');
    await expect(file(page, 'Readme.md')).toBeVisible();
    await expect(page.getByRole('tab', { name: /^Readme\.md/ })).toBeVisible();
  });
});
