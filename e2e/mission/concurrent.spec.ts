import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// Several satellites, each with a procedure of its own, in the production build.

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const TASKS = [
  ['Image downlink', 'Heron 1'],
  ['Safe mode recovery', 'Kestrel 3'],
  ['Eclipse preparation', 'Petrel 1'],
  ['Wheel desaturation', 'Kestrel 2'],
  ['Debris avoidance', 'Heron 2'],
] as const;

/** Starts the exercise for a procedure and then the procedure, whatever else is running. */
async function begin(page: Page, procedure: string, satellite: string): Promise<void> {
  await page.getByRole('menuitem', { name: 'Mission' }).click();
  await page.getByRole('menuitem', { name: 'Exercises' }).click();
  await page.getByRole('menuitem', { name: new RegExp(`: ${procedure}$`) }).click();
  const screen = page.locator('mc-screen-element').filter({ visible: true });
  await expect(screen.getByRole('heading', { name: procedure })).toBeVisible();
  await expect(screen.locator('.exercise')).toContainText('Started.');
  await screen.getByRole('button', { name: 'Run', exact: true }).click();
  await expect(screen.getByRole('status')).toHaveText(`${satellite}: Running`);
}

test('five procedures run at the same time, each on its satellite', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('./');
  for (const [procedure, satellite] of TASKS) await begin(page, procedure, satellite);

  await page.getByRole('tab', { name: 'Running Procedures' }).click();
  const runs = page.locator('mc-runs-view');
  await expect(runs.getByRole('listitem')).toHaveCount(5);
  await expect(runs.getByRole('status')).toContainText('5 running');
  // A question waits in its row, and does not keep the operator from the others.
  const go = runs.getByRole('button', { name: 'Go, Kestrel 2', exact: true });
  await expect(go).toBeVisible({ timeout: 30_000 });
  /*SHOT*/
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .include('mc-runs-view')
      .withTags(WCAG)
      .analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(', ')}`)).toEqual([]);
  }

  await go.click();
  await expect(go).toBeHidden();

  // One is held and one is aborted. The others go on.
  await runs.getByRole('button', { name: 'Hold, Heron 1' }).click();
  await runs.getByRole('button', { name: 'Abort, Petrel 1' }).click();
  await expect(runs.getByRole('status')).toContainText('4 running, 1 on hold');
  await expect(runs.getByRole('listitem').last()).toContainText('Petrel 1');

  // Show brings the screen of a run to the front, with its satellite in every view.
  await runs.getByRole('button', { name: 'Show, Kestrel 2' }).click();
  const screen = page.locator('mc-screen-element').filter({ visible: true });
  await expect(screen.getByRole('status')).toHaveText('Kestrel 2: Running');
  await expect(page.locator('mc-values-view')).toContainText('Kestrel 2');
});
