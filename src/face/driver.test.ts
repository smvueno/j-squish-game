import { describe, expect, it } from 'vitest';
import { endlessTuning, feelTuning, fruitChain } from '../content';
import type { SimEvent, Snapshot } from '../sim';
import { createFaceDriver } from './driver';

const DT = 1 / 60;
const LINE = endlessTuning.gameOver?.lineY ?? 7.6;
const R1 = fruitChain[1]?.radius ?? 0.32;

interface F {
  id: number;
  tier: number;
  x: number;
  y: number;
  sleeping?: boolean;
}

function snap(fruits: F[]): Snapshot {
  return {
    tick: 0,
    score: 0,
    current: 0,
    next: 0,
    danger: 0,
    over: false,
    fruits: fruits.map((f) => ({ angle: 0, sleeping: false, ...f })),
  };
}

function setup() {
  return createFaceDriver({
    chain: fruitChain,
    jar: endlessTuning.jar,
    lineY: LINE,
    feel: feelTuning,
  });
}

function spawn(id: number, tier: number, cause: 'drop' | 'merge' | 'place'): SimEvent {
  return { type: 'spawn', tick: 0, id, tier, x: 0, y: 5, cause };
}

function frames(d: ReturnType<typeof setup>, s: Snapshot, n: number) {
  for (let i = 0; i < n; i++) d.update(DT, s, []);
}

const pose = (d: ReturnType<typeof setup>, id: number) => d.poses.find((p) => p.id === id);

