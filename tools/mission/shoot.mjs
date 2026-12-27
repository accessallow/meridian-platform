/* global document, addEventListener -- the overlay runs in the page */
// Records the pictures and the video of the website (docs/mission-control/01-showcase.md):
//   node tools/mission/shoot.mjs [--base http://localhost:4331/demo/] [--stills] [--screen] [--video]
// It plays the story in a running production build (`npm run site:mission`) and writes site/media/.
// The mission starts at a fixed time, so the same code gives the same pictures. All are of the light theme.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

/** @typedef {import('@playwright/test').Page} Page */

const args = process.argv.slice(2);
const base = args.includes('--base')
  ? (args[args.indexOf('--base') + 1] ?? '')
  : 'http://localhost:4331/demo/';
const all = !['--stills', '--screen', '--video'].some((part) => args.includes(part));
const media = fileURLToPath(new URL('../../site/media/', import.meta.url));
const VIEWPORT = { width: 1440, height: 900 };
const FRAMES = 25;
const PATIENT = { timeout: 120_000 };

/** What a visitor does, in the order of the story. */
function visitor(/** @type {Page} */ page) {
  const guide = page.locator('mc-guide-view');
  const press = (/** @type {string} */ name) => guide.getByRole('button', { name }).click(PATIENT);
  const wizard = page.getByRole('dialog', { name: 'Install Debris Watch' });
  return {
    guide,
    press,
    wizard,
    ready: (/** @type {string} */ name) => guide.getByRole('button', { name }).waitFor(PATIENT),
    decide: page.getByRole('button', { name: 'Go', exact: true }),
    offer: page.locator('mp-plugin-manager').getByRole('button', { name: 'Install' }),
    approach: page
      .locator('mc-approaches-view')
      .getByRole('row', { name: /Heron 1 · Fragment/ })
      .first(),
  };
}

async function stills() {
  const browser = await chromium.launch({ channel: 'chromium' });
  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: 1.5,
    colorScheme: 'light',
  });
  const you = visitor(page);
  const shoot = async (
    /** @type {string} */ name,
    /** @type {string=} */ around,
    settle = 1500,
  ) => {
    await page.waitForTimeout(settle);
    const box = around ? await page.locator(around).first().boundingBox() : null;
    await page.screenshot({
      path: join(media, `${name}.jpg`),
      type: 'jpeg',
      quality: 78,
      ...(box ? { clip: box } : {}),
    });
  };
  await page.goto(base);
  await you.ready('Start the Story');
  // Notifications would cover a part of the pictures.
  await page.addStyleTag({ content: '.balloons { display: none !important }' });
  await page.locator('mc-fleet-view').getByRole('treeitem', { name: 'Kestrel 1' }).last().click();
  await page.waitForTimeout(2500);
  await shoot('console');
  await you.press('Start the Story');
  await you.press('Show the Alarm');
  await you.press('Show the Charts');
  await shoot('alarm', 'mc-charts-view');
  await you.press('Open the Procedure');
  await you.press('Run It');
  await you.decide.click(PATIENT);
  await page.locator('mc-flow-element').getByText('Command to Battery heater').waitFor(PATIENT);
  await shoot('procedure', 'mc-flow-element', 500);
  await you.press('Acknowledge the Alarms');
  await you.press('Open the Plugin Manager');
  await you.offer.click();
  await you.wizard.getByRole('button', { name: 'Next' }).click();
  await you.wizard.getByRole('checkbox').check();
  await you.wizard.getByRole('button', { name: 'Finish' }).click();
  await you.press('Close Approaches');
  await you.approach.click();
  await shoot('plugin', 'mc-approaches-view');
  await page.close();
  await browser.close();
}

