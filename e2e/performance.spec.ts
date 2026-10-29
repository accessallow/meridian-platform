import { expect, Page, test } from '@playwright/test';

/** Records the text of every JavaScript file the page loads, by URL. */
function recordScripts(page: Page): Map<string, string> {
  const scripts = new Map<string, string>();
  page.on('response', (response) => {
    const url = response.url();
    if (!/\.m?js(\?|$)/.test(url) || response.status() !== 200) return;
    void response
      .text()
      .then((text) => scripts.set(url, text))
      .catch(() => undefined);
  });
  return scripts;
}

const loaded = (scripts: Map<string, string>, marker: string) =>
  [...scripts.values()].some((text) => text.includes(marker));

test.describe('performance', () => {
  test('starts with every CRM module in under 2 seconds', async ({ page }) => {
    const started: string[] = [];
    page.on('console', (m) => {
      if (m.text().startsWith('[meridian.platform] Started')) started.push(m.text());
    });
    await page.goto('/');
    await expect(page.getByRole('tab', { name: 'Customers', exact: true })).toBeVisible();
    const ready = await page.evaluate(
      () => performance.getEntriesByName('meridian:ready')[0]?.startTime ?? Infinity,
    );
    // Navigation to a usable workbench, including loading the code.
    expect(ready).toBeLessThan(2000);
    // Module resolution and activation alone.
    const [, count, ms] = /Started (\d+) module\(s\) in (\d+) ms/.exec(started[0] ?? '') ?? [];
    expect(Number(count)).toBeGreaterThanOrEqual(20);
    expect(Number(ms)).toBeLessThan(2000);
  });

  test('loads the code of views, dialogs and editors only when they are used', async ({ page }) => {
    const scripts = recordScripts(page);
    await page.goto('/');
    await expect(page.getByRole('tab', { name: 'Customers', exact: true })).toBeVisible();
    await page.waitForLoadState('networkidle');
    for (const lazy of [
      'mp-options-dialog',
      'mp-plugin-manager',
      'mp-wizard-frame',
      'mp-output-view',
      'mp-multiview-editor',
      'crm-customer-form',
      'crm-sales-dashboard',
    ]) {
      expect(loaded(scripts, lazy), `${lazy} was loaded at startup`).toBe(false);
    }
    expect(loaded(scripts, 'crm-customers-explorer')).toBe(true);

    await page.keyboard.press('Control+Alt+S');
    await expect(page.getByRole('dialog', { name: 'Options' })).toBeVisible();
    await page.waitForLoadState('networkidle');
    expect(loaded(scripts, 'mp-options-dialog')).toBe(true);
    expect(loaded(scripts, 'mp-plugin-manager')).toBe(false);
  });

  // Virtual scrolling of 10,000 nodes is covered by e2e/explorer.spec.ts
  // ("loads children asynchronously and virtualises 10,000 rows").
});
