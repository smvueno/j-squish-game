import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { createRng } from '../rng';
import { bodyFor } from './body';
import { launchSpot, limitLaunch, predictPath } from './launch';
import { initPhysics } from './physics';
import { makeSim, ofType, run } from './test-helpers';
import type { Sim, SimEvent } from './types';

beforeAll(initPhysics);

const { maxSpeed, maxUp, reachUp, reachDown } = baseTuning.launch;
const halfJar = baseTuning.jar.width / 2;
const { dropY } = baseTuning;

/** Distance a fruit travels in the first tick after it is launched, as a speed in units per second. */
function firstTickSpeed(sim: Sim, vx: number, vy: number) {
  const id = sim.launch(0, dropY, vx, vy);
  const start = sim.snapshot().fruits.find((f) => f.id === id);
  sim.step();
  const after = sim.snapshot().fruits.find((f) => f.id === id);
  if (!start || !after) throw new Error('fruit missing');
  return { vx: (after.x - start.x) * 60, vy: (after.y - start.y) * 60 };
}

describe('launch', () => {
  it('a launch with no velocity is the same as a plain drop', () => {
    const a = makeSim(3);
    const b = makeSim(3);
    a.drop(0.7);
    b.launch(0.7, dropY, 0, 0);
    run(a, 120);
    run(b, 120);
    expect(a.stateHash()).toBe(b.stateHash());
  });

  it('carries a fruit sideways', () => {
    const sim = makeSim(4);
    const id = sim.launch(-2, dropY, 6, 0);
    run(sim, 8);
    const f = sim.snapshot().fruits.find((x) => x.id === id);
    expect(f?.x).toBeGreaterThan(-2 + 0.5);
  });

  it('announces a launched fruit like a dropped one, at the clamped spot', () => {
    const sim = makeSim(4);
    sim.launch(99, dropY, 1, 0);
    const [spawn] = ofType(sim.events(), 'spawn');
    expect(spawn?.cause).toBe('drop');
    expect(spawn?.x).toBeLessThan(halfJar);
  });

  it('respects the drop cooldown', () => {
    const sim = makeSim(4);
    expect(sim.launch(0, dropY, 1, 1)).not.toBeNull();
    expect(sim.launch(0, dropY, 1, 1)).toBeNull();
  });

  it('limits the launch speed', () => {
    const v = firstTickSpeed(makeSim(5), 1e6, 1e6);
    // Up is limited harder than the total, and the clamp keeps the direction of the flick.
    expect(Math.hypot(v.vx, v.vy)).toBeLessThanOrEqual(maxSpeed + 0.5);
  });

  it('limits upward speed harder than downward', () => {
    expect(firstTickSpeed(makeSim(5), 0, 1e6).vy).toBeLessThanOrEqual(maxUp + 0.5);
    expect(firstTickSpeed(makeSim(5), 0, -1e6).vy).toBeLessThan(-maxUp - 1);
  });

  it('treats a missing or broken velocity as zero', () => {
    const v = firstTickSpeed(makeSim(5), Number.NaN, Number.POSITIVE_INFINITY);
    expect(Math.abs(v.vx)).toBeLessThan(0.01);
    expect(Math.abs(v.vy)).toBeLessThan(1); // only gravity of one tick
  });

  it('no flick, at any tier or angle, gets a fruit out of the jar', () => {
    const angles = [0, 0.4, Math.PI / 2, Math.PI, -0.4, -Math.PI / 2, 2.6, -2.6];
    // Real launches: the current fruit depends on the seed, so try many seeds and every angle.
    for (let seed = 1; seed <= 12; seed++) {
      for (const a of angles) {
        const sim = makeSim(seed);
        const id = sim.launch(
          seed % 2 ? -halfJar : halfJar,
          dropY,
          Math.cos(a) * 1e4,
          Math.sin(a) * 1e4,
        );
        for (let i = 0; i < 300; i++) {
          sim.step();
          const f = sim.snapshot().fruits.find((x) => x.id === id);
          if (!f) continue;
          // A hard hit squeezes the ball a little into a wall for a tick or two. It is out of the jar
          // only when its centre crosses the wall surface.
          expect(Math.abs(f.x)).toBeLessThanOrEqual(halfJar);
          expect(f.y).toBeGreaterThanOrEqual(0);
        }
        sim.dispose();
      }
    }
  });

  it('a thrown fruit that is not the top of the jar does not trip game over by flying up', () => {
    const sim = makeSim(2);
    sim.launch(0, dropY, 0, 1e6);
    const events = run(sim, 40);
    expect(events.some((e) => e.type === 'danger')).toBe(false);
  });
});

/** A scripted run of throws: seeded x, and a seeded flick on every drop. */
function throwReplay(seed: number, ticks: number) {
  const sim = makeSim(seed);
  const inputs = createRng(99);
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    if (i % baseTuning.dropCooldownTicks === 0) {
      const x = inputs.next() * 2 * halfJar - halfJar;
      sim.launch(x, dropY, (inputs.next() - 0.5) * 30, (inputs.next() - 0.7) * 20);
    }
    sim.step();
    events.push(...sim.events());
  }
  const result = { hash: sim.stateHash(), events, snap: sim.snapshot() };
  sim.dispose();
  return result;
}