/** An operating screen in the middle of its procedure. */
async function screen() {
  const browser = await chromium.launch({ channel: 'chromium' });
  const page = await browser.newPage({
    viewport: VIEWPORT,
    deviceScaleFactor: 1.5,
    colorScheme: 'light',
  });
  await page.goto(base);
  await page.locator('mc-alarm-badge').waitFor(PATIENT);
  await page.addStyleTag({ content: '.balloons { display: none !important }' });
  for (const name of [/^Mission$/, /^Exercises/, /Wheel desaturation/]) {
    await page.getByRole('menuitem', { name }).click(PATIENT);
  }
  const element = page.locator('mc-screen-element');
  await element.getByRole('button', { name: 'Whole window' }).click(PATIENT);
  const faster = page.locator('[data-action="mc.simulation.faster"]').first();
  await faster.click();
  await element.getByRole('button', { name: 'Run', exact: true }).click(PATIENT);
  await page.getByRole('button', { name: 'Go', exact: true }).click(PATIENT);
  await element.getByText('Slowing the wheels', { exact: true }).waitFor(PATIENT);
  await page.waitForTimeout(12_000);
  await page.mouse.move(0, 0);
  const box = await element.boundingBox();
  await page.screenshot({
    path: join(media, 'screen.jpg'),
    type: 'jpeg',
    quality: 78,
    ...(box ? { clip: box } : {}),
  });
  await browser.close();
}

/** Shows where the pointer is, and what is going on, in the empty part of the toolbar. */
function overlay() {
  const pointer = document.createElement('div');
  pointer.style.cssText =
    'position:fixed;z-index:99999;width:22px;height:22px;margin:-11px;border-radius:50%;' +
    'background:#2b56b866;border:2px solid #2b56b8;pointer-events:none;transition:transform .15s';
  const caption = document.createElement('div');
  caption.id = 'caption';
  caption.style.cssText =
    'position:fixed;z-index:99998;left:400px;width:760px;top:4px;height:44px;display:grid;' +
    'place-items:center;font:600 21px system-ui;color:#2b56b8;background:#e9e9ec;pointer-events:none';
  document.body.append(pointer, caption);
  addEventListener(
    'mousemove',
    (e) => {
      pointer.style.left = `${String(e.clientX)}px`;
      pointer.style.top = `${String(e.clientY)}px`;
    },
    true,
  );
  addEventListener(
    'mousedown',
    () => {
      pointer.style.transform = 'scale(.6)';
    },
    true,
  );
  addEventListener(
    'mouseup',
    () => {
      pointer.style.transform = '';
    },
    true,
  );
}

/** A page that is filmed: what `film` runs is in the picture, everything else is cut. */
async function camera(/** @type {import('@playwright/test').Browser} */ browser) {
  const page = await browser.newPage({ viewport: VIEWPORT, colorScheme: 'light' });
  const you = visitor(page);
  const cdp = await page.context().newCDPSession(page);
  /** @type {Buffer[]} */
  const frames = [];
  let latest = Buffer.alloc(0);
  cdp.on('Page.screencastFrame', ({ data, sessionId }) => {
    latest = Buffer.from(data, 'base64');
    // The last one may come when the browser has closed.
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => undefined);
  });

  /** Records while `work` is going on, and then for `seconds`. */
  const film = async (
    /** @type {number} */ seconds,
    /** @type {() => Promise<unknown>} */ work,
  ) => {
    const timer = setInterval(() => latest.length && frames.push(latest), 1000 / FRAMES);
    await work();
    await page.waitForTimeout(seconds * 1000);
    clearInterval(timer);
  };
  const say = (/** @type {string} */ text) =>
    page.evaluate((t) => {
      const caption = document.getElementById('caption');
      if (caption) caption.textContent = t;
    }, text);
  /** Moves the pointer there like a hand would, then presses. */
  const point = async (/** @type {import('@playwright/test').Locator} */ target) => {
    await target.waitFor(PATIENT);
    const box = await target.boundingBox();
    if (!box) return;
    await page.mouse.move(box.x + Math.min(box.width / 2, 90), box.y + box.height / 2, {
      steps: 14,
    });
    await page.waitForTimeout(250);
    await page.mouse.down();
    await page.waitForTimeout(90);
    await page.mouse.up();
  };
  const press = (/** @type {string} */ name) => point(you.guide.getByRole('button', { name }));

  await page.goto(base);
  await you.ready('Start the Story');
  await page.evaluate(overlay);
  await page.mouse.move(700, 420);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92 });
  return { page, you, frames, film, say, point, press };
}