describe('face driver', () => {
  it('shows falling after a drop, then squished on a hard landing, then idle', () => {
    const d = setup();
    const s = snap([{ id: 1, tier: 1, x: 0, y: 5 }]);
    d.update(DT, s, [spawn(1, 1, 'drop')]);
    expect(pose(d, 1)?.situation).toBe('falling');
    d.update(DT, s, [{ type: 'land', tick: 1, id: 1, strength: 6, impulse: 10, mass: 1 }]);
    expect(pose(d, 1)?.situation).toBe('squished');
    frames(d, s, Math.ceil(feelTuning.squish.squishedSeconds / DT) + 2);
    expect(pose(d, 1)?.situation).toBe('idle');
  });

  it('squashes along the hit direction, bulges across it, and settles round again', () => {
    const d = setup();
    const s = snap([
      { id: 1, tier: 1, x: 0, y: 5 },
      { id: 2, tier: 2, x: 0.9, y: 5 },
    ]);
    d.update(DT, s, [spawn(1, 1, 'place'), spawn(2, 2, 'place')]);
    d.update(DT, s, [
      {
        type: 'impact',
        tick: 1,
        id: 1,
        otherId: 2,
        strength: 5,
        impulse: 10,
        mass: 1,
        otherMass: 1,
      },
    ]);
    const p = pose(d, 1);
    expect(p?.axis).toBeCloseTo(0, 5);
    expect(p?.along).toBeLessThan(0.9);
    expect(p?.across).toBeGreaterThan(1.05);
    frames(d, s, 120);
    expect(pose(d, 1)?.along).toBeCloseTo(1, 1);
    expect(pose(d, 1)?.across).toBeCloseTo(1, 1);
  });

  it('squashes each fruit by its own mass: the light one a lot, the heavy one barely', () => {
    const d = setup();
    const s = snap([
      { id: 1, tier: 1, x: 0, y: 5 },
      { id: 2, tier: 2, x: 0.9, y: 5 },
    ]);
    d.update(DT, s, [spawn(1, 1, 'place'), spawn(2, 2, 'place')]);
    d.update(DT, s, [
      {
        type: 'impact',
        tick: 1,
        id: 1,
        otherId: 2,
        strength: 5,
        impulse: 2,
        mass: 0.2,
        otherMass: 10,
      },
    ]);
    expect(1 - (pose(d, 1)?.along ?? 1)).toBeGreaterThan(0.1);
    expect(1 - (pose(d, 2)?.along ?? 1)).toBeLessThan(0.01);
  });

  it('ignores a tiny bump', () => {
    const d = setup();
    const s = snap([{ id: 1, tier: 1, x: 0, y: 5 }]);
    d.update(DT, s, [spawn(1, 1, 'place')]);
    d.update(DT, s, [{ type: 'land', tick: 1, id: 1, strength: 1, impulse: 0.2, mass: 1 }]);
    expect(pose(d, 1)?.along).toBeCloseTo(1, 3);
  });

  it('wobbles past round on the way back (a damped spring, not a slide)', () => {
    const d = setup();
    const s = snap([{ id: 1, tier: 1, x: 0, y: 5 }]);
    d.update(DT, s, [spawn(1, 1, 'place')]);
    d.update(DT, s, [{ type: 'land', tick: 1, id: 1, strength: 6, impulse: 10, mass: 1 }]);
    let stretched = false;
    for (let i = 0; i < 60; i++) {
      d.update(DT, s, []);
      if ((pose(d, 1)?.along ?? 1) > 1.005) stretched = true;
    }
    expect(stretched).toBe(true);
  });

  it('shows danger near the line, and the idle face for a resting fruit', () => {
    const d = setup();
    const s = snap([
      { id: 1, tier: 1, x: -2, y: 2, sleeping: true },
      { id: 2, tier: 3, x: 2, y: LINE },
    ]);
    d.update(DT, s, [spawn(1, 1, 'place'), spawn(2, 3, 'place')]);
    frames(d, s, 60);
    expect(pose(d, 1)?.situation).toBe('idle');
    expect(pose(d, 2)?.situation).toBe('danger');
  });

  it('falls asleep only after a long stillness, each fruit at its own time, and wakes when moved', () => {
    const d = setup();
    const at = (x: number) =>
      snap([1, 2, 3, 4, 5, 6].map((id) => ({ id, tier: 1, x: -3 + id * 1.0 + x, y: 1 })));
    const rest = at(0);
    d.update(
      DT,
      rest,
      [1, 2, 3, 4, 5, 6].map((id) => spawn(id, 1, 'place')),
    );
    const asleep = () => [1, 2, 3, 4, 5, 6].filter((id) => pose(d, id)?.situation === 'sleep');
    frames(d, rest, Math.round((feelTuning.sleep.afterSeconds - 0.5) / DT));
    expect(asleep()).toHaveLength(0);
    const total = feelTuning.sleep.afterSeconds + feelTuning.sleep.staggerSeconds + 0.5;
    frames(d, rest, Math.round(1 / DT));
    const early = asleep().length;
    frames(d, rest, Math.round(total / DT));
    expect(asleep()).toHaveLength(6);
    expect(early).toBeLessThan(6);
    d.update(DT, at(0.5), []);
    expect(pose(d, 1)?.situation).not.toBe('sleep');
  });

  it('shows about-to-merge for same-tier fruits that touch, not for different tiers', () => {
    const d = setup();
    const s = snap([
      { id: 1, tier: 1, x: -1, y: 2 },
      { id: 2, tier: 1, x: -1 + 2 * R1 + 0.02, y: 2 },
      { id: 3, tier: 2, x: 2, y: 2 },
    ]);
    d.update(DT, s, [spawn(1, 1, 'place'), spawn(2, 1, 'place'), spawn(3, 2, 'place')]);
    frames(d, s, 2);
    expect(pose(d, 1)?.situation).toBe('merge');
    expect(pose(d, 2)?.situation).toBe('merge');
    expect(pose(d, 3)?.situation).not.toBe('merge');
  });

  it('pulls the parents together, then pops the new fruit in bigger than normal', () => {
    const d = setup();
    const before = snap([
      { id: 1, tier: 1, x: -0.3, y: 2 },
      { id: 2, tier: 1, x: 0.3, y: 2 },
    ]);
    d.update(DT, before, [spawn(1, 1, 'place'), spawn(2, 1, 'place')]);
    const after = snap([{ id: 3, tier: 2, x: 0, y: 2 }]);
    const merge: SimEvent = {
      type: 'merge',
      tick: 2,
      a: 1,
      b: 2,
      tier: 1,
      id: 3,
      x: 0,
      y: 2,
      chain: 1,
      combo: 1,
      points: 1,
    };
    d.update(DT, after, [spawn(3, 2, 'merge'), merge]);
    expect(d.ghosts).toHaveLength(2);
    expect(pose(d, 3)?.visible).toBe(false);
    let biggest = 0;
    for (let i = 0; i < 90; i++) {
      d.update(DT, after, []);
      biggest = Math.max(biggest, pose(d, 3)?.along ?? 0);
    }
    expect(d.ghosts).toHaveLength(0);
    expect(pose(d, 3)?.visible).toBe(true);
    expect(biggest).toBeGreaterThan(1.02);
    expect(pose(d, 3)?.along).toBeCloseTo(1, 1);
  });

  it('squashes the fruit under a pile a little, without any hit', () => {
    const d = setup();
    const s = snap([
      { id: 1, tier: 3, x: 0, y: 1, sleeping: true },
      { id: 2, tier: 1, x: 0, y: 1 + 0.5 + 0.32, sleeping: true },
      { id: 3, tier: 1, x: 0.05, y: 1.1 + 0.5 + 0.32, sleeping: true },
    ]);
    d.update(
      DT,
      s,
      [1, 2, 3].map((id, i) => spawn(id, i === 0 ? 3 : 1, 'place')),
    );
    frames(d, s, 120);
    const bottom = pose(d, 1);
    expect(bottom?.along).toBeLessThan(1);
    expect(bottom?.along).toBeGreaterThan(1 - feelTuning.squish.maxLoad - 0.001);
    expect(pose(d, 3)?.along).toBeCloseTo(1, 2);
  });
});

describe('long frames', () => {
  /** Largest drawn scale of a merged fruit over two seconds of frames of the given length. */
  function peak(dt: number): number {
    const d = setup();
    const s = snap([{ id: 3, tier: 2, x: 0, y: 5 }]);
    d.update(dt, s, [spawn(3, 2, 'merge')]);
    let most = 0;
    for (let t = 0; t < 2; t += dt) {
      d.update(dt, s, []);
      const p = pose(d, 3);
      if (p?.visible) most = Math.max(most, p.along, p.across);
    }
    return most;
  }

  it('never draws a freshly merged fruit bigger than at 60 fps', () => {
    const normal = peak(DT);
    for (const dt of [1 / 30, 1 / 15, 0.1, 0.2, 0.5, 1]) {
      expect(peak(dt)).toBeLessThanOrEqual(normal + 0.02);
    }
  });
});
