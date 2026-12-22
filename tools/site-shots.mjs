// Makes the landing page's pictures from the real game: phone screenshots (site/assets/shots/*.webp)
// and the link preview (site/assets/og.jpg). Run it again when the game's look changes, and commit.
// Usage: node tools/site-shots.mjs   (needs headless Chrome; set CHROME if not at the usual place)
/* global window, document, localStorage, Image */
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { blockStats } from './no-stats.mjs';
import { siteArt } from './site-art.mjs';

execSync('node tools/build-single.mjs --mode test', { stdio: 'inherit' });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const gameUrl = pathToFileURL(resolve('dist-single/index.html')).href;

/** The game on a phone screen, with every level before `level` already cleared. */
async function openGame(level) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
  });
  const results = {};
  for (let n = 1; n < level; n++) {
    results[n] = { cleared: true, stars: n % 3 ? 3 : 2, bestScore: 900, tries: 1, gen: 2 };
  }
  const save = {
    schema: 2,
    muted: false,
    progress: { results },
    seen: ['play.level', 'play.endless', 'combo', 'credit', 'powerup', 'full'],
  };
  await page.addInitScript((s) => localStorage.setItem('j-squish.save', s), JSON.stringify(save));
  await blockStats(page);
  await page.goto(gameUrl);
  await page.waitForSelector('#loading', { state: 'hidden', timeout: 60000 });
  await page.click('.home .big.primary');
  await page.waitForTimeout(2500);
  return page;
}

/** Starts the current level from the trail, as a player does. */
async function startLevel(page, n) {
  await page.locator('button.node', { hasText: String(n) }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.waitForTimeout(2500);
}

/** Taps across the jar, each position 0..1 from its left wall, so fruit drops as in play. */
async function drop(page, spots) {
  const jar = await page.evaluate(() => window.__jsquish.jar());
  for (const at of spots) {
    await page.mouse.move(jar.left + (jar.right - jar.left) * at, jar.top + 60);
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(650);
  }
  await page.waitForTimeout(2500);
}

const SPOTS = [0.15, 0.85, 0.5, 0.3, 0.7, 0.45, 0.6, 0.12, 0.88, 0.25, 0.75, 0.4, 0.55, 0.2, 0.8];

/** A PNG or SVG buffer, resized and re-encoded by the browser. */
async function encode(page, buffer, width, type) {
  const url = await page.evaluate(
    async ([src, w, t]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = Math.round((img.height * w) / img.width);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(t, 0.86);
    },
    [`data:image/png;base64,${buffer.toString('base64')}`, width, type],
  );
  return Buffer.from(url.split(',')[1], 'base64');
}

async function shot(page, name) {
  const png = await page.screenshot({ type: 'png' });
  writeFileSync(`site/assets/shots/${name}.webp`, await encode(page, png, 585, 'image/webp'));
  return png;
}

// Sunny Meadow: the trail, then a level in play.
let page = await openGame(12);
await shot(page, 'trail');
await startLevel(page, 12);
await drop(page, [...SPOTS, ...SPOTS, 0.5, 0.35, 0.65]);
// Giving a vegetable marks the run as a test run; a player's screen has no such tag.
await page.addStyleTag({ content: '.test-tag{display:none!important}' });
for (const id of ['radish', 'tomato']) await page.evaluate((v) => window.__jsquish.give(v), id);
await page.waitForTimeout(2000);
const playPng = await shot(page, 'play');
await page.close();

// Sandy Beach: fruit trapped in sand.
page = await openGame(45);
await startLevel(page, 45);
await drop(page, SPOTS.slice(0, 9));
await shot(page, 'beach');
await page.close();

// A win: the leftover fruit popping, then the stars.
page = await openGame(8);
await startLevel(page, 8);
await drop(page, SPOTS);
await page.evaluate(() => window.__jsquish.level.win(3000));
await page.waitForSelector('text=Level complete!', { timeout: 20000 });
await page.waitForTimeout(4000);
await shot(page, 'win');
await page.close();

// The link preview, 1200 x 630.
const art = siteArt();
const data = (mime, buf) => `data:${mime};base64,${Buffer.from(buf).toString('base64')}`;
const pic = (name, style) => `<img src="${data('image/svg+xml', art[name])}" style="${style}">`;
const font = data('font/woff2', readFileSync('site/assets/fonts/fredoka-latin.woff2'));
page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
  @font-face{font-family:F;src:url(${font})}
  body{margin:0;width:1200px;height:630px;overflow:hidden;background:#241626;color:#f9ead3;font:600 40px F}
  img{position:absolute}
  h1{position:absolute;left:70px;top:80px;margin:0;font-size:150px;line-height:1;color:#fff0d6;-webkit-text-stroke:22px #ff5a5f;paint-order:stroke fill;transform:rotate(-3deg)}
  p{position:absolute;left:76px;top:262px;margin:0}
  .phone{left:830px;top:50px;width:300px;border:8px solid #f3e3cf;border-radius:40px;transform:rotate(5deg)}
</style>
<h1>J-SQUISH</h1><p>Squishy fruit merge game.<br>Free on your phone.</p>
<img class="phone" src="${data('image/png', playPng)}">
${pic('watermelon-happy', 'left:600px;top:350px;width:300px')}
${pic('pineapple', 'left:40px;top:430px;width:170px')}
${pic('orange', 'left:200px;top:470px;width:140px')}
${pic('lemon', 'left:335px;top:500px;width:112px')}
${pic('grape', 'left:440px;top:520px;width:92px')}
${pic('cherry', 'left:525px;top:535px;width:74px')}`);
await page.evaluate(() => document.fonts.ready);
const og = await page.screenshot({ type: 'png' });
writeFileSync('site/assets/og.jpg', await encode(page, og, 1200, 'image/jpeg'));
await browser.close();
console.log('site/assets ready');
