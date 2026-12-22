import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { createRng } from '../rng';
import { createSim, initPhysics, type Sim } from '../sim';
import { usePowerup, type Target } from './index';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const HALF = canonicalTuning.jar.width / 2;
const r = (tier: number) => fruitChain[tier]?.radius ?? 0;
const makeSim = (seed = 2) => createSim({ fruits: fruitChain, tuning: canonicalTuning }, seed);
const fruit = (id: number): Target => ({ kind: 'fruit', id });
const at = (sim: Sim, id: number) => sim.snapshot().fruits.find((f) => f.id === id);

function play(sim: Sim, ticks: number) {
  let merges = 0;
  let removes = 0;
  let points = 0;
  for (let i = 0; i < ticks; i++) {
    sim.step();
    for (const e of sim.events()) {
      if (e.type === 'merge') merges++;
      if (e.type === 'remove') removes++;
      if (e.type === 'score') points += e.points;
    }
  }
  return { merges, removes, points };
}

function floor(sim: Sim, items: [number, number][]) {
  const ids = items.map(([tier, x]) => sim.place(tier, x, r(tier)));
  play(sim, 40);
  return ids;
}

/** A seeded, naturally filled jar: fruits dropped from the top at random places. */
function fillJar(seed: number, drops: number) {
  const sim = makeSim(seed);
  const rng = createRng(seed * 7919 + 1);
  for (let i = 0; i < drops; i++) {
    sim.drop((rng.next() - 0.5) * (HALF * 2 - 1));
    play(sim, 26);
  }
  play(sim, 90);
  return sim;
}

/** Every fruit inside the jar, finite, and none inside another (a merge would have taken it). */
function checkSound(sim: Sim, label: string) {
  const fs = sim.snapshot().fruits;
  for (const f of fs) {
    expect(Number.isFinite(f.x) && Number.isFinite(f.y), label).toBe(true);
    expect(Math.abs(f.x), label).toBeLessThanOrEqual(HALF - r(f.tier) + 0.08);
    expect(f.y, label).toBeGreaterThanOrEqual(r(f.tier) - 0.08);
    expect(f.y, label).toBeLessThan(canonicalTuning.jar.height * 1.4);
  }
  for (const [i, a] of fs.entries())
    for (const b of fs.slice(i + 1))
      expect(Math.hypot(a.x - b.x, a.y - b.y), label).toBeGreaterThanOrEqual(
        r(a.tier) + r(b.tier) - 0.1,
      );
}

