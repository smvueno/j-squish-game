import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { createSim, initPhysics, type Sim } from '../sim';
import { magnetPairs, usePowerup, type Target } from './index';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const r = (tier: number) => fruitChain[tier]?.radius ?? 0;
const makeSim = () => createSim({ fruits: fruitChain, tuning: canonicalTuning }, 2);
const spot = (x: number, y: number): Target => ({ kind: 'spot', x, y });

/** Step and count merges and removals. */
function play(sim: Sim, ticks: number) {
  let merges = 0;
  let removes = 0;
  for (let i = 0; i < ticks; i++) {
    sim.step();
    for (const e of sim.events()) {
      if (e.type === 'merge') merges++;
      if (e.type === 'remove') removes++;
    }
  }
  return { merges, removes };
}

/** Fruits resting on the floor at these x positions and tiers. */
function floor(sim: Sim, items: [number, number][]) {
  const ids = items.map(([tier, x]) => sim.place(tier, x, r(tier)));
  play(sim, 30);
  return ids;
}

const at = (sim: Sim, id: number) => sim.snapshot().fruits.find((f) => f.id === id);

describe('radish (bomb)', () => {
  it('flings nearby fruits outward, light ones far and heavy ones less, none lost', () => {
    const sim = makeSim();
    const [light, heavy] = floor(sim, [
      [0, -1.4],
      [6, 1.4],
    ]);
    const before = sim.snapshot().fruits;
    expect(usePowerup('radish', sim, spot(0, 0.3), TOP)).toBe(true);
    play(sim, 6);
    const moved = (id: number | undefined) => {
      const a = before.find((f) => f.id === id);
      const b = id === undefined ? undefined : at(sim, id);
      return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    };
    expect(moved(light)).toBeGreaterThan(moved(heavy) * 1.4);
    expect(moved(heavy)).toBeGreaterThan(0.1);
    const { removes, merges } = play(sim, 240);
    expect(removes).toBe(0);
    expect(sim.count()).toBe(2 - merges);
  });

  it('needs a spot', () => {
    expect(usePowerup('radish', makeSim(), null, TOP)).toBe(false);
  });
});

describe('tomato (magnet)', () => {
  it('pulls matching fruits together so they merge; a lone fruit stays put', () => {
    const sim = makeSim();
    const [, , , , lone] = floor(sim, [
      [0, -2.8],
      [0, -1.2],
      [2, 0.2],
      [2, 2.6],
      [5, -0.6],
    ]);
    const l0 = lone === undefined ? undefined : at(sim, lone);
    expect(usePowerup('tomato', sim, spot(0, 1.5), TOP)).toBe(true);
    const { merges, removes } = play(sim, 160);
    expect(merges).toBeGreaterThanOrEqual(2);
    expect(removes).toBe(0);
    expect(sim.count()).toBe(5 - merges);
    const l1 = lone === undefined ? undefined : at(sim, lone);
    expect(Math.abs((l1?.x ?? 0) - (l0?.x ?? 0))).toBeLessThan(0.6);
  });
});

describe('pea and potato', () => {
  it('pea pops the chosen fruit, and only it', () => {
    const sim = makeSim();
    const [a] = floor(sim, [
      [5, 0],
      [2, 2],
    ]);
    expect(usePowerup('pea', sim, null, TOP)).toBe(false);
    expect(usePowerup('pea', sim, { kind: 'fruit', id: a ?? -1 }, TOP)).toBe(true);
    expect(sim.count()).toBe(1);
  });

  it('potato grows the chosen fruit one size at its spot; the watermelon cannot grow', () => {
    const sim = makeSim();
    const id = sim.place(3, 1, 1);
    sim.events();
    expect(usePowerup('potato', sim, { kind: 'fruit', id }, TOP)).toBe(true);
    expect(sim.snapshot().fruits[0]).toMatchObject({ tier: 4, x: 1, y: 1 });
    const top = sim.place(TOP, -1, 3);
    expect(usePowerup('potato', sim, { kind: 'fruit', id: top }, TOP)).toBe(false);
  });
});

describe('determinism', () => {
  it('the same use on the same tick gives the same state', () => {
    const go = () => {
      const sim = makeSim();
      const ids = floor(sim, [
        [0, -2],
        [1, 0],
        [0, 2],
        [3, 1],
      ]);
      usePowerup('cabbage', sim, { kind: 'fruit', id: ids[0] ?? -1 }, TOP);
      play(sim, 20);
      usePowerup('radish', sim, spot(0, 0.5), TOP);
      usePowerup('tomato', sim, spot(0, 1), TOP);
      play(sim, 120);
      return sim.stateHash();
    };
    expect(go()).toBe(go());
  });
});

describe('tomato with nothing to pull', () => {
  it('does nothing and says so when no two matching fruits are in the area', () => {
    const sim = makeSim();
    floor(sim, [
      [0, -2],
      [1, 0],
      [2, 2],
    ]);
    expect(usePowerup('tomato', sim, spot(0, 1), TOP)).toBe(false);
    expect(magnetPairs(sim.snapshot().fruits, { x: 0, y: 1 })).toHaveLength(0);
  });

  it('needs a spot', () => {
    const sim = makeSim();
    floor(sim, [
      [0, -1.5],
      [0, 0.2],
    ]);
    expect(usePowerup('tomato', sim, null, TOP)).toBe(false);
  });

  it('lists each real pair once, only those inside the area, and pulls only those', () => {
    const sim = makeSim();
    const [a, b, c, d] = floor(sim, [
      [0, -1.5],
      [0, 0.2],
      [3, 2.6],
      [3, -3],
    ]);
    const pairs = magnetPairs(sim.snapshot().fruits, { x: -0.5, y: 0.5 });
    expect(pairs).toHaveLength(1);
    expect(pairs[0]?.map((f) => f.tier)).toEqual([0, 0]);
    // The two big ones are a pair too, but far outside this area.
    const c0 = c === undefined ? undefined : at(sim, c);
    const d0 = d === undefined ? undefined : at(sim, d);
    expect(usePowerup('tomato', sim, spot(-0.5, 0.5), TOP)).toBe(true);
    play(sim, 100);
    expect(at(sim, a ?? -1)).toBeUndefined();
    expect(at(sim, b ?? -1)).toBeUndefined();
    expect(at(sim, c ?? -1)?.x).toBeCloseTo(c0?.x ?? 0, 1);
    expect(at(sim, d ?? -1)?.x).toBeCloseTo(d0?.x ?? 0, 1);
  });
});
