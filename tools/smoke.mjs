// Opens dist-single/index.html in headless Chrome at a phone size, drops fruit with pointer input,
// and checks: no console errors, no network requests, score rises, sound starts on the first tap
// and the sound button mutes. Saves screenshots to the given folder.
// Usage: node tools/smoke.mjs <screenshot-folder> [device-pixel-ratio]
// Code passed to page.evaluate and addInitScript runs in the page, where these exist.
/* global window, localStorage */
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { blockStats } from './no-stats.mjs';
import { dailyRun } from './smoke-daily.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv[2] ?? '/tmp/j-squish-shots';
const scale = Number(process.argv[3] ?? 2);
await mkdir(shots, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: scale,
  hasTouch: true,
});
const problems = [];
const requests = [];
page.on('console', (m) => {
  // Headless Chrome has no GPU; its software GL prints performance notes that say nothing about the game.
  if (m.text().includes('GL Driver Message')) return;
  if (m.type() === 'error' || m.type() === 'warning')
    problems.push(`console ${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
// The game sends nothing from an automated browser; a try to reach the statistics host is a problem.
await blockStats(page, (u) => problems.push(`statistics request: ${u}`));
page.on('request', (r) => {
  const u = r.url();
  if (!u.startsWith('data:') && !u.startsWith('blob:')) requests.push(u);
});

// Counts the sounds the game schedules, and keeps its AudioContext for the state check.
await page.addInitScript(() => {
  const Real = window.AudioContext;
  window.__sound = { contexts: [], tones: 0 };
  window.AudioContext = class extends Real {
    constructor(...args) {
      super(...args);
      window.__sound.contexts.push(this);
    }
    createOscillator() {
      window.__sound.tones++;
      return super.createOscillator();
    }
  };
});
const sound = () =>
  page.evaluate(() => ({
    contexts: window.__sound.contexts.length,
    state: window.__sound.contexts[0]?.state ?? 'none',
    tones: window.__sound.tones,
  }));

await page.goto(pathToFileURL(join(root, 'dist-single', 'index.html')).href);
await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 });
// The game opens on the home screen: today's daily first, then endless mode.
await dailyRun(page, shots, problems);
await page.click('.home .home-endless');
const box = await page.locator('#game').boundingBox();
if (!box) throw new Error('no canvas');
const scoreText = () => page.locator('#score').innerText();
/** The number behind a shown score ("1,303"). */
const numberOf = (text) => Number(text.replaceAll(',', ''));

async function drop(fx) {
  const x = box.x + box.width * fx;
  const y = box.y + 200;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.up();
}

/** Drag sideways fast and let go: a throw. */
async function flick(fx, dx) {
  const x = box.x + box.width * fx;
  const y = box.y + 200;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 4; i++) await page.mouse.move(x + (dx * i) / 4, y - 10 * i);
  await page.mouse.up();
}

await page.waitForTimeout(500);
await page.screenshot({ path: join(shots, '1-start.png') });
await drop(0.5);
await page.waitForTimeout(250);
await page.screenshot({ path: join(shots, '2-falling.png') });
const spots = [
  0.5, 0.5, 0.5, 0.3, 0.7, 0.5, 0.35, 0.65, 0.5, 0.45, 0.55, 0.5, 0.4, 0.6, 0.5, 0.3, 0.7, 0.5,
];
for (const fx of spots) {
  await drop(fx);
  await page.waitForTimeout(550);
}
for (const [fx, dx] of [
  [0.3, 80],
  [0.7, -80],
  [0.5, 40],
]) {
  await flick(fx, dx);
  await page.waitForTimeout(550);
}
await page.waitForTimeout(1500);
await page.screenshot({ path: join(shots, '3-pile.png') });
const score = await scoreText();
console.log(`score after drops: ${score}`);
const heard = await sound();
console.log(`sound: ${JSON.stringify(heard)}`);
if (heard.contexts !== 1) problems.push(`expected one AudioContext, got ${heard.contexts}`);
if (heard.state !== 'running') problems.push(`audio context is ${heard.state} after taps`);
if (heard.tones === 0) problems.push('no sound was scheduled');

const button = page.locator('#sound');
await button.click();
const mutedTones = (await sound()).tones;
await drop(0.5);
await page.waitForTimeout(900);
const afterMute = await sound();
const savedMuted = () =>
  page.evaluate(() => JSON.parse(localStorage.getItem('j-squish.save') ?? '{}').muted);
const saved = await savedMuted();
console.log(
  `muted: pressed=${await button.getAttribute('aria-pressed')} saved=${saved} new tones=${afterMute.tones - mutedTones}`,
);
if ((await button.getAttribute('aria-pressed')) !== 'false' || saved !== true)
  problems.push('sound button did not mute');
if (afterMute.tones !== mutedTones) problems.push('sounds scheduled while muted');
await button.click();
if ((await savedMuted()) !== false) problems.push('sound button did not unmute');

// Fill the jar at one spot until the game-over dialog opens, then start again.
for (let i = 0; i < 150 && !(await page.locator('#over').evaluate((d) => d.open)); i++) {
  await drop(0.5);
  await page.waitForTimeout(600);
}
await page.waitForSelector('#over[open]', { timeout: 20000 });
await page.screenshot({ path: join(shots, '4-over.png') });
console.log(
  `game over: ${await page.locator('#over-score').innerText()}, ${await page.locator('#over-best').innerText()}`,
);
await page.locator('#again').click();
await page.waitForTimeout(500);
const afterRestart = await scoreText();
console.log(
  `score after restart: ${afterRestart}, best: ${await page.locator('#best').innerText()}`,
);
if (afterRestart !== '0') problems.push('score did not reset');
console.log(`requests: ${requests.length}`, requests.slice(0, 5));
console.log(`problems: ${problems.length}`, problems.slice(0, 10));
await browser.close();
if (problems.length > 0 || requests.length > 1 || !(numberOf(score) > 0)) process.exitCode = 1;