describe('purple cabbage (gathers one kind)', () => {
  it('takes a fruit, not a spot; is not used up when the kind is alone', () => {
    const sim = makeSim();
    const [a, b] = floor(sim, [
      [1, -2],
      [3, 2],
    ]);
    expect(usePowerup('cabbage', sim, { kind: 'spot', x: 0, y: 1 }, TOP)).toBe(false);
    expect(usePowerup('cabbage', sim, fruit(a ?? -1), TOP)).toBe(false);
    expect(usePowerup('cabbage', sim, fruit(b ?? -1), TOP)).toBe(false);
    expect(sim.count()).toBe(2);
  });

  it('every fruit of the kind flies to the tapped one, whatever is between; others are not touched', () => {
    const sim = makeSim();
    const [anchor, far, farther, bystander, wall] = floor(sim, [
      [2, 2.4],
      [2, -2.5],
      [2, -0.2],
      [5, 0.9],
      [6, -2.2],
    ]);
    play(sim, 100);
    const before = (id: number | undefined) => at(sim, id ?? -1);
    const b0 = before(bystander);
    const w0 = before(wall);
    const target = before(anchor);
    expect(usePowerup('cabbage', sim, fruit(anchor ?? -1), TOP)).toBe(true);
    // While they travel (they cross the bystander on the way) nothing else moves and nothing merges.
    const { merges } = play(sim, 8);
    expect(merges).toBe(0);
    for (const [id, was] of [
      [bystander, b0],
      [wall, w0],
    ] as const) {
      const now = at(sim, id ?? -1);
      expect(Math.hypot((now?.x ?? 9) - (was?.x ?? 0), (now?.y ?? 9) - (was?.y ?? 0))).toBeLessThan(
        0.05,
      );
    }
    // After they arrive and are let go, the three lemons met: they merged by the normal rules.
    const rest = play(sim, 90);
    expect(rest.merges).toBeGreaterThanOrEqual(1);
    expect(rest.removes).toBe(0);
    const now = [anchor, far, farther].map((id) => at(sim, id ?? -1));
    const gone = now.filter((f) => f === undefined).length;
    expect(gone).toBeGreaterThanOrEqual(2);
    expect(target).toBeDefined();
    checkSound(sim, 'lemons');
  });

  it('is stable over many seeded jars: nothing outside the jar, nothing stuck in another, no fruit lost but by merging', () => {
    let tried = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const sim = fillJar(seed, 24);
      if (sim.snapshot().over) continue;
      const fs = sim.snapshot().fruits;
      const kind = [...new Set(fs.map((f) => f.tier))].find(
        (t) => fs.filter((f) => f.tier === t).length >= 2,
      );
      const anchor = fs.find((f) => f.tier === kind);
      if (!anchor) continue;
      tried++;
      const count = sim.count();
      expect(usePowerup('cabbage', sim, fruit(anchor.id), TOP), `seed ${String(seed)}`).toBe(true);
      const { merges, removes, points } = play(sim, 520);
      expect(removes).toBe(0);
      expect(sim.count(), `seed ${String(seed)}`).toBe(count - merges);
      expect(points).toBeGreaterThanOrEqual(0);
      checkSound(sim, `seed ${String(seed)}`);
    }
    expect(tried).toBeGreaterThanOrEqual(8);
  });

  it('the same use on the same tick gives the same state and events', () => {
    const go = () => {
      const sim = fillJar(5, 20);
      const fs = sim.snapshot().fruits;
      const anchor = fs.find((f) => fs.filter((g) => g.tier === f.tier).length >= 2);
      usePowerup('cabbage', sim, fruit(anchor?.id ?? -1), TOP);
      const seen = play(sim, 300);
      return [sim.stateHash(), seen.merges, seen.points];
    };
    expect(go()).toEqual(go());
  });

  it('the tapped fruit and the others of its kind are left alone when trapped', () => {
    const sim = makeSim();
    const [a, b] = floor(sim, [
      [1, -2],
      [1, 2],
    ]);
    sim.setTrapped(b ?? -1, 1);
    expect(usePowerup('cabbage', sim, fruit(a ?? -1), TOP)).toBe(false);
    sim.setTrapped(b ?? -1, 0);
    sim.setTrapped(a ?? -1, 1);
    expect(usePowerup('cabbage', sim, fruit(a ?? -1), TOP)).toBe(false);
  });
});

describe('onion (tidy)', () => {
  it('pops every blueberry and cherry and nothing bigger, for no score', () => {
    const sim = makeSim();
    floor(sim, [
      [0, -2.8],
      [1, -1.8],
      [0, -0.6],
      [2, 0.4],
      [1, 1.4],
      [5, 2.4],
    ]);
    sim.events();
    expect(usePowerup('onion', sim, { kind: 'spot', x: 0, y: 1 }, TOP)).toBe(true);
    const { removes, points, merges } = play(sim, 60);
    expect(removes).toBe(4);
    expect(points).toBe(0);
    expect(merges).toBe(0);
    expect(
      sim
        .snapshot()
        .fruits.map((f) => f.tier)
        .sort(),
    ).toEqual([2, 5]);
  });

  it('is not used up when there is no small fruit, and needs a spot', () => {
    const sim = makeSim();
    const [big] = floor(sim, [[3, 0]]);
    expect(usePowerup('onion', sim, { kind: 'spot', x: 0, y: 1 }, TOP)).toBe(false);
    expect(usePowerup('onion', sim, fruit(big ?? -1), TOP)).toBe(false);
    expect(sim.count()).toBe(1);
  });

  it('the pops ripple outward from the tap, the near ones first', () => {
    const sim = makeSim();
    const [near, far] = floor(sim, [
      [0, 0.5],
      [0, 2.8],
    ]);
    usePowerup('onion', sim, { kind: 'spot', x: 0.4, y: 0.3 }, TOP);
    const when = new Map<number, number>();
    for (let i = 0; i < 60; i++) {
      sim.step();
      for (const e of sim.events()) if (e.type === 'remove') when.set(e.id, e.tick);
    }
    expect(when.get(near ?? -1)).toBeLessThan(when.get(far ?? -1) ?? 0);
  });

  it('is deterministic', () => {
    const go = () => {
      const sim = fillJar(3, 18);
      usePowerup('onion', sim, { kind: 'spot', x: 0.3, y: 2 }, TOP);
      const seen = play(sim, 200);
      return [sim.stateHash(), seen.removes];
    };
    expect(go()).toEqual(go());
  });
});
