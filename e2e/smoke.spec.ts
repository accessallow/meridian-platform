import { expect, test } from '@playwright/test';

test('CRM Studio boots into the workbench without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });

  await page.goto('/');

  await expect(page).toHaveTitle('Meridian CRM Studio');
  await expect(page.getByRole('menubar', { name: 'Main menu' })).toBeVisible();
  await expect(page.getByRole('main', { name: 'Workspace' })).toContainText(
    'Welcome to Meridian CRM Studio',
  );
  expect(errors).toEqual([]);
});
