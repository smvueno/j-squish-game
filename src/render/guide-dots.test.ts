import { describe, expect, it } from 'vitest';
import { guideDots } from './guide-dots';

/** A parabola sampled once per tick, like the sim's prediction. */
function arc(vx: number, vy: number, n: number) {
  const pts: { x: number; y: number }[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / 60;
    pts.push({ x: vx * t, y: vy * t - 4.9 * t * t * 4 });
  }
  return pts;
}

describe('guideDots', () => {
  it.each([
    [2, 5],
    [12, 8],
    [20, 3],
  ])('gaps between dots are equal (speed %s)', (vx, vy) => {
    const from = { x: 0, y: 0 };
    const path = arc(vx, vy, 90);
    const dots = guideDots(from, path, 0.3, 90, 0.3);
    expect(dots.length).toBeGreaterThan(4);
    // Gap measured along the true curve: straight chords between neighbours of a gentle arc are within 3%.
    for (let i = 1; i < dots.length; i++) {
      const a = dots[i - 1];
      const b = dots[i];
      if (!a || !b) continue;
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(0.3 * 0.8);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThanOrEqual(0.3 + 1e-9);
    }
  });

  it('is exact on a straight line, however long the path segments are', () => {
    const dots = guideDots({ x: 0, y: 0 }, [{ x: 10, y: 0 }], 0.5, 90, 0.3);
    expect(dots.length).toBe(20);
    dots.forEach((d, i) => {
      expect(d.x).toBeCloseTo(0.5 * (i + 1), 9);
    });
  });

  it('puts the first dot one step out, caps the count and fades gently to the end value', () => {
    const dots = guideDots({ x: 0, y: 0 }, [{ x: 100, y: 0 }], 0.3, 10, 0.25);
    expect(dots.length).toBe(10);
    expect(dots[0]?.x).toBeCloseTo(0.3, 9);
    expect(dots[0]?.fade).toBeGreaterThan(0.9);
    expect(dots[9]?.fade).toBeCloseTo(0.25, 9);
    for (let i = 1; i < dots.length; i++)
      expect(dots[i]?.fade ?? 0).toBeLessThan(dots[i - 1]?.fade ?? 0);
  });

  it('gives no dots for an empty path', () => {
    expect(guideDots({ x: 0, y: 0 }, [], 0.3, 90, 0.3)).toEqual([]);
  });
});
