import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { initPhysics } from './physics';
import { createSim } from './sim';
import { ofType, run } from './test-helpers';
import type { Sim } from './types';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const MELON = fruitChain[TOP]?.score ?? 0;
const BONUS = [1, 1, 2, 4, 7, 12, 22, 38, 64, 105, 170];
/** Longer than any clear takes. */
const CLEARED = 130;

const make = (seed = 1, scoreMult = 1) =>
  createSim(
    { fruits: fruitChain, tuning: baseTuning, scoreMult, topClear: { bonus: BONUS } },
    seed,
  );

/** Two watermelons touching on the floor, plus small fruits of different tiers well apart from them. */
function melons(sim: Sim) {
  const r = fruitChain[TOP]?.radius ?? 0;
  sim.place(TOP, -r, r);
  sim.place(TOP, r, r);
  sim.place(3, -2, 2 * r + 2);
  sim.place(0, 0, 2 * r + 2);
  sim.place(5, 2, 2 * r + 2);
}

describe('two watermelons clear the board (rule on)', () => {
  it('pops every other fruit one after another, smallest first, and empties the jar', () => {
    const sim = make();
    melons(sim);
    const events = run(sim, CLEARED);
    expect(ofType(events, 'clearStart')).toHaveLength(1);
    expect(ofType(events, 'clearPop').map((e) => e.tier)).toEqual([0, 3, 5]);
    expect(ofType(events, 'clearEnd')).toHaveLength(1);
    expect(sim.count()).toBe(0);
    expect(sim.clearing()).toBe(false);
  });

  it('pays the watermelons as before and each cleared fruit by the table, then doubles', () => {
    const sim = make();
    melons(sim);
    const events = run(sim, CLEARED);
    expect(ofType(events, 'clearPop').map((e) => e.points)).toEqual([1, 4, 12]);
    expect(ofType(events, 'clearEnd')[0]).toMatchObject({ boost: 2, points: MELON + 17 });
    expect(sim.snapshot()).toMatchObject({ score: MELON + 17, boost: 2 });
  });

  it('doubles again each time and applies to everything scored afterwards', () => {
    const sim = make();
    let score = 0;
    for (const [n, before] of [1, 2, 4, 8].entries()) {
      melons(sim);
      run(sim, CLEARED);
      score += (MELON + 17) * before;
      expect(sim.snapshot()).toMatchObject({ score, boost: 2 ** (n + 1) });
    }
    sim.award(3, 0, 0);
    expect(sim.snapshot().score).toBe(score + 3 * 16);
    sim.place(0, -0.24, 0.24);
    sim.place(0, 0.24, 0.24);
    run(sim, 5);
    expect(sim.snapshot().score).toBe(score + 3 * 16 + (fruitChain[1]?.score ?? 0) * 16);
  });

  it('multiplies on top of the run’s own multiplier', () => {
    const sim = make(1, 1.4);
    melons(sim);
    run(sim, CLEARED);
    melons(sim);
    const before = sim.snapshot().score;
    run(sim, CLEARED);
    const pops = [1, 4, 12].reduce((s, b) => s + Math.round(b * 2.8), 0);
    expect(sim.snapshot().score - before).toBe(Math.round(MELON * 2.8) + pops);
  });

  it('takes no throw, power-up or game over while it runs, and is over within two seconds', () => {
    const sim = make();
    melons(sim);
    run(sim, 3);
    expect(sim.snapshot().clearing).toBe(true);
    expect(sim.drop(0)).toBeNull();
    const id = sim.snapshot().fruits[0]?.id ?? 0;
    expect(sim.remove(id)).toBe(false);
    expect(sim.grow(id)).toBe(false);
    run(sim, 120);
    expect(sim.snapshot().over).toBe(false);
    expect(sim.clearing()).toBe(false);
    expect(sim.drop(0)).not.toBeNull();
  });

  it('breaks the block round a trapped fruit it clears', () => {
    const sim = make();
    melons(sim);
    const trapped = sim.snapshot().fruits.find((f) => f.tier === 3)?.id ?? 0;
    sim.setTrapped(trapped, 2);
    const events = run(sim, CLEARED);
    expect(ofType(events, 'trap')).toContainEqual(
      expect.objectContaining({ id: trapped, left: 0 }),
    );
  });

  it('is deterministic, and the hash covers the multiplier', () => {
    const play = () => {
      const sim = make(7);
      melons(sim);
      const events = run(sim, CLEARED);
      sim.drop(1);
      events.push(...run(sim, 100));
      return { events, hash: sim.stateHash() };
    };
    expect(play()).toEqual(play());
    // Same empty jar, same score, different multiplier.
    const boosted = make();
    melons(boosted);
    run(boosted, CLEARED);
    const plain = make();
    run(plain, CLEARED);
    plain.award(boosted.snapshot().score, 0, 0);
    expect(plain.snapshot().score).toBe(boosted.snapshot().score);
    expect(plain.stateHash()).not.toBe(boosted.stateHash());
  });

  it('rule off: two watermelons only pop, as ever', () => {
    const sim = createSim({ fruits: fruitChain, tuning: baseTuning }, 1);
    melons(sim);
    const events = run(sim, 5);
    expect(ofType(events, 'clearStart')).toEqual([]);
    expect(sim.count()).toBe(3);
    expect(sim.snapshot()).not.toHaveProperty('boost');
    expect(sim.snapshot()).not.toHaveProperty('clearing');
    expect(sim.snapshot().score).toBe(MELON);
  });
});
