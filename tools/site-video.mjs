// Records the gameplay video of the landing page (site/assets/video/) from the real game.
// The page's clock is faked and every frame is stepped and photographed, so a run does not depend
// on the machine's speed. Run it again when the game's look changes, and commit.
// Usage: npm run site:video   (needs headless Chrome and ffmpeg; set CHROME / FFMPEG if elsewhere)
/* global window, document, localStorage, Event, performance, crypto */
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { MAX_BYTES } from './limits.mjs';
import { blockStats } from './no-stats.mjs';
import { story } from './site-video-story.mjs';

const FPS = 30;
const VIEW = { width: 360, height: 640 }; // the game's design box, photographed at 1.5x: 540x960
const OUT = 'site/assets/video';
const TARGET_BYTES = Math.floor(MAX_BYTES * 0.9); // the encoder overshoots by a few percent at most
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';

execSync('node tools/build-single.mjs --mode test', { stdio: 'inherit' });
const work = mkdtempSync(join(tmpdir(), 'j-squish-video-'));
const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});

/** A fresh game on level `n` (0: endless mode) with a faked clock, and the hands to play it. */
async function openLevel(n) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: 1.5, hasTouch: true });
  const results = {};
  for (let i = 1; i < n; i++)
    results[i] = { cleared: true, stars: 3, bestScore: 900, tries: 1, gen: 2 };
  const seen = ['play.level', 'play.endless', 'combo', 'credit', 'powerup', 'full'].concat(
    [1, 2, 3, 4].map((i) => `block.harder.${i}`),
  );
  await page.addInitScript(
    ([save, start]) => {
      localStorage.setItem('j-squish.save', save);
      // The same "random" game every run.
      let seed = start;
      const next = () => (seed = (seed * 16807) % 2147483647);
      Math.random = () => next() / 2147483647;
      crypto.getRandomValues = (a) => a.map((_, i) => (a[i] = next()));
      // Flicks are timed by event time stamps: these must follow the faked clock too.
      Object.defineProperty(Event.prototype, 'timeStamp', { get: () => performance.now() });
    },
    [JSON.stringify({ schema: 2, muted: false, progress: { results }, seen }), 23],
  );
  await blockStats(page);
  // Stopped: time passes only when a step says so.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.goto(pathToFileURL(resolve('dist-single/index.html')).href);

  let now = 0;
  /** Moves the game, and every CSS animation with it, `ms` further. */
  const step = async (ms) => {
    now += ms;
    await page.clock.runFor(ms);
    await page.evaluate((t) => {
      for (const a of document.getAnimations()) {
        if (a.born === undefined) {
          a.born = t;
          a.pause();
        }
        const at = t - a.born;
        if (at >= a.effect.getComputedTiming().endTime) a.finish();
        else a.currentTime = at;
      }
    }, now);
  };
  const wait = async (seconds) => {
    for (let i = 0; i < seconds * FPS; i++) await step(i % 3 ? 33 : 34);
  };
  while (await page.locator('#loading').isVisible()) await step(100);
  if (n) await page.evaluate((v) => window.__jsquish.level.play(v), n);
  else await page.click('.home .home-endless');
  await wait(4);
  // A vegetable given by script marks the run as a test run; a player's screen has no such tag.
  await page.addStyleTag({ content: '.test-tag,.result-test{display:none!important}' });

  const jar = await page.evaluate(() => window.__jsquish.jar());
  const unit = (jar.right - jar.left) / 6.4; // the jar is 6.4 world units wide
  const px = (x) => (jar.left + jar.right) / 2 + x * unit;
  const py = (y) => jar.bottom - y * unit;

  let frames = 0;
  const dir = mkdtempSync(join(work, `shot${n}-`));
  /** Films `seconds` of play. */
  const film = async (seconds) => {
    for (let i = 0; i < Math.round(seconds * FPS); i++) {
      await step(frames % 3 ? 33 : 34);
      await page.screenshot({ path: join(dir, `${String(frames++).padStart(4, '0')}.png`) });
    }
  };
  const place = (tier, x, y) =>
    page.evaluate(([t, a, b]) => window.__jsquish.place(t, a, b), [tier, x, y]);
  /** A finger aims from `from` to x, filmed, and lets go: a drop. */
  const drop = async (x, from = 0, seconds = 0.25) => {
    await page.mouse.move(px(from), py(7.6));
    await page.mouse.down();
    const moves = Math.round(seconds * FPS);
    for (let i = 1; i <= moves; i++) {
      const k = 1 - (1 - i / moves) ** 2;
      await page.mouse.move(px(from + (x - from) * k), py(7.6));
      await film(1 / FPS);
    }
    await film(0.15); // held still, so letting go is not a flick
    await page.mouse.up();
  };
  /** A hard throw downwards at (x, y). */
  const flick = async (x, y) => {
    const start = { x: px(x * 0.4), y: py(7.8) };
    const end = { x: start.x + (px(x) - start.x) * 0.35, y: start.y + (py(y) - start.y) * 0.35 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    for (let i = 1; i <= 4; i++) {
      await step(16);
      await page.mouse.move(
        start.x + ((end.x - start.x) * i) / 4,
        start.y + ((end.y - start.y) * i) / 4,
      );
    }
    await page.mouse.up();
  };
  /** An unfilmed drop, to fill the jar before the camera runs. */
  const toss = async (x, rest = 0.6) => {
    await page.mouse.move(px(x), py(7.6));
    await wait(0.3);
    await page.mouse.down();
    await page.mouse.up();
    await wait(rest);
  };
  const fruits = () => page.evaluate(() => window.__jsquish.fruits());
  /** A fruit's page position as jar coordinates. */
  const world = (f) => [(f.x - px(0)) / unit, (py(0) - f.y) / unit];
  return {
    page,
    wait,
    film,
    world,
    place,
    toss,
    drop,
    flick,
    fruits,
    px,
    py,
    dir,
    count: () => frames,
  };
}

