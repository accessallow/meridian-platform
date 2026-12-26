import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// What the operator does, in the production build: plan a pass, edit a procedure, and run the one
// that repairs the fault of the mission.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function start(page: Page, faster = 0): Promise<void> {
  await page.goto('./');
  await expect(page.locator('mc-alarm-badge')).toHaveText('No open alarms');
  for (let i = 0; i < faster; i++) {
    await page.locator('[data-action="mc.simulation.faster"]').first().click();
  }
}

async function openProcedure(page: Page, name: string): Promise<void> {
  await page.getByRole('tab', { name: 'Procedures', exact: true }).click();
  await page.getByRole('treeitem', { name }).dblclick();
  await expect(page.getByRole('heading', { name: name.replace('.procedure', '') })).toBeVisible();
}

const tab = (page: Page, name: string) => page.getByRole('tab', { name, exact: true });
const violations = async (page: Page) =>
  (await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );

test('a pass is planned with the wizard, and shows on the timeline', async ({ page }) => {
  await start(page);
  await tab(page, 'Passes').click();
  const next = page.getByRole('button', { name: /^K1, Kestrel 1 over Sierra Alta, 06:28/ });
  await expect(next).toHaveAccessibleName(/Free$/);
  await page.locator('[data-action="mc.pass.planForSatellite"]').first().click();
  const wizard = page.getByRole('dialog');
  await wizard.getByLabel('Ground station:').selectOption({ label: 'Sierra Alta' });
  await wizard.getByRole('button', { name: 'Next' }).click();
  const pass = wizard.getByRole('radio', { name: /01-15 06:28 · Sierra Alta/ });
  const color = () => pass.evaluate((e) => getComputedStyle(e).backgroundColor);
  // While none of a group is chosen, none of them may look chosen.
  const unchosen = await color();
  await pass.check();
  expect(await color()).not.toBe(unchosen);
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('radio', { name: /Commanding/ }).check();
  await wizard.getByRole('button', { name: 'Finish' }).click();
  await expect(next).toHaveAccessibleName(/Commanding$/);
});

test('a procedure edited in the application repairs the satellite', async ({ page }) => {
  test.setTimeout(240_000);
  await start(page);
  await openProcedure(page, 'Battery recovery.procedure');
  // The operator changes a step and saves.
  const steps = page.getByRole('list', { name: 'Steps' });
  await steps.getByLabel('Step 1, details').fill('Heater stuck since 06:01');
  await steps.getByLabel('Step 1, details').press('Tab');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('tab', { name: /^Battery recovery/ })).not.toHaveAccessibleName(
    /modified/,
  );
  // Let the debounced save of the layout run, then reload.
  await page.waitForTimeout(600);
  await page.reload();
  await expect(steps.getByLabel('Step 1, details')).toHaveValue('Heater stuck since 06:01');

  const faster = page.locator('[data-action="mc.simulation.faster"]').first();
  await faster.click();
  await faster.click();
  await expect(page.locator('mc-alarm-badge')).toContainText('1 alarm', { timeout: 60_000 });
  await steps.getByLabel('Step 1, what to do').focus();
  await page.keyboard.press('Control+Alt+r');
  // The run comes to the front as a diagram of the satellite.
  const flow = page.locator('mc-flow-element');
  await expect(flow.locator('[aria-current="step"]')).toContainText('Contact with a ground');
  const decision = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(decision).toContainText('Go for a reset', { timeout: 30_000 });
  await decision.getByRole('button', { name: 'Go', exact: true }).click();
  await expect(flow.locator('.traffic.command')).toBeAttached();
  await expect(flow.locator('[data-part="heater"]')).toContainText('Off');
  await expect(page.locator('[data-point="thermal.heater"]')).toContainText('Off');
  // The diagram shows each step for a moment, so it is some seconds behind the run.
  await expect(flow.getByText('Telemetry from Battery: Battery charge')).toBeVisible({
    timeout: 20_000,
  });
  await expect(flow.getByText('Finished on Kestrel 1')).toBeVisible({ timeout: 90_000 });
  await page.getByRole('tab', { name: 'Steps', exact: true }).click();
  await expect(page.getByText('Last run, on Kestrel 1: finished.')).toBeVisible();
  // The alarms are over. They stay until the operator has acknowledged them.
  await page.getByRole('menuitem', { name: 'Mission' }).click();
  await page.getByRole('menuitem', { name: 'Acknowledge All Alarms' }).click();
  await expect(page.locator('mc-alarm-badge')).toHaveText('No open alarms', { timeout: 60_000 });
});

for (const theme of ['light', 'dark'] as const) {
  test(`passes and procedures are accessible (axe, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await start(page);
    await tab(page, 'Passes').click();
    await page.getByRole('button', { name: /^K1, Kestrel 1 over Sierra Alta, 06:28/ }).click();
    await openProcedure(page, 'Battery recovery.procedure');
    expect(await violations(page)).toEqual([]);
    await tab(page, 'Flow').click();
    await expect(page.locator('mc-plant-mimic svg')).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Show passes as a table' }).click();
    await page.getByRole('tab', { name: 'Source' }).click();
    await expect(page.getByRole('treegrid', { name: 'Passes' })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}