describe('launch determinism', () => {
  it('same seed and throws give the identical hash and event stream', () => {
    const a = throwReplay(31, 1800);
    const b = throwReplay(31, 1800);
    expect(a.events.filter((e) => e.type === 'merge').length).toBeGreaterThan(3);
    expect(a.hash).toBe(b.hash);
    expect(a.events).toEqual(b.events);
  });

  it('a different flick gives a different state', () => {
    const run1 = (vx: number) => {
      const s = makeSim(8);
      s.launch(0, dropY, vx, 0);
      run(s, 30);
      return s.stateHash();
    };
    expect(run1(5)).not.toBe(run1(-5));
    expect(run1(5)).not.toBe(run1(0));
  });

  it('matches the golden throw replay hash', () => {
    // New with the launch input. The plain-drop golden in determinism.test.ts is unchanged.
    const { hash, snap } = throwReplay(31, 1800);
    expect({ hash, tick: snap.tick, score: snap.score }).toEqual(GOLDEN_THROWS);
  });
});

// Changed on purpose: a combo pays (was score 662), as in determinism.test.ts.
const GOLDEN_THROWS = { hash: 2659358665, tick: 1800, score: 1319 };

describe('launch spot', () => {
  it('keeps the spot inside the jar and inside the reach above and below the drop height', () => {
    const r = 0.5;
    const a = launchSpot(baseTuning, [], r, 99, 99);
    expect(a.x).toBeCloseTo(halfJar - r);
    expect(a.y).toBeCloseTo(dropY + reachUp);
    const b = launchSpot(baseTuning, [], r, -99, -99);
    expect(b.x).toBeCloseTo(-(halfJar - r));
    expect(b.y).toBeCloseTo(dropY - reachDown);
    expect(launchSpot(baseTuning, [], r, Number.NaN, Number.NaN)).toEqual({ x: 0, y: dropY });
  });

  it('lifts a spot out of the pile so a fruit is never released inside one', () => {
    const pile = [{ x: 0, y: dropY - 1.4, radius: 0.76 }];
    const spot = launchSpot(baseTuning, pile, 0.5, 0, dropY - 1.4);
    expect(Math.hypot(spot.x, spot.y - dropY + 1.4)).toBeGreaterThanOrEqual(0.5 + 0.76 - 1e-6);
  });

  it('the sim itself clamps the spot and lifts it out of the pile', () => {
    const sim = makeSim(6);
    sim.place(4, 0, dropY - 0.7);
    sim.events();
    sim.launch(0, dropY - 0.7, 0, 0);
    const [spawn] = ofType(sim.events(), 'spawn');
    expect(spawn?.y).toBeGreaterThan(dropY - 0.7);
    const far = makeSim(6);
    far.launch(0, -50, 0, 0);
    expect(ofType(far.events(), 'spawn')[0]?.y).toBeCloseTo(dropY - reachDown);
  });
});

describe('predicted path', () => {
  /** Compare the drawn path with the simulated flight, up to the tick before the first contact. */
  function gap(x: number, y: number, vx: number, vy: number, wanted?: number) {
    let sim = makeSim(3);
    for (let seed = 4; wanted !== undefined && sim.snapshot().current !== wanted; seed++) {
      sim.dispose();
      sim = makeSim(seed);
    }
    const tier = sim.snapshot().current;
    const radius = fruitChain[tier]?.radius ?? 0;
    const spot = launchSpot(baseTuning, [], radius, x, y);
    const v = limitLaunch(baseTuning.launch, vx, vy);
    const path = predictPath(
      baseTuning,
      spot,
      radius,
      v,
      [],
      120,
      bodyFor(fruitChain, baseTuning, tier),
    );
    const id = sim.launch(x, y, vx, vy);
    let worst = 0;
    let compared = 0;
    for (let i = 0; i < path.length; i++) {
      sim.step();
      if (sim.events().some((e) => e.type === 'land' || e.type === 'impact')) break;
      const f = sim.snapshot().fruits.find((q) => q.id === id);
      const p = path[i];
      if (!f || !p) break;
      worst = Math.max(worst, Math.hypot(f.x - p.x, f.y - p.y));
      compared++;
    }
    sim.dispose();
    return { worst, compared };
  }

  it('matches the real flight of a plain drop', () => {
    const g = gap(1.2, dropY, 0, 0);
    expect(g.compared).toBeGreaterThan(40);
    expect(g.worst).toBeLessThan(0.01);
  });

  it('matches the real flight of a strong flick, from a lowered spot', () => {
    const g = gap(-2, dropY - 0.9, 18, 3);
    expect(g.compared).toBeGreaterThan(10);
    expect(g.worst).toBeLessThan(0.01);
  });

  it('matches a flick that goes up first', () => {
    const g = gap(0, dropY, 6, 40);
    expect(g.compared).toBeGreaterThan(20);
    expect(g.worst).toBeLessThan(0.01);
  });

  it('matches the flight of a light fruit and of a heavy one, with their own gravity and drag', () => {
    for (const tier of [0, 4]) {
      const g = gap(-1, dropY, 9, 6, tier);
      expect(g.compared).toBeGreaterThan(20);
      expect(g.worst).toBeLessThan(0.01);
    }
  });

  it('ends where the fruit would hit the wall, the floor or a fruit', () => {
    const radius = 0.5;
    const toWall = predictPath(baseTuning, { x: 0, y: dropY }, radius, { x: 20, y: 0 }, [], 120);
    const last = toWall[toWall.length - 1];
    expect(last && Math.abs(last.x) + radius).toBeLessThan(halfJar + 0.4);
    const floor = predictPath(baseTuning, { x: 0, y: dropY }, radius, { x: 0, y: 0 }, [], 300);
    expect(floor[floor.length - 1]?.y).toBeLessThan(radius + 0.4);
    const blocked = predictPath(
      baseTuning,
      { x: 0, y: dropY },
      radius,
      { x: 0, y: 0 },
      [{ x: 0, y: 4, radius: 0.76 }],
      300,
    );
    expect(blocked[blocked.length - 1]?.y).toBeGreaterThan(4 + 0.76);
  });
});
