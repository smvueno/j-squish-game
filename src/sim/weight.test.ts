import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain, type Tuning } from '../content';
import { bodyFor } from './body';
import { initPhysics } from './physics';
import { makeSim, ofType, run } from './test-helpers';
import type { Sim } from './types';

beforeAll(initPhysics);

const last = fruitChain.length - 1;
const radiusOf = (tier: number) => fruitChain[tier]?.radius ?? 0;
const wide = { jar: { width: 14, height: 9, wallThickness: 0.5 }, gravity: 0 };

function withWeight(patch: Partial<Tuning['weight']>): Tuning {
  return { ...baseTuning, weight: { ...baseTuning.weight, ...patch } };
}

/** A sim whose first fruit to throw is `tier` (the seed decides, so look for one). */
function simWithCurrent(tier: number, tuning: Partial<Tuning>): Sim {
  for (let seed = 1; seed < 500; seed++) {
    const sim = makeSim(seed, tuning);
    if (sim.snapshot().current === tier) return sim;
    sim.dispose();
  }
  throw new Error('no seed found');
}

function at(sim: Sim, tier: number) {
  const f = sim.snapshot().fruits.find((q) => q.tier === tier);
  if (!f) throw new Error('fruit missing');
  return f;
}

describe('mass', () => {
  it('grows with every step along the chain', () => {
    const m = fruitChain.map((_, i) => bodyFor(fruitChain, baseTuning, i).mass);
    for (let i = 1; i < m.length; i++) expect(m[i]).toBeGreaterThan(m[i - 1] ?? Infinity);
    expect((m[last] ?? 0) / (m[0] ?? 1)).toBeGreaterThan(40);
  });

  it('weight difference 0 makes every fruit equally heavy', () => {
    const m = fruitChain.map((_, i) => bodyFor(fruitChain, withWeight({ spread: 0 }), i).mass);
    expect(new Set(m).size).toBe(1);
  });

  it('a stronger weight difference widens the gap', () => {
    const ratio = (spread: number) => {
      const t = withWeight({ spread });
      return bodyFor(fruitChain, t, last).mass / bodyFor(fruitChain, t, 0).mass;
    };
    expect(ratio(0.5)).toBeLessThan(ratio(1));
    expect(ratio(1)).toBeLessThan(ratio(1.4));
  });
});

describe('fall and float', () => {
  it('light fruits fall slower and drag more than heavy ones', () => {
    const light = bodyFor(fruitChain, baseTuning, 0);
    const heavy = bodyFor(fruitChain, baseTuning, last);
    expect(light.gravityScale).toBeLessThan(heavy.gravityScale);
    expect(light.damping).toBeGreaterThan(heavy.damping);
    expect(heavy.gravityScale - light.gravityScale).toBeLessThan(0.3);
  });

  it('floatiness 0 treats all fruits alike', () => {
    const t = withWeight({ float: 0 });
    const a = bodyFor(fruitChain, t, 0);
    const b = bodyFor(fruitChain, t, last);
    expect(a.gravityScale).toBe(1);
    expect(b.gravityScale).toBe(1);
    expect(a.damping).toBe(b.damping);
  });

  it('a blueberry drops less far than a watermelon in the same time', () => {
    const sim = makeSim(1, { jar: { width: 14, height: 40, wallThickness: 0.5 } });
    const a = sim.place(0, -3, 30);
    const b = sim.place(last, 3, 30);
    run(sim, 40);
    const snap = sim.snapshot().fruits;
    const drop = (id: number) => 30 - (snap.find((f) => f.id === id)?.y ?? 0);
    expect(drop(a)).toBeLessThan(drop(b));
    expect(drop(b) - drop(a)).toBeLessThan(drop(b) * 0.3);
  });
});

describe('momentum', () => {
  /** Throw `from` at a resting `to` in zero gravity; how far the resting one has moved after 30 ticks. */
  function shove(from: number, to: number) {
    const sim = simWithCurrent(from, wide);
    sim.place(to, 1, baseTuning.dropY);
    sim.launch(-3, baseTuning.dropY, 12, 0);
    run(sim, 30);
    const moved = at(sim, from === to ? to : to).x - 1;
    sim.dispose();
    return moved;
  }

  it('a heavy fruit thrown at a small one moves it more than the reverse', () => {
    expect(shove(4, 0)).toBeGreaterThan(shove(0, 4) * 2);
  });
});

describe('merge shockwave', () => {
  function pushed(tier: number, side: number, tuning: Partial<Tuning> = {}) {
    const sim = makeSim(1, { ...wide, ...tuning });
    sim.place(2, -0.2, 4);
    sim.place(2, 0.2, 4);
    const target = sim.place(tier, side * (0.5 + 0.3 + radiusOf(tier)), 4);
    sim.events();
    run(sim, 3);
    const f = sim.snapshot().fruits.find((q) => q.id === target);
    sim.dispose();
    return Math.abs((f?.x ?? 0) - side * (0.8 + radiusOf(tier)));
  }

  it('moves a light fruit further than a heavy one at the same gap', () => {
    expect(pushed(0, 1)).toBeGreaterThan(pushed(last, -1) * 5);
  });

  it('weight difference 0 pushes them alike', () => {
    const t = { weight: { ...baseTuning.weight, spread: 0 } };
    const a = pushed(0, 1, t);
    const b = pushed(last, -1, t);
    expect(a).toBeGreaterThan(0);
    expect(Math.abs(a - b)).toBeLessThan(a * 0.5);
  });
});

describe('impact strength', () => {
  it('is larger for a heavy fruit than for a light one at the same speed', () => {
    const strength = (tier: number) => {
      const sim = simWithCurrent(tier, { gravity: 0 });
      sim.launch(0, baseTuning.dropY - 1, 0, -12);
      const ev = ofType(run(sim, 60), 'land');
      sim.dispose();
      return ev[0]?.strength ?? 0;
    };
    expect(strength(4)).toBeGreaterThan(strength(0) * 1.3);
  });
});
