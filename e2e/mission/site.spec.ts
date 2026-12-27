import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The public website: one page without scripts, and the running console beside it.

test('leads to the console and to the books, and asks no other host for anything', async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL ?? '').origin;
  const others: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== origin) others.push(request.url());
  });
  await page.goto('../');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  for (const picture of await page.locator('img').all()) {
    await picture.scrollIntoViewIfNeeded();
    await expect(picture).toHaveJSProperty('complete', true);
    expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  }
  expect(others).toEqual([]);

  const links = await page
    .locator('a[href]')
    .evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  const own = [...new Set(links.filter((href) => href.startsWith(origin)))];
  expect(own.length).toBeGreaterThan(4);
  const files = ['media/story.webm', 'site.css'].map((path) => new URL(path, page.url()).href);
  for (const url of [...own, ...files]) {
    expect((await page.request.get(url)).status(), url).toBe(200);
  }

  await page.getByRole('link', { name: 'Open Mission Control' }).click();
  await expect(page.getByRole('button', { name: 'Start the Story' })).toBeVisible();
});

for (const theme of ['light', 'dark'] as const) {
  test(`the website is accessible (axe, ${theme}) and fits a phone`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto('../');
    for (const width of [1280, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect(
        violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
      ).toEqual([]);
      const wider = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
      expect(await wider(), `at ${String(width)} pixels`).toBeLessThanOrEqual(0);
      // The page takes the font of the system, and some are much wider than others.
      const font = await page.addStyleTag({
        content: 'body { font-family: monospace !important }',
      });
      expect(await wider(), `at ${String(width)} pixels, wide font`).toBeLessThanOrEqual(0);
      await font.evaluate((style) => {
        (style as HTMLStyleElement).remove();
      });
    }
  });
}
