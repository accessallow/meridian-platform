import { expect, test } from '@playwright/test';

test('CRM Studio boots and shows its name', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');

  await expect(page).toHaveTitle('Meridian CRM Studio');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meridian CRM Studio');
  expect(errors).toEqual([]);
});
