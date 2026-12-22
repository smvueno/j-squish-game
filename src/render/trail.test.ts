import { describe, expect, it } from 'vitest';
import { feelTuning } from '../content';
import { brightness, createTrail } from './trail';

const cfg = feelTuning.trail;

const base = { x: 0, y: 0, radius: 0.3, color: 0xff0000, speed: 10 };

describe('trail', () => {
  it('leaves points behind a fast fruit, in the fruit colour', () => {
    const t = createTrail({ ...cfg, capacity: 32 });
    t.follow({ ...base, x: 0 });
    t.follow({ ...base, x: 0.2 });
    expect(t.count).toBeGreaterThan(0);
    expect(t.color[0]).toBe(0xff0000);
  });

  it('leaves nothing behind a fruit that is resting or slow', () => {
    const t = createTrail({ ...cfg, capacity: 32 });
    for (let i = 0; i < 20; i++) t.follow({ ...base, speed: 0.5 });
    expect(t.count).toBe(0);
  });

  it('points shrink and fade, then are gone', () => {
    const t = createTrail({ ...cfg, capacity: 32 });
    t.follow(base);
    const first = { size: t.size[0] ?? 0, alpha: t.alpha[0] ?? 0 };
    t.update(0.1);
    expect(t.alpha[0]).toBeLessThan(first.alpha);
    expect(t.size[0]).toBeLessThan(first.size);
    t.update(2);
    expect(t.count).toBe(0);
  });

  it('never grows past its pool; the oldest point is reused', () => {
    const t = createTrail({ ...cfg, capacity: 8 });
    for (let i = 0; i < 200; i++) t.follow({ ...base, x: i });
    expect(t.count).toBeLessThanOrEqual(8);
    expect(t.x.length).toBe(8);
  });

  it('is faint, and a light fruit gets no stronger a trail than a dark one', () => {
    const peak = (color: number) => {
      const t = createTrail({ ...cfg, capacity: 8 });
      t.follow({ ...base, color, speed: 30 });
      return (t.alpha[0] ?? 0) * Math.max(0.05, brightness(color) - 0.02);
    };
    const lemon = peak(0xf2d13a);
    const blueberry = peak(0x4a5bd4);
    expect(lemon / blueberry).toBeLessThan(2.2);
    expect(blueberry / lemon).toBeLessThan(2.2);
    const t = createTrail({ ...cfg, capacity: 8 });
    t.follow({ ...base, color: 0x4a5bd4, speed: 30 });
    expect(t.alpha[0]).toBeLessThanOrEqual(0.45);
  });

  it('a big fruit leaves no wider a trail than the cap', () => {
    const t = createTrail({ ...cfg, capacity: 8 });
    t.follow({ ...base, radius: 2, speed: 30 });
    expect(t.size[0]).toBeLessThanOrEqual(cfg.maxSize);
    const small = createTrail({ ...cfg, capacity: 8 });
    small.follow({ ...base, radius: 0.24, speed: 30 });
    expect(small.size[0]).toBeGreaterThan(0);
  });
});
