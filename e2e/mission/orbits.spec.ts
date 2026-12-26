import AxeBuilder from '@axe-core/playwright';
import { expect, Page, test } from '@playwright/test';

// The satellite in focus, the mission clock and the globe, in the production build.

const HERON = 'Radar imaging';
const PETREL = 'Ocean altimetry';
const KESTREL = 'Optical imaging';

const row = (page: Page, name: string) => page.getByRole('treeitem', { name, exact: true });
const marker = (page: Page, name: string) =>
  page.locator('mc-ground-track').getByRole('button', { name, exact: true });
const picker = (page: Page, view: string) =>
  page.locator(view).getByRole('combobox', { name: 'Satellite' });
const payloadField = (page: Page) => page.locator('mp-property-sheet').getByLabel('Payload');
const globe = (page: Page) => page.locator('mc-globe-view canvas');

async function start(page: Page): Promise<void> {
  await page.goto('./');
  for (const view of ['Globe', 'Ground Track']) {
    await page.getByRole('tab', { name: view, exact: true }).click();
  }
  await expect(row(page, 'Kestrel 1')).toHaveAttribute('aria-selected', 'true');
}

/** Every view shows `name`, whose payload is `payload`. */
async function expectEverywhere(page: Page, name: string, payload: string): Promise<void> {
  await expect(row(page, name)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('mc-fleet-view [aria-selected="true"]')).toHaveCount(1);
  await expect(marker(page, name)).toHaveAttribute('aria-pressed', 'true');
  for (const view of ['mc-globe-view', 'mc-ground-track']) {
    await expect(picker(page, view).locator('option:checked')).toHaveText(name);
  }
  await expect(payloadField(page)).toHaveValue(payload);
  // Nothing puts the old satellite back a moment later.
  await page.waitForTimeout(300);
  await expect(marker(page, name)).toHaveAttribute('aria-pressed', 'true');
}

test('selecting a satellite in any view selects it in all of them', async ({ page }) => {
  await start(page);
  await marker(page, 'Heron 1').click();
  await expectEverywhere(page, 'Heron 1', HERON);
  await row(page, 'Petrel 1').click();
  await expectEverywhere(page, 'Petrel 1', PETREL);
  await picker(page, 'mc-globe-view').selectOption('Kestrel 2');
  await expectEverywhere(page, 'Kestrel 2', KESTREL);
});

test('a satellite can be picked on the globe itself', async ({ page }) => {
  await start(page);
  await page.keyboard.press('Control+Shift+Space');
  await row(page, 'Heron 1').click();
  await page.getByRole('button', { name: 'Centre on the satellite' }).click();
  // Heron 1 is now in the middle, and Kestrel 1 near enough that the globe does not turn to it.
  await page.waitForTimeout(1000);
  await row(page, 'Kestrel 1').click();
  await expectEverywhere(page, 'Kestrel 1', KESTREL);
  await globe(page).click();
  await expectEverywhere(page, 'Heron 1', HERON);
});

test('the mission clock starts at a fixed time and can pause', async ({ page }) => {
  await start(page);
  const clock = page.locator('mc-clock-widget');
  await expect(clock).toContainText('2027-01-15 06:0');
  await page.keyboard.press('Control+Shift+Space');
  await expect(clock).toContainText(/paused/i);
  const paused = await clock.textContent();
  await page.waitForTimeout(1500);
  expect(await clock.textContent()).toBe(paused);
  await page.keyboard.press('Control+Shift+Space');
  await expect(clock).not.toHaveText(paused ?? '');
});

for (const theme of ['light', 'dark'] as const) {
  test(`the globe, the map and Properties are accessible (axe, ${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await start(page);
    await expect(globe(page)).toBeVisible();
    await expect(payloadField(page)).toHaveValue(KESTREL);
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
    ).toEqual([]);
  });
}
