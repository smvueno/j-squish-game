import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { initPhysics } from './physics';
import { createSim } from './sim';
import { makeSim, ofType, run } from './test-helpers';

beforeAll(initPhysics);

function touchingPair(tier: number) {
  const sim = makeSim(1);
  const r = fruitChain[tier]?.radius ?? 0;
  const a = sim.place(tier, -r, r);
  const b = sim.place(tier, r, r);
  sim.events();
  return { sim, a, b };
}

describe('trapped fruits', () => {
  it('a trapped fruit does not merge, and merges once free while still touching', () => {
    const { sim, a, b } = touchingPair(2);
    expect(sim.setTrapped(a, 2)).toBe(true);
    expect(ofType(run(sim, 30), 'merge')).toHaveLength(0);
    expect(sim.snapshot().fruits.find((f) => f.id === a)?.trapped).toBe(2);
    sim.setTrapped(a, 0);
    const merges = ofType(run(sim, 5), 'merge');
    expect(merges).toMatchObject([{ a, b, tier: 2 }]);
  });

  it('reports block changes as events and refuses unknown ids', () => {
    const { sim, a } = touchingPair(1);
    sim.setTrapped(a, 2);
    sim.setTrapped(a, 1);
    expect(ofType(sim.events(), 'trap')).toMatchObject([
      { id: a, was: 0, left: 2 },
      { id: a, was: 2, left: 1 },
    ]);
    expect(sim.setTrapped(999, 1)).toBe(false);
  });

  it('taking a trapped fruit out breaks its block', () => {
    const { sim, a } = touchingPair(1);
    sim.setTrapped(a, 2);
    sim.events();
    sim.remove(a);
    expect(sim.events().map((e) => e.type)).toEqual(['trap', 'remove']);
  });

  it('a trapped preview becomes the held fruit, then lands in the jar still trapped', () => {
    const sim = makeSim(1);
    sim.setNext(3, 2);
    expect(sim.snapshot()).toMatchObject({ next: 3, nextTrapped: 2 });
    sim.launch(0, 8, 0, 0);
    expect(sim.snapshot()).toMatchObject({ current: 3, currentTrapped: 2 });
    expect(sim.snapshot().nextTrapped).toBeUndefined();
    run(sim, 60);
    const id = sim.launch(0, 8, 0, 0);
    expect(sim.snapshot().fruits.find((f) => f.id === id)).toMatchObject({ tier: 3, trapped: 2 });
    expect(sim.snapshot().currentTrapped).toBeUndefined();
  });

  it('awarded points carry the spot they were earned at', () => {
    const sim = makeSim(1);
    sim.award(20, 1, 2);
    expect(ofType(sim.events(), 'score')).toMatchObject([
      { points: 20, total: 20, at: { x: 1, y: 2 } },
    ]);
    expect(sim.snapshot().score).toBe(20);
  });
});

describe('remove and setCurrent', () => {
  it('removes a fruit with an event', () => {
    const { sim, a } = touchingPair(3);
    expect(sim.remove(a)).toBe(true);
    expect(sim.remove(a)).toBe(false);
    expect(ofType(sim.events(), 'remove')).toMatchObject([{ id: a }]);
    expect(sim.count()).toBe(1);
  });

  it('setCurrent changes the fruit the next drop releases', () => {
    const sim = makeSim(4);
    sim.setCurrent(7);
    expect(sim.snapshot().current).toBe(7);
    const id = sim.drop(0);
    sim.step();
    const spawn = ofType(sim.events(), 'spawn').find((e) => e.id === id);
    expect(spawn?.tier).toBe(7);
    expect(() => {
      sim.setCurrent(99);
    }).toThrow();
  });
});

describe('spawn weights', () => {
  it('drops only tiers with weight, in about the given shares, deterministically', () => {
    const make = () =>
      createSim(
        {
          fruits: fruitChain,
          tuning: { ...baseTuning, dropCooldownTicks: 0, gameOver: null },
          spawnWeights: [3, 0, 1],
        },
        9,
      );
    const tiers = (sim: ReturnType<typeof make>) => {
      const out: number[] = [];
      for (let i = 0; i < 300; i++) {
        out.push(sim.snapshot().current);
        sim.drop((i % 13) - 6);
        sim.remove(i + 1);
        sim.step();
      }
      return out;
    };
    const a = tiers(make());
    expect(a).toEqual(tiers(make()));
    expect(a.every((t) => t === 0 || t === 2)).toBe(true);
    const zeros = a.filter((t) => t === 0).length / a.length;
    expect(zeros).toBeGreaterThan(0.65);
    expect(zeros).toBeLessThan(0.85);
  });

  it('rejects broken weights', () => {
    const spec = { fruits: fruitChain, tuning: baseTuning };
    expect(() => createSim({ ...spec, spawnWeights: [0, 0] }, 1)).toThrow();
    expect(() => createSim({ ...spec, spawnWeights: [1, -1] }, 1)).toThrow();
    expect(() => createSim({ ...spec, spawnWeights: new Array<number>(12).fill(1) }, 1)).toThrow();
  });
});
