import { beforeAll, expect, it } from 'vitest';
import { endlessTuning, fruitChain } from '../../src/content';
import { createRng } from '../../src/rng';
import { createSim, initPhysics } from '../../src/sim';

beforeAll(initPhysics);

const TARGET = 500;
// Plan budget: one sim step under 4 ms in Node with about 500 fruits.
const BUDGET_MS = 4;

it(`steps ${String(TARGET)} fruits within the budget`, () => {
  // A jar wide and tall enough to hold 500 small fruits; physics settings stay as in endless.
  const tuning = {
    ...endlessTuning,
    jar: { width: 16, height: 40, wallThickness: 0.5 },
    gameOver: null,
  };
  const sim = createSim({ fruits: fruitChain, tuning }, 1);
  const rng = createRng(99);
  const topUp = () => {
    while (sim.count() < TARGET) {
      sim.place(rng.int(5), rng.next() * 14 - 7, 2 + rng.next() * 36);
    }
  };

  topUp();
  for (let i = 0; i < 300; i++) {
    sim.step();
    sim.events();
    topUp();
  }

  const times: number[] = [];
  const counts: number[] = [];
  for (let i = 0; i < 600; i++) {
    const t0 = performance.now();
    sim.step();
    times.push(performance.now() - t0);
    sim.events();
    counts.push(sim.count());
    topUp();
  }
  sim.dispose();

  times.sort((a, b) => a - b);
  const mean = times.reduce((s, t) => s + t, 0) / times.length;
  const p95 = times[Math.floor(times.length * 0.95)] ?? Infinity;
  const minCount = Math.min(...counts);
  process.stdout.write(
    `sim step, ${String(minCount)}-${String(TARGET)} fruits: mean ${mean.toFixed(3)} ms, p95 ${p95.toFixed(3)} ms\n`,
  );
  expect(minCount).toBeGreaterThan(TARGET * 0.95);
  expect(mean).toBeLessThan(BUDGET_MS);
});
