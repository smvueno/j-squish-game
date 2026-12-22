import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { initPhysics } from './physics';
import { createSim } from './sim';
import { ofType, run } from './test-helpers';
import type { Sim, SimSpec } from './types';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const R = fruitChain[TOP]?.radius ?? 0;
const MELON = fruitChain[TOP]?.score ?? 0;
const PINE = fruitChain[TOP - 1]?.radius ?? 0;
const RULE: NonNullable<SimSpec['topClear']> = {
  bonus: [1, 1, 2, 4, 7, 12, 22, 38, 64, 105, 170],
  first: { points: 500, popTiers: 2 },
};

const make = (seed = 1, more: Partial<SimSpec> = {}) =>
  createSim({ fruits: fruitChain, tuning: baseTuning, topClear: RULE, ...more }, seed);

/** Two pineapples touching on the left floor, and three small fruits of tiers 0, 1 and 3 to the right. */
function almost(sim: Sim) {
  sim.place(TOP - 1, -3.2 + PINE, PINE);
  sim.place(TOP - 1, -3.2 + PINE + 0.01, 3 * PINE - 0.05);
  sim.place(0, 2, 0.24);
  sim.place(1, 2.8, 0.32);
  sim.place(3, 1.2, 0.5);
}
const tiers = (sim: Sim) =>
  sim
    .snapshot()
    .fruits.map((f) => f.tier)
    .sort((a, b) => a - b);

describe('the first watermelon of a cycle', () => {
  it('pays a burst, pops the smallest fruits and is counted', () => {
    const sim = make();
    almost(sim);
    const events = run(sim, 40);
    expect(ofType(events, 'firstTop')).toEqual([expect.objectContaining({ points: 500 })]);
    expect(ofType(events, 'remove').map((e) => e.tier)).toEqual([0, 1]);
    expect(tiers(sim)).toEqual([3, TOP]);
    expect(sim.snapshot()).toMatchObject({ score: MELON + 500, melons: 1 });
  });

  it('comes once per cycle: the next watermelon only counts, a board clear opens a new one', () => {
    const sim = make();
    almost(sim);
    run(sim, 40);
    sim.remove(sim.snapshot().fruits.find((f) => f.tier === TOP)?.id ?? 0);
    almost(sim);
    expect(ofType(run(sim, 40), 'firstTop')).toEqual([]);
    expect(sim.snapshot().melons).toBe(2);
    // Two watermelons meet: the board clears, and the next one is a first again (paid at x2).
    sim.place(TOP, -R, R + 4);
    sim.place(TOP, R, R + 4);
    run(sim, 200);
    expect(sim.snapshot().boost).toBe(2);
    almost(sim);
    expect(ofType(run(sim, 40), 'firstTop')).toEqual([expect.objectContaining({ points: 1000 })]);
  });

  it('a fruit grown into a watermelon counts too', () => {
    const sim = make();
    const id = sim.place(TOP - 1, 0, PINE);
    run(sim, 5);
    sim.grow(id);
    const events = sim.events();
    expect(ofType(events, 'firstTop')).toHaveLength(1);
    expect(sim.snapshot().melons).toBe(1);
  });

  it('is deterministic and part of the state hash; off without the rule', () => {
    const play = (sim = make(3)) => {
      almost(sim);
      const events = run(sim, 60);
      return { events, hash: sim.stateHash(), snap: sim.snapshot() };
    };
    expect(play()).toEqual(play());
    const off = play(createSim({ fruits: fruitChain, tuning: baseTuning }, 3));
    expect(ofType(off.events, 'firstTop')).toEqual([]);
    expect(off.snap).not.toHaveProperty('melons');
    expect(off.snap.fruits).toHaveLength(4);
  });

  it('takes the held fruit mix from the number of board clears', () => {
    const sim = make(1, { spawnByClears: [[0, 0, 1], [1]] });
    expect(sim.snapshot()).toMatchObject({ current: 2, next: 2 });
    sim.place(TOP, -R, R);
    sim.place(TOP, R, R);
    run(sim, 200);
    sim.drop(0);
    run(sim, 30);
    sim.drop(0);
    expect(sim.snapshot()).toMatchObject({ current: 0, next: 0 });
  });
});
