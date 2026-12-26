import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// The fault of the mission, in the production build: Kestrel 1's heater stays on, its battery
// runs down in eclipse, and the alarm comes at the same mission time in every run.

/** Mission time at which the battery first is below its warning limit, then its alarm limit. */
const RAISED = '06:19:16';
const WORSE = '06:24:04';

test.slow();

const badge = (page: Page) => page.locator('mc-alarm-badge');

async function runAt(page: Page, rate: 10 | 60): Promise<void> {
  await page.goto('./');
  await expect(badge(page)).toHaveText('No open alarms');
  const faster = page.locator('[data-action="mc.simulation.faster"]').first();
  await faster.click();
  if (rate === 60) await faster.click();
  await expect(page.locator('mc-clock-widget')).toContainText(`×${String(rate)}`);
}

test('the fault raises the same alarm at the same mission time', async ({ page }) => {
  await runAt(page, 60);
  await expect(page.locator('[data-point="power.charge"]')).toHaveClass('warning', {
    timeout: 40_000,
  });
  const balloon = page.getByRole('alert').or(page.getByRole('status'));
  await expect(balloon.filter({ hasText: 'Battery charge alarm' })).toContainText(WORSE, {
    timeout: 20_000,
  });
  await page.keyboard.press('Control+Shift+Space');

  await expect(badge(page)).toHaveText('1 alarm, 1 warning');
  await badge(page).getByRole('button').click();
  const alarms = page.getByRole('treegrid', { name: 'Alarms' });
  const battery = alarms.getByRole('row', { name: /Battery charge/ });
  await expect(battery).toContainText('Active, new');
  await expect(battery).toContainText(RAISED);

  // Look at something else first: the alarm brings every view back to its satellite.
  await page.getByRole('treeitem', { name: 'Petrel 1', exact: true }).click();
  await expect(page.locator('mc-values-view caption')).toContainText('Petrel 1');
  await battery.click();
  await expect(page.locator('mc-values-view caption')).toContainText('Kestrel 1');
  await page.keyboard.press('Control+Shift+K');
  await expect(battery).toContainText('Active, acknowledged');
});

for (const theme of ['light', 'dark'] as const) {
  test(`alarms and charts are accessible (axe, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await runAt(page, 60);
    await expect(badge(page)).toContainText('1 alarm', { timeout: 40_000 });
    await page.keyboard.press('Control+Shift+Space');
    for (const view of ['Charts', 'Alarms']) {
      await page.getByRole('tab', { name: view, exact: true }).click();
      await expect(page.getByRole('tabpanel', { name: view })).toContainText('Battery charge');
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
    }
  });
}
