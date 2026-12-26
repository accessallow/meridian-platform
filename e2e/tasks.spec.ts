import { expect, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome' })).toBeVisible();
}

/** Runs Tools › Samples › `name`. */
async function sample(page: Page, name: RegExp) {
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Tools' }).click();
  await page
    .getByRole('menu', { name: 'Tools' })
    .getByRole('menuitem', { name: 'Samples' })
    .click();
  await page.getByRole('menu', { name: 'Samples' }).getByRole('menuitem', { name }).click();
}

const bell = (page: Page) => page.getByRole('button', { name: /^Notifications/ });

test.describe('progress, output and notifications', () => {
  test('runs a task with progress, coloured output, find and a notification', async ({ page }) => {
    await open(page);
    await sample(page, /Run Sample Task/);
    const summary = page.locator('mp-progress-indicator').getByRole('button', {
      name: /^Sample task/,
    });
    await expect(summary).toBeVisible();
    const log = page.getByRole('log', { name: 'Sample Task' });
    await expect(log).toContainText('Step 1 ok');
    await expect(page.getByRole('tab', { name: 'Output' })).toBeVisible();

    const balloon = page.getByRole('status').filter({ hasText: 'Sample task finished' });
    await expect(balloon).toBeVisible({ timeout: 15_000 });
    await expect(summary).toBeHidden();
    await expect(log).toContainText('Step 13: unlucky, but carrying on');
    await expect(log.locator('.err.c3')).toContainText('Step 13');
    await expect(log.locator('.c2').first()).toHaveText('ok');

    await log.focus();
    await page.keyboard.press('Control+F');
    const find = page.getByRole('searchbox', { name: 'Find in output' });
    await expect(find).toBeFocused();
    await find.fill('step 1');
    await expect(page.locator('mp-output-view .count')).toHaveText('1 of 11');
    await find.press('Enter');
    await expect(page.locator('mp-output-view .count')).toHaveText('2 of 11');
    await find.press('Escape');
    await expect(find).toBeHidden();
    await expect(log).toBeFocused();

    // Only the lines in view are rendered, and the link is on the last one.
    await page.keyboard.press('End');
    await log.getByRole('button', { name: 'Show the Sample Explorer' }).click();
    await expect(page.getByRole('tree', { name: 'Sample data' })).toBeVisible();

    await expect(bell(page)).toHaveAccessibleName('Notifications (1 unread)');
    await bell(page).click();
    const centre = page.getByRole('dialog', { name: 'Notifications' });
    await expect(centre).toContainText('Sample task finished');
    await expect(bell(page)).toHaveAccessibleName('Notifications');
    await page.keyboard.press('Escape');
    await expect(centre).toBeHidden();
    await expect(bell(page)).toBeFocused();
  });

  test('cancels a running task from the task list', async ({ page }) => {
    await open(page);
    await sample(page, /Run Sample Task/);
    const summary = page.locator('mp-progress-indicator').getByRole('button', {
      name: /^Sample task/,
    });
    await summary.click();
    const tasks = page.getByRole('dialog', { name: 'Running tasks' });
    await expect(tasks.getByRole('progressbar', { name: 'Sample task' })).toBeVisible();
    await tasks.getByRole('button', { name: 'Cancel Sample task' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Sample task cancelled' }),
    ).toBeVisible();
    await expect(summary).toBeHidden();
    await expect(page.getByRole('log', { name: 'Sample Task' })).toContainText('Cancelled.');
  });

  test('counts primes in a Web Worker', async ({ page }) => {
    await open(page);
    await sample(page, /Count Primes in a Worker/);
    await expect(page.getByRole('status').filter({ hasText: 'Primes counted' })).toContainText(
      'There are 348,513 primes below 5,000,000.',
      { timeout: 15_000 },
    );
  });

  test('reports an uncaught error as an "Unexpected exception" notification', async ({ page }) => {
    await open(page);
    await sample(page, /Throw an Error/);
    const alert = page.getByRole('alert').filter({ hasText: 'Unexpected exception' });
    await expect(alert).toContainText('This is a sample error, thrown on purpose.');
    await alert.getByRole('button', { name: 'Dismiss' }).click();
    await expect(alert).toBeHidden();
    await bell(page).click();
    const centre = page.getByRole('dialog', { name: 'Notifications' });
    await centre.getByText('Details').click();
    await expect(centre.locator('pre')).toContainText('Error: This is a sample error');
  });
});