mkdirSync(OUT, { recursive: true });
const shots = [];
for (const scene of story) {
  let learnt;
  if (scene.rehearse) {
    const trial = await openLevel(scene.level);
    learnt = await scene.rehearse(trial);
    await trial.page.close();
  }
  const game = await openLevel(scene.level);
  await scene.play(game, learnt);
  shots.push({ dir: game.dir, frames: game.count() });
  await game.page.close();
}
await browser.close();
// The shots join with hard cuts; the last moments melt into the first, so the loop has no jump.
const all = join(work, 'all');
mkdirSync(all);
let k = 0;
for (const s of shots)
  for (let i = 0; i < s.frames; i++)
    renameSync(
      join(s.dir, `${String(i).padStart(4, '0')}.png`),
      join(all, `${String(k++).padStart(4, '0')}.png`),
    );
const FADE = 0.35;
const length = k / FPS;
const loop = `[0:v]split[a][b];[a]trim=start=${FADE},setpts=PTS-STARTPTS[main];[b]trim=end=${FADE},setpts=PTS-STARTPTS[head];[main][head]xfade=duration=${FADE}:offset=${(length - 2 * FADE).toFixed(3)},format=yuv420p`;
// Two passes at the bit rate that fills the target size, whatever the clip's length.
const bitrate = String(Math.floor((TARGET_BYTES * 8) / (length - FADE)));
const encode = (name, args) => {
  for (const pass of ['1', '2'])
    execFileSync(
      ffmpeg,
      ['-v', 'error', '-y', '-framerate', String(FPS), '-i', join(all, '%04d.png'), '-an'].concat(
        ['-filter_complex', loop],
        args,
        ['-b:v', bitrate, '-pass', pass, '-passlogfile', join(work, name)],
        pass === '1' ? ['-f', 'null', '-'] : [`${OUT}/${name}`],
      ),
      { stdio: 'inherit' },
    );
};
encode('gameplay.mp4', [
  ...['-c:v', 'libx264', '-preset', 'veryslow', '-profile:v', 'high'],
  ...['-movflags', '+faststart'],
]);
encode('gameplay.webm', ['-c:v', 'libvpx-vp9', '-row-mt', '1', '-cpu-used', '1']);
// The poster is the frame the loop starts on.
execFileSync(ffmpeg, [
  ...['-v', 'error', '-y', '-i', `${OUT}/gameplay.mp4`, '-frames:v', '1'],
  ...['-c:v', 'libwebp', '-quality', '82', `${OUT}/gameplay-poster.webp`],
]);
rmSync(work, { recursive: true, force: true });
console.log(`${(length - FADE).toFixed(1)} s`);
for (const f of ['gameplay.webm', 'gameplay.mp4', 'gameplay-poster.webp'])
  console.log(f, `${Math.round(statSync(`${OUT}/${f}`).size / 1024)} KiB`);
