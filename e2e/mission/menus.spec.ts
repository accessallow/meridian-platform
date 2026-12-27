import { expect, Page, test } from '@playwright/test';

// The mouse in the menus of the production build: only a real layout can show this.

/** Opens Mission › Exercises by hovering, and returns the item and its submenu. */
async function openExercises(page: Page) {
  await page.goto('./');
  await page.getByRole('menuitem', { name: 'Mission' }).click();
  const item = page.getByRole('menuitem', { name: 'Exercises' });
  await item.hover();
  const submenu = page.getByRole('menu', { name: 'Exercises' });
  await expect(submenu).toBeVisible();
  const from = await item.boundingBox();
  const to = await submenu.boundingBox();
  if (!from || !to) throw new Error('The menus have no layout.');
  return { submenu, from, to };
}

for (const [pace, pause] of [
  ['quick', 5],
  ['slow', 40],
] as const) {
  test(`a ${pace} diagonal move reaches a submenu across other items`, async ({ page }) => {
    const { submenu, from, to } = await openExercises(page);
    const start = { x: from.x + from.width * 0.4, y: from.y + from.height / 2 };
    const last = submenu.getByRole('menuitem').last();
    const end = { x: to.x + 40, y: to.y + to.height - 14 };
    await page.mouse.move(start.x, start.y);
    // The way must cross at least one other item, or the test shows nothing.
    const edge = start.y + ((end.y - start.y) * (to.x - start.x)) / (end.x - start.x);
    expect(edge).toBeGreaterThan(from.y + from.height + 4);
    const steps = 25;
    for (let i = 1; i <= steps; i++) {
      const part = i / steps;
      await page.mouse.move(start.x + (end.x - start.x) * part, start.y + (end.y - start.y) * part);
      await page.waitForTimeout(pause);
    }
    await page.waitForTimeout(400);
    await expect(submenu).toBeVisible();
    expect(await last.evaluate((item) => item.matches(':hover'))).toBe(true);
  });
}

test('a submenu closes when the pointer rests on another item', async ({ page }) => {
  const { submenu, from } = await openExercises(page);
  await page.mouse.move(from.x + 60, from.y + from.height / 2);
  await page.mouse.move(from.x + 60, from.y + from.height * 1.5, { steps: 6 });
  await expect(submenu).toBeHidden();
});
