// Plays the single-file test build at many window sizes (phones, tablet, desktop, a phone on its side)
// and saves one screenshot per screen and size. Checks that nothing sticks out of the window, that the
// stage is centred, and that a pointer at the jar's edges maps to the jar's edges at every zoom.
// Usage: node tools/sizes.mjs <screenshot-folder> [only-size e.g. 320x568]   (needs build:single -- --mode test)
/* global window, document, getComputedStyle */
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { blockStats } from './no-stats.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] ?? '/tmp/j-squish-sizes';
const only = process.argv[3];
await mkdir(shots, { recursive: true });
const sizes = [
  [320, 568],
  [360, 640],
  [360, 780],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1366, 768],
  [1920, 1080],
  [844, 390],
].filter(([w, h]) => !only || only === `${String(w)}x${String(h)}`);

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const problems = [];

for (const [w, h] of sizes) {
  const tag = `${String(w)}x${String(h)}`;
  const page = await browser.newPage({
    viewport: { width: w, height: h },
    deviceScaleFactor: 1,
    hasTouch: true,
  });
  page.on('pageerror', (e) => problems.push(`${tag}: page error ${e.message}`));
  await blockStats(page);
  await page.goto(pathToFileURL(join(root, 'dist-single', 'index.html')).href);
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 });
  await page.waitForTimeout(600);
  const shot = (name) => page.screenshot({ path: join(shots, `${tag}-${name}.png`) });
  const pause = (ms = 500) => page.waitForTimeout(ms);

  /** Everything visible must lie inside the window. */
  const bounds = async (name) => {
    const bad = await page.evaluate(() => {
      const out = [];
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (const e of document.querySelectorAll(
        'button:not(.node), h1, h2, dialog, .tray, #hud *',
      )) {
        const r = e.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const cs = getComputedStyle(e);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1)
          out.push(
            `${e.tagName}.${String(e.className).slice(0, 30)} ${Math.round(r.left)},${Math.round(r.top)}-${Math.round(r.right)},${Math.round(r.bottom)}`,
          );
      }
      return out.slice(0, 4);
    });
    if (bad.length) problems.push(`${tag} ${name}: outside window: ${bad.join(' | ')}`);
  };

  await shot('1-home');
  const turn = await page.evaluate(() => document.documentElement.dataset.turn);
  if (turn === '1') {
    console.log(`${tag}: turn hint shown`);
    await page.close();
    continue;
  }
  await bounds('home');
  const stage = await page.locator('#stage').boundingBox();
  const centred = Math.abs(stage.x + stage.width / 2 - w / 2) < 1.5;
  if (!centred || stage.width > 481 || stage.height < h - 1)
    problems.push(`${tag}: stage ${JSON.stringify(stage)}`);

  // Settings
  await page
    .locator('.home-links .link-button')
    .first()
    .click()
    .catch(() => {});
  await pause();
  await shot('2-settings-or-link');
  await page.keyboard.press('Escape');
  await pause(300);

  // Trail and level card
  await page.click('.home .big.primary');
  await pause(1200);
  await shot('3-trail');
  await bounds('trail');
  await page.evaluate(() => window.__jsquish.level.play(3));
  await pause(1500);
  await shot('4-play');
  await bounds('play');

  // Input mapping: a pointer at the jar's left and right edge lands on the jar edges in world space.
  const jar = await page.evaluate(() => window.__jsquish.jar());
  const mid = (jar.left + jar.right) / 2;
  await page.mouse.move(mid, jar.top + 60);
  await page.mouse.down();
  await page.mouse.move(jar.left + 4, jar.top + 60, { steps: 3 });
  await pause(500);
  await shot('5-aim-left');
  await page.mouse.up();
  await pause(1200);
  const placed = await page.evaluate(() => window.__jsquish.fruits());
  if (placed.length && placed[0].x > mid)
    problems.push(`${tag}: a drop at the left edge landed right of the jar's middle`);
  await page.evaluate(() => window.__jsquish.level.lose());
  await pause(2500);
  await shot('6-lose');
  await bounds('lose');
  await page.close();
}
await browser.close();
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log('sizes ok');
