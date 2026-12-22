// What the gameplay video shows, shot by shot (played by site-video.mjs).
/* global window */
import { readFileSync } from 'node:fs';

const RADII = JSON.parse(readFileSync('data/fruits/chain.json', 'utf8')).chain.map((f) => f.radius);

/**
 * Four fruits in a row along the floor, the rightmost the same as the one in hand, each touching
 * the next: one drop sets off the whole chain. Returns the rightmost fruit's x.
 */
async function chainSetup(g, held) {
  let x = 3.18 - RADII[held];
  const start = x;
  for (let t = held; t < held + 4 && x - RADII[t] > -3.19; t++) {
    await g.place(t, x, RADII[t]);
    x -= RADII[t] + RADII[t + 1];
  }
  await g.wait(2);
  for (const [t, at, y] of [
    [8, -2, 1.2],
    [6, -2.3, 3.2],
    [0, -3, 0.3],
    [0, -2.9, 5],
  ])
    await g.place(t, at, y);
  await g.wait(3);
  return start;
}

export const story = [
  {
    level: 0,
    /** Which fruit is in hand after the set-up: found by dropping it once, off camera. */
    async rehearse(g) {
      const x = await chainSetup(g, 1);
      const before = new Set((await g.fruits()).map((f) => f.id));
      await g.toss(x, 0.1);
      return (await g.fruits()).filter((f) => !before.has(f.id)).at(-1).tier;
    },
    async play(g, held) {
      const x = await chainSetup(g, held);
      await g.film(0.15);
      await g.drop(x, 0, 0.35);
      await g.film(3.1);
    },
  },
  {
    level: 11,
    async play(g) {
      await g.film(0.2);
      // Two hard throws at the same crate break it; then the next one.
      for (const nth of [1, 1, 2, 2]) {
        const crates = (await g.fruits()).filter((f) => f.trapped).sort((p, q) => p.x - q.x);
        const c = crates[Math.min(nth, crates.length - 1)];
        await g.flick(...g.world(c));
        await g.film(0.55);
      }
      await g.film(0.3);
    },
  },
  {
    level: 29,
    async play(g) {
      for (let i = 0; i < 34; i++)
        await g.toss([-2.5, 2.6, -1.2, 1.5, 0.2, -2.2, 2, -0.6, 0.9][i % 9], 0.35);
      await g.wait(1);
      const radish = g.page.locator('.tray-slot', { hasText: 'Radish' });
      if (!(await radish.count())) await g.page.evaluate(() => window.__jsquish.give('radish'));
      await g.wait(2);
      await g.film(0.35);
      await radish.click();
      await g.film(0.4);
      await g.page.mouse.click(g.px(0), g.py(1));
      await g.film(1.7);
    },
  },
  {
    level: 45,
    async play(g) {
      for (let i = 0; i < 38; i++) await g.toss([-2.4, 0, 2.4, -1.2, 1.4, -0.4, 2, -2][i % 8], 0.3);
      await g.wait(2);
      await g.page.evaluate(() => window.__jsquish.level.win(3000));
      await g.film(7.2);
    },
  },
];
