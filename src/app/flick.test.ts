import { describe, expect, it } from 'vitest';
import { feelTuning } from '../content';
import { createFollower } from './follow';
import { flickVelocity, type PointerSample } from './flick';

const cfg = feelTuning.throw;

/** A finger moving at (vx, vy) world units per second, sampled every 16 ms up to `end`. */
function swipe(vx: number, vy: number, from: number, end: number): PointerSample[] {
  const out: PointerSample[] = [];
  for (let t = from; t <= end; t += 16) out.push({ x: (vx * t) / 1000, y: (vy * t) / 1000, t });
  return out;
}

describe('flickVelocity', () => {
  it('turns finger speed into launch speed with the gain', () => {
    const v = flickVelocity(swipe(10, 5, 0, 200), 200, cfg);
    expect(v.vx).toBeCloseTo(10 * cfg.gain, 1);
    expect(v.vy).toBeCloseTo(5 * cfg.gain, 1);
  });

  it('is a plain drop when the finger did not move, or only crept', () => {
    expect(flickVelocity([], 0, cfg)).toEqual({ vx: 0, vy: 0 });
    expect(flickVelocity([{ x: 1, y: 1, t: 0 }], 10, cfg)).toEqual({ vx: 0, vy: 0 });
    expect(flickVelocity(swipe(1, 0, 0, 200), 200, cfg)).toEqual({ vx: 0, vy: 0 });
  });

  it('ignores movement from before the window: a finger that stopped before release drops', () => {
    const samples = swipe(15, 0, 0, 200);
    expect(flickVelocity(samples, 200 + cfg.windowMs + 50, cfg)).toEqual({ vx: 0, vy: 0 });
  });

  it('reads only the end of a swipe, so a slow start then a flick is a flick', () => {
    const slow = swipe(1, 0, 0, 300);
    const fast = swipe(20, 0, 316, 400).map((s) => ({ ...s, x: 0.3 + (s.x - 6.3) }));
    const v = flickVelocity([...slow, ...fast], 400, cfg);
    expect(v.vx).toBeGreaterThan(10);
  });
});

describe('follower', () => {
  it('trails behind the target, then settles on it', () => {
    const f = createFollower(cfg.followStiffness, cfg.followDamping);
    f.snap(0, 0);
    f.target(3, -2);
    f.update(1 / 60);
    expect(f.x).toBeGreaterThan(0);
    expect(f.x).toBeLessThan(2);
    expect(f.y).toBeLessThan(0);
    for (let i = 0; i < 180; i++) f.update(1 / 60);
    expect(f.x).toBeCloseTo(3, 2);
    expect(f.y).toBeCloseTo(-2, 2);
  });

  it('snap puts it on the spot at once and aims there, with no speed', () => {
    const f = createFollower(cfg.followStiffness, cfg.followDamping);
    f.target(5, 5);
    f.update(0.1);
    f.snap(-2, 1);
    expect(f.x).toBe(-2);
    expect(f.y).toBe(1);
    for (let i = 0; i < 60; i++) f.update(1 / 60);
    expect(f.x).toBeCloseTo(-2, 5);
    expect(f.y).toBeCloseTo(1, 5);
  });

  it('survives a long frame without blowing up', () => {
    const f = createFollower(cfg.followStiffness, cfg.followDamping);
    f.target(3, 3);
    f.update(2);
    expect(Math.abs(f.x)).toBeLessThan(10);
  });

  it('can be retuned while moving: a softer spring is slower to arrive', () => {
    const run = (k: number, c: number) => {
      const f = createFollower(cfg.followStiffness, cfg.followDamping);
      f.tune(k, c);
      f.target(2, 0);
      for (let i = 0; i < 12; i++) f.update(1 / 60);
      return f.x;
    };
    expect(run(cfg.followStiffness / 4, cfg.followDamping / 2)).toBeLessThan(
      run(cfg.followStiffness, cfg.followDamping),
    );
  });
});
