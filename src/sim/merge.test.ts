import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { initPhysics } from './physics';
import { createSim } from './sim';
import { makeSim, ofType, run } from './test-helpers';

beforeAll(initPhysics);

/** Two fruits of `tier` resting on the floor, just touching. */
function pairOnFloor(tier: number, seed = 1) {
  const sim = makeSim(seed);
  const r = fruitChain[tier]?.radius ?? 0;
  sim.place(tier, -r, r);
  sim.place(tier, r, r);
  sim.events();
  return sim;
}

describe('merging', () => {
  it('two blueberries become one cherry near their midpoint', () => {
    const sim = pairOnFloor(0);
    const events = run(sim, 5);
    const merges = ofType(events, 'merge');
    expect(merges).toHaveLength(1);
    const snap = sim.snapshot();
    expect(snap.fruits).toHaveLength(1);
    expect(snap.fruits[0]?.tier).toBe(1);
    expect(Math.abs(merges[0]?.x ?? 99)).toBeLessThan(0.01);
    expect(ofType(events, 'spawn')).toMatchObject([{ cause: 'merge', tier: 1 }]);
  });

  it('follows the chain order for every fruit up to the watermelon', () => {
    for (let tier = 0; tier < fruitChain.length - 1; tier++) {
      const sim = pairOnFloor(tier);
      run(sim, 5);
      expect(sim.snapshot().fruits.map((f) => f.tier)).toEqual([tier + 1]);
      sim.dispose();
    }
  });

  it('two watermelons pop and leave nothing', () => {
    const top = fruitChain.length - 1;
    const sim = pairOnFloor(top);
    const merges = ofType(run(sim, 5), 'merge');
    expect(merges).toMatchObject([{ tier: top, id: null }]);
    expect(sim.count()).toBe(0);
  });

  it('different fruits do not merge', () => {
    const sim = makeSim();
    sim.place(0, -0.3, 0.24);
    sim.place(1, 0.3, 0.32);
    expect(ofType(run(sim, 120), 'merge')).toHaveLength(0);
    expect(sim.count()).toBe(2);
  });

  it('a fruit merges only once per tick when three touch', () => {
    const sim = makeSim();
    const r = fruitChain[2]?.radius ?? 0;
    sim.place(2, -2 * r, r);
    sim.place(2, 0, r);
    sim.place(2, 2 * r, r);
    run(sim, 5);
    expect(
      sim
        .snapshot()
        .fruits.map((f) => f.tier)
        .sort(),
    ).toEqual([2, 3]);
  });

  it('a merge pushes nearby fruits away', () => {
    const kiwiX = (impulse: number) => {
      const sim = makeSim(1, {
        merge: {
          neighbourImpulse: impulse,
          neighbourRange: 1.5,
          chainWindowTicks: 45,
          comboMax: 5,
        },
      });
      sim.place(0, -0.24, 0.24);
      sim.place(0, 0.24, 0.24);
      sim.place(4, 1.4, 0.62);
      run(sim, 30);
      const kiwi = sim.snapshot().fruits.find((f) => f.tier === 4);
      sim.dispose();
      return kiwi?.x ?? 0;
    };
    expect(kiwiX(3)).toBeGreaterThan(kiwiX(0) + 0.05);
  });
});

describe('scoring events', () => {
  it('each merge scores the fruit it makes, and totals add up', () => {
    const sim = pairOnFloor(3);
    const scores = ofType(run(sim, 5), 'score');
    expect(scores).toMatchObject([{ points: fruitChain[4]?.score, total: fruitChain[4]?.score }]);
    expect(sim.snapshot().score).toBe(fruitChain[4]?.score);
  });

  it('a watermelon pop scores the watermelon', () => {
    const top = fruitChain.length - 1;
    const scores = ofType(run(pairOnFloor(top), 5), 'score');
    expect(scores.map((s) => s.points)).toEqual([fruitChain[top]?.score]);
  });

  it('counts a chain when merges follow closely', () => {
    const sim = makeSim();
    const r0 = fruitChain[0]?.radius ?? 0;
    const r1 = fruitChain[1]?.radius ?? 0;
    // The cherry made at x = 0 lands next to an existing cherry and merges again.
    sim.place(1, r1 + r1, r1);
    sim.place(0, -r0, r1 + 0.01);
    sim.place(0, r0, r1 + 0.01);
    const merges = ofType(run(sim, 60), 'merge');
    expect(merges.map((m) => m.chain)).toEqual([1, 2]);
  });

  it('a combo pays: the nth merge of a chain n times its points, up to the cap', () => {
    // Pairs of cherries merging one after the other, far apart, inside the chain window.
    const sim = createSim({ fruits: fruitChain, tuning: baseTuning, scoreMult: 1.5 }, 1);
    const paid: { tier: number; combo: number; points: number }[] = [];
    const r = fruitChain[1]?.radius ?? 0;
    for (let i = 0; i < 7; i++) {
      sim.place(1, -2.4 + i * 0.7, r + (i % 2));
      sim.place(1, -2.4 + i * 0.7, 3 * r + (i % 2));
      const events = run(sim, 10);
      const merges = ofType(events, 'merge');
      expect(ofType(events, 'score').map((s) => s.points)).toEqual(merges.map((m) => m.points));
      paid.push(...merges.map(({ tier, combo, points }) => ({ tier, combo, points })));
    }
    const base = (tier: number) => fruitChain[tier + 1]?.score ?? 0;
    expect(paid.length).toBeGreaterThan(5);
    expect(paid.map((p) => p.combo)).toEqual(paid.map((_, i) => Math.min(i + 1, 5)));
    expect(paid.map((p) => p.points)).toEqual(
      paid.map((p) => Math.round(base(p.tier) * p.combo * 1.5)),
    );
  });
});
