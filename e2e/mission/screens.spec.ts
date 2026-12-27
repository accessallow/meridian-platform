import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// The operating screens in the production build: an exercise brings a situation about, and the
// procedure for it runs on its screen.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function menu(page: Page, ...path: (string | RegExp)[]): Promise<void> {
  await page.getByRole('menuitem', { name: 'Mission' }).click();
  for (const name of path) await page.getByRole('menuitem', { name }).click();
}

/** Starts an exercise from the menu, and waits for the screen it opens. */
async function exercise(page: Page, procedure: string, panel: string) {
  await menu(page, 'Exercises', new RegExp(`: ${procedure}$`));
  const screen = page.locator('mc-screen-element').filter({ visible: true });
  await expect(screen.getByRole('heading', { name: procedure })).toBeVisible();
  await expect(screen.getByRole('region', { name: panel, exact: true })).toBeVisible();
  await expect(screen.locator('.exercise')).toContainText('Started.');
  return screen;
}

test('an exercise is worked through on its operating screen', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  const screen = await exercise(page, 'Wheel desaturation', 'Reaction wheels');
  await screen.getByRole('button', { name: 'Whole window' }).click();
  await expect(page.getByRole('tab', { name: 'Fleet', exact: true })).toBeHidden();
  const faster = page.locator('[data-action="mc.simulation.faster"]').first();
  await faster.click();
  await faster.click();
  await screen.getByRole('button', { name: 'Run', exact: true }).click();
  const decision = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await decision.getByRole('button', { name: 'Go', exact: true }).click({ timeout: 30_000 });
  await expect(screen.locator('[aria-current="step"]')).toContainText('Fastest wheel');

  // A button must stay readable under the pointer.
  await screen.getByRole('button', { name: 'Abort' }).hover();
  const buttons = new AxeBuilder({ page }).include('mc-screen-element .buttons');
  expect((await buttons.withRules(['color-contrast']).analyze()).violations).toEqual([]);

  // On hold the running step still ends, and the next one waits.
  await screen.getByRole('button', { name: 'Hold' }).click();
  await expect(screen.getByRole('status')).toHaveText('Kestrel 2: On hold');
  await expect(screen.locator('[aria-current="step"]')).toContainText('On hold', {
    timeout: 30_000,
  });
  await screen.getByRole('button', { name: 'Go on' }).click();
  await expect(screen.getByRole('status')).toHaveText('Kestrel 2: Finished', { timeout: 60_000 });
  await expect(screen.getByRole('region', { name: 'Command log' })).toContainText('payload.on');
});

const SCREENS = [
  ['Image downlink', 'Link budget'],
  ['Safe mode recovery', 'Why it protected itself'],
  ['Eclipse preparation', 'Solar array'],
  ['Wheel desaturation', 'Magnetic coils'],
  ['Debris avoidance', 'Choose a burn'],
] as const;

for (const theme of ['light', 'dark'] as const) {
  test(`the operating screens are accessible (axe, ${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('./');
    for (const [procedure, panel] of SCREENS) {
      await exercise(page, procedure, panel);
      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      expect(
        violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
        procedure,
      ).toEqual([]);
    }
  });
}
