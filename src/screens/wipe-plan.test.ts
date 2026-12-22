import { describe, expect, it } from 'vitest';
import { arrivePlan } from './arrive-plan';
import { GROW_EASE, wipeCircle, wipePlan } from './wipe-plan';

describe('screen transition timing', () => {
  const p = wipePlan(1);

  it('is slow enough to read', () => {
    expect(p.growMs).toBeGreaterThanOrEqual(900);
  });

  it('keeps the whole Next level hop under two seconds', () => {
    const trip = arrivePlan({ advanced: true, improved: true, newWorld: false, calm: false });
    // The trip runs while the circle shows the trail, then a second wipe into the jar.
    const hop = Math.max(p.growMs, trip.doneAt) + p.growMs;
    expect(hop).toBeLessThan(2000);
  });

  it('follows the speed slider', () => {
    expect(wipePlan(2).growMs).toBe(Math.round(p.growMs / 2));
    expect(wipePlan(0).growMs).toBe(p.growMs);
  });
});

describe('screen transition circle', () => {
  it('starts slowly and speeds up', () => {
    const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = GROW_EASE.match(/[\d.]+/g)?.map(Number) ?? [];
    expect(y1).toBeLessThan(x1);
    expect(y2).toBeLessThan(x2);
  });

  it('clips at the tap when the picture is taller than the window (address bar)', () => {
    const picture = { width: 400, height: 900, left: 0, top: 100, unit: 1 };
    const c = wipeCircle(100, 350, 400, 800, picture);
    expect(c.at).toBe('25.000% 50.000%');
    expect(c.radius).toBeGreaterThan(Math.hypot(300, 450));
  });

  it('gives the same clip whatever units the picture is measured in', () => {
    const one = wipeCircle(90, 200, 320, 568, {
      width: 320,
      height: 568,
      left: 0,
      top: 0,
      unit: 1,
    });
    const two = wipeCircle(90, 200, 320, 568, {
      width: 640,
      height: 1136,
      left: 0,
      top: 0,
      unit: 2,
    });
    expect(two).toEqual(one);
  });
});