/** The story of the Guide, from the quiet shift to the plugin. */
async function story(/** @type {import('@playwright/test').Browser} */ browser) {
  const { page, you, frames, film, say, point, press } = await camera(browser);
  await say('A satellite operations console, in the browser');
  await page.waitForTimeout(3000);

  await film(1.5, () => page.waitForTimeout(1200));
  await say('The fleet flies at 60 times real time');
  await film(5, () => press('Start the Story'));
  await you.ready('Show the Alarm');
  await say('An alarm. Select it, and every view follows');
  await film(3, () => press('Show the Alarm'));
  await say('The charts show the fault');
  await film(3, () => press('Show the Charts'));
  await say('The repair is a document that you can edit');
  await film(3, () => press('Open the Procedure'));
  await film(1.5, () => press('Run It'));
  await you.decide.waitFor(PATIENT);
  await say('It waits for a ground station, then for your go');
  await film(8, async () => {
    await page.waitForTimeout(1200);
    await point(you.decide);
  });
  await you.ready('Acknowledge the Alarms');
  await say('Repaired');
  await film(2, () => press('Acknowledge the Alarms'));
  await say('Now install a plugin into the running console');
  await film(1, () => press('Open the Plugin Manager'));
  await film(0.8, () => point(you.offer));
  await film(0.6, () => point(you.wizard.getByRole('button', { name: 'Next' })));
  await film(0.4, () => point(you.wizard.getByRole('checkbox')));
  await film(2, () => point(you.wizard.getByRole('button', { name: 'Finish' })));
  await say('A new menu, a new view and new alarms, without a reload');
  await film(1, () => press('Close Approaches'));
  await film(3.5, () => point(you.approach));
  await say('Another layout for other work');
  await film(3, () => press('Planning Layout'));
  return frames;
}

/** An operating screen, on a shift of its own: its satellite is in contact soon after the start. */
async function task(/** @type {import('@playwright/test').Browser} */ browser) {
  const { page, you, frames, film, say, point } = await camera(browser);
  await say('Each task has a screen of its own');
  const item = (/** @type {RegExp} */ name) => page.getByRole('menuitem', { name });
  await film(1, async () => {
    await point(item(/^Mission$/));
    await point(item(/^Exercises/));
    // Sideways first: a submenu closes when the pointer crosses another item on its way.
    const from = await item(/^Exercises/).boundingBox();
    const to = await item(/Wheel desaturation/).boundingBox();
    if (from && to) await page.mouse.move(to.x + 60, from.y + from.height / 2, { steps: 10 });
    await point(item(/Wheel desaturation/));
  });
  const element = page.locator('mc-screen-element');
  await film(1.5, () => point(element.getByRole('button', { name: 'Whole window' })));
  await page.locator('[data-action="mc.simulation.faster"]').first().click();
  await film(1, () => point(element.getByRole('button', { name: 'Run', exact: true })));
  await you.decide.waitFor(PATIENT);
  await film(9, () => point(you.decide));
  return frames;
}

async function video() {
  const browser = await chromium.launch({ channel: 'chromium' });
  const scenes = await Promise.all([story(browser), task(browser)]);
  await browser.close();
  encode(scenes.flat());
}

/** The encoder that Playwright brings for its own videos. */
function encode(/** @type {readonly Buffer[]} */ frames) {
  const cache =
    process.env['PLAYWRIGHT_BROWSERS_PATH'] ??
    (process.platform === 'win32'
      ? join(homedir(), 'AppData/Local/ms-playwright')
      : join(homedir(), '.cache/ms-playwright'));
  const folder = readdirSync(cache).find((name) => name.startsWith('ffmpeg-'));
  if (!folder) throw new Error('Run `npm run e2e:install` first.');
  const tool = readdirSync(join(cache, folder)).find((name) => name.startsWith('ffmpeg-'));
  const dir = mkdtempSync(join(tmpdir(), 'shoot-'));
  const input = join(dir, 'frames.mjpeg');
  writeFileSync(input, Buffer.concat(frames));
  const { status, stderr } = spawnSync(
    join(cache, folder, tool ?? ''),
    [
      ...['-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FRAMES), '-i', input],
      ...['-an', '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', '-deadline', 'good'],
      ...['-cpu-used', '2', '-row-mt', '1', join(media, 'story.webm')],
    ],
    { encoding: 'utf8' },
  );
  rmSync(dir, { recursive: true });
  if (status !== 0) throw new Error(stderr);
  console.log(`story.webm: ${(frames.length / FRAMES).toFixed(0)} seconds`);
}

if (all || args.includes('--stills')) await stills();
if (all || args.includes('--screen')) await screen();
if (all || args.includes('--video')) await video();
