import { expect, Locator, Page, test } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('tab', { name: 'Welcome' })).toBeVisible();
}

/** Opens the Contribution Inspector (a developer view in the output mode) from the Tools menu. */
async function openInspector(page: Page) {
  await page.getByRole('menubar').getByRole('menuitem', { name: 'Tools' }).click();
  await page
    .getByRole('menu', { name: 'Tools' })
    .getByRole('menuitem', { name: 'Contribution Inspector' })
    .click();
  await expect(page.getByRole('tab', { name: 'Contribution Inspector' })).toBeVisible();
}

const mode = (page: Page, id: string) => page.locator(`[data-mode="${id}"]`);

/** Drags with real pointer moves, the way the CDK expects. */
async function drag(page: Page, source: Locator, to: { x: number; y: number }) {
  const box = await source.boundingBox();
  if (!box) throw new Error('nothing to drag');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2 + 10, { steps: 5 });
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();
}

async function center(locator: Locator, dx = 0.5, dy = 0.5) {
  const box = await locator.boundingBox();
  if (!box) throw new Error('not visible');
  return { x: box.x + box.width * dx, y: box.y + box.height * dy };
}

test.describe('window system', () => {
  test('opens the Welcome document at startup, and views from menus', async ({ page }) => {
    await open(page);
    const documents = mode(page, 'editor');
    await expect(documents.getByRole('tab', { name: 'Welcome' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(documents.getByRole('tabpanel')).toContainText('Welcome to Meridian CRM Studio');

    await openInspector(page);
    await expect(mode(page, 'output').getByRole('tabpanel')).toContainText('Windows/Views');
  });

  test('splits a mode by dragging a tab onto its edge, and moves it back by dropping on a tab strip', async ({
    page,
  }) => {
    await open(page);
    await openInspector(page);
    const editorContent = mode(page, 'editor').getByRole('tabpanel');
    await drag(
      page,
      page.getByRole('tab', { name: 'Contribution Inspector' }),
      await center(editorContent, 0.95, 0.5),
    );

    const split = page.locator('[data-mode^="mode-"]');
    await expect(split.getByRole('tab', { name: 'Contribution Inspector' })).toBeVisible();
    const [editorBox, splitBox] = await Promise.all([
      mode(page, 'editor').boundingBox(),
      split.boundingBox(),
    ]);
    expect(splitBox && editorBox && splitBox.x > editorBox.x).toBe(true);
    await expect(mode(page, 'output')).toHaveCount(0);

    await drag(
      page,
      split.getByRole('tab', { name: 'Contribution Inspector' }),
      await center(mode(page, 'editor').getByRole('tablist'), 0.9, 0.5),
    );
    await expect(mode(page, 'editor').getByRole('tab')).toHaveText([
      /Welcome/,
      /Contribution Inspector/,
    ]);
    await expect(page.locator('[data-mode^="mode-"]')).toHaveCount(0);
  });

  test('resizes with a keyboard-accessible splitter', async ({ page }) => {
    await open(page);
    await openInspector(page);
    // Between the documents (above) and the output (below).
    const splitter = page.getByRole('separator', { name: 'Resize editor' });
    const before = Number(await splitter.getAttribute('aria-valuenow'));
    await splitter.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect
      .poll(async () => Number(await splitter.getAttribute('aria-valuenow')))
      .toBeGreaterThan(before);
  });

  test('maximises with a double-click or Shift+Escape, and restores', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByRole('tab', { name: 'Contribution Inspector' }).dblclick();
    await expect(mode(page, 'editor')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Contribution Inspector' }).dblclick();
    await expect(mode(page, 'editor')).toBeVisible();

    await page.getByRole('tab', { name: 'Welcome' }).click();
    await page.keyboard.press('Shift+Escape');
    await expect(mode(page, 'output')).toHaveCount(0);
    await page.keyboard.press('Shift+Escape');
    await expect(mode(page, 'output')).toBeVisible();
  });

  test('minimises to a side bar, slides in on click or hover and docks back', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await mode(page, 'output').getByRole('button', { name: 'Minimize' }).click();
    await expect(mode(page, 'output')).toHaveCount(0);

    const bar = page.getByRole('toolbar', { name: 'Minimized windows, bottom' });
    await bar.getByRole('button', { name: 'Contribution Inspector' }).click();
    const panel = page.getByRole('complementary', { name: 'Contribution Inspector' });
    await expect(panel).toContainText('Windows/Views');
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();

    // Resting the pointer on the button slides it in; moving away slides it out. (The pointer is
    // still on the button after the click, so it moves away first.)
    await page.mouse.move(400, 200);
    await bar.getByRole('button', { name: 'Contribution Inspector' }).hover();
    await expect(panel).toBeVisible();
    await page.mouse.move(400, 200);
    await expect(panel).toBeHidden();

    await bar.getByRole('button', { name: 'Contribution Inspector' }).click();
    await panel.getByRole('button', { name: 'Dock' }).click();
    await expect(
      mode(page, 'output').getByRole('tab', { name: 'Contribution Inspector' }),
    ).toBeVisible();
    await expect(bar).toBeHidden();
  });

  test('floats a view in a movable in-page window and docks it again', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await page.getByRole('tab', { name: 'Contribution Inspector' }).click({ button: 'right' });
    await page.getByRole('menu').getByRole('menuitem', { name: 'Float' }).click();

    const floating = page.getByRole('dialog', { name: 'Contribution Inspector' });
    await expect(floating).toBeVisible();
    const before = await floating.boundingBox();
    const title = floating.locator('.cdk-drag-handle');
    // Grab the title text (away from the buttons) and move it right and down.
    const name = title.locator('.name');
    const start = await center(name);
    await drag(page, name, { x: start.x + 200, y: start.y + 120 });
    const after = await floating.boundingBox();
    expect((after?.x ?? 0) - (before?.x ?? 0)).toBeGreaterThan(100);

    // With the keyboard: arrow keys move it, Shift and arrow keys resize it.
    const handle = title.getByRole('button', { name: 'Move or Resize' });
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Shift+ArrowDown');
    // The window is drawn again in the next frame, so it is measured until it has arrived.
    await expect
      .poll(async () => {
        const keyed = await floating.boundingBox();
        return [
          Math.round((after?.x ?? 0) - (keyed?.x ?? 0)),
          Math.round((keyed?.width ?? 0) - (after?.width ?? 0)),
          Math.round((keyed?.height ?? 0) - (after?.height ?? 0)),
        ];
      })
      .toEqual([20, 10, 10]);
    await expect(handle).toBeFocused();
    await expect(title.locator('[aria-live]')).toHaveText(/^Size \d+ by \d+$/);

    await title.getByRole('button', { name: 'Dock' }).click();
    await expect(floating).toBeHidden();
    await expect(
      mode(page, 'output').getByRole('tab', { name: 'Contribution Inspector' }),
    ).toBeVisible();
  });

  test('remembers the layout across reloads, and Reset Windows restores the default', async ({
    page,
  }) => {
    await open(page);
    await openInspector(page);
    await drag(
      page,
      page.getByRole('tab', { name: 'Contribution Inspector' }),
      await center(mode(page, 'editor').getByRole('tabpanel'), 0.95, 0.5),
    );
    await expect(
      page.locator('[data-mode^="mode-"]').getByRole('tab', { name: 'Contribution Inspector' }),
    ).toBeVisible();

    // Let the debounced save run, then reload.
    await page.waitForTimeout(600);
    await page.reload();
    await expect(
      page.locator('[data-mode^="mode-"]').getByRole('tab', { name: 'Contribution Inspector' }),
    ).toBeVisible();
    await expect(mode(page, 'editor').getByRole('tab', { name: 'Welcome' })).toBeVisible();

    await page.getByRole('menubar').getByRole('menuitem', { name: 'Window' }).click();
    await page
      .getByRole('menu', { name: 'Window' })
      .getByRole('menuitem', { name: 'Reset Windows' })
      .click();
    await expect(page.getByRole('tab', { name: 'Contribution Inspector' })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Welcome' })).toBeVisible();
  });

  test('cycles the active window with Ctrl+F6 and closes it with Ctrl+Alt+W', async ({ page }) => {
    await open(page);
    await openInspector(page);
    await expect(mode(page, 'output')).toHaveClass(/active/);
    await page.keyboard.press('Control+F6');
    await expect(mode(page, 'output')).not.toHaveClass(/active/);
    await page.keyboard.press('Control+Shift+F6');
    await expect(mode(page, 'output')).toHaveClass(/active/);
    await page.keyboard.press('Control+Alt+W');
    await expect(page.getByRole('tab', { name: 'Contribution Inspector' })).toHaveCount(0);
  });
});
