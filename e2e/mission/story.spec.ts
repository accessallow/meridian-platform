import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// The three-minute story of the plan (§3), in the production build, from the first visit to the
// repaired satellite: only what the Guide says to press.

const guide = (page: Page) => page.locator('mc-guide-view');
const step = (page: Page) => guide(page).locator('[aria-current="step"]');
const press = (page: Page, name: string) => guide(page).getByRole('button', { name }).click();
const front = (page: Page, name: string) =>
  expect(page.getByRole('tab', { name, exact: true })).toHaveAttribute('aria-selected', 'true');

async function violations(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  return result.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
}

test('the Guide leads from a quiet shift to a repaired satellite', async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto('./');
  await front(page, 'Globe');
  await press(page, 'Start the Story');
  await expect(step(page)).toContainText('A quiet shift');
  await expect(page.locator('mc-clock-widget')).toContainText('×60');

  await expect(step(page)).toContainText('Something is wrong', { timeout: 90_000 });
  await expect(page.locator('mc-clock-widget')).not.toContainText('×');
  await press(page, 'Show the Alarm');
  await expect(step(page)).toContainText('Find out why');
  await front(page, 'Alarms');
  await expect(page.locator('mc-values-view caption')).toContainText('Kestrel 1');

  await press(page, 'Show the Charts');
  await front(page, 'Charts');
  await press(page, 'Open the Procedure');
  await expect(step(page)).toContainText('Repair it');
  await expect(page.getByRole('heading', { name: 'Battery recovery' })).toBeVisible();

  await press(page, 'Run It');
  const decision = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await decision.getByRole('button', { name: 'Go', exact: true }).click({ timeout: 90_000 });
  await expect(step(page)).toContainText('Back to normal', { timeout: 30_000 });
  await press(page, 'Acknowledge the Alarms');
  await expect(step(page)).toContainText('Something new');
  await expect(page.locator('mc-alarm-badge')).toHaveText('No open alarms');

  // The last step installs a plugin into the running console.
  await press(page, 'Open the Plugin Manager');
  await page
    .locator('mp-plugin-manager')
    .getByRole('row', { name: /Debris Watch/ })
    .getByRole('button', { name: 'Install' })
    .click();
  const wizard = page.getByRole('dialog', { name: 'Install Debris Watch' });
  await wizard.getByRole('button', { name: 'Next' }).click();
  await wizard.getByRole('checkbox', { name: /I accept/ }).check();
  await wizard.getByRole('button', { name: 'Finish' }).click();
  await expect(guide(page)).toContainText('Well done');
  await press(page, 'Close Approaches');
  await expect(page.locator('mc-approaches-view')).toContainText('Heron 1 · Fragment');

  // Another layout for another kind of work: the map gets the large place.
  await press(page, 'Planning Layout');
  await front(page, 'Ground Track');
  await front(page, 'Passes');
  await expect(guide(page)).toContainText('Well done');
  await press(page, 'Overview Layout');
  await front(page, 'Plugins');
});

test('Quick Search goes to satellites, stations, telemetry and procedures', async ({ page }) => {
  await page.goto('./');
  await expect(guide(page)).toBeVisible();
  const search = async (query: string, name: RegExp) => {
    await page.keyboard.press('Control+i');
    await page.keyboard.type(query);
    // Not the options of a select, which have no role of their own to find.
    await page.locator('[role="option"]').filter({ hasText: name }).first().click();
  };
  await search('petrel', /Petrel 1/);
  await expect(page.locator('mc-values-view caption')).toContainText('Petrel 1');
  await search('bus volt', /Bus voltage/);
  await front(page, 'Petrel 1 · Bus voltage');
  await search('tasman', /Tasman Reach/);
  await expect(page.locator('mc-pass-timeline [aria-pressed="true"]')).toHaveAccessibleName(
    /over Tasman Reach/,
  );
  await search('save pow', /Save power/);
  await expect(page.getByRole('heading', { name: 'Save power' })).toBeVisible();
});

test('changed limits raise an alarm, and survive a reload', async ({ page }) => {
  await page.goto('./');
  await expect(page.locator('mc-alarm-badge')).toHaveText('No open alarms');
  await page.keyboard.press('Control+Alt+s');
  const options = page.getByRole('dialog', { name: 'Options' });
  await options.getByRole('tab', { name: 'Limits' }).click();
  await options.getByLabel('Wheel speed, Warning above').fill('100');
  await options.getByLabel('Wheel speed, Alarm above').fill('200');
  await options.getByRole('button', { name: 'OK' }).click();
  await expect(page.locator('mc-alarm-badge')).toContainText('alarm', { timeout: 30_000 });
  await page.reload();
  await expect(page.locator('mc-alarm-badge')).toContainText('alarm', { timeout: 30_000 });
});

for (const theme of ['light', 'dark'] as const) {
  test(`the Guide, the options and the layouts are accessible (axe, ${theme})`, async ({
    page,
  }) => {
    test.slow();
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('./');
    await expect(guide(page)).toBeVisible();
    await press(page, 'Start the Story');
    await expect(step(page)).toBeVisible();
    expect(await violations(page)).toEqual([]);
    await page.keyboard.press('Control+Alt+s');
    const options = page.getByRole('dialog', { name: 'Options' });
    for (const panel of ['Units and Time', 'Limits']) {
      await options.getByRole('tab', { name: panel }).click();
      await expect(options.getByRole('tabpanel')).toContainText(/Temperature|temperature/);
      expect(await violations(page)).toEqual([]);
    }
  });
}

test('a small screen says what the console is made for, and lets the visitor go on', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('./');
  await expect(page.getByText('It is made for a desktop screen')).toBeVisible();
  await expect(page.getByRole('img')).toBeVisible();
  await expect(page.getByRole('menubar')).toBeHidden();
  expect(await violations(page)).toEqual([]);
  await page.getByRole('link', { name: 'Continue anyway' }).click();
  await expect(page.getByRole('menubar', { name: 'Main menu' })).toBeVisible();
});
