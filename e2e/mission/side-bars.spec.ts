import { expect, test } from '@playwright/test';

// The side bars need real layout, and this application has several views on both sides.

for (const [side, names] of [
  ['left', ['Fleet', 'Procedures']],
  ['right', ['Properties', 'Telemetry']],
] as const) {
  test(`views minimised to the ${side} are tabs below each other`, async ({ page }) => {
    await page.goto('./');
    const bar = page.getByRole('toolbar', { name: `Minimized windows, ${side}` });
    for (const name of names) {
      const tab = page.getByRole('tab', { name, exact: true });
      await tab.click();
      const mode = page.locator('[data-mode]').filter({ has: tab });
      await mode.getByRole('button', { name: 'Minimize' }).click();
      await expect(bar.getByRole('button', { name, exact: true })).toBeVisible();
    }
    const [first, second] = await Promise.all(
      names.map((name) => bar.getByRole('button', { name, exact: true }).boundingBox()),
    );
    if (!first || !second) throw new Error('A minimised view has no button');
    expect(second.x).toBeCloseTo(first.x, 0);
    expect(second.y).toBeGreaterThanOrEqual(first.y + first.height);
    // As long as its name, and not as the window.
    expect(second.y + second.height - first.y).toBeLessThan(260);

    await bar.getByRole('button', { name: names[1], exact: true }).click();
    await expect(page.getByRole('complementary', { name: names[1] })).toBeVisible();
  });
}
