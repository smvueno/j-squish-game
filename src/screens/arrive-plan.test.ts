import { describe, expect, it } from 'vitest';
import { arrivePlan } from './arrive-plan';

const base = { advanced: true, improved: true, newWorld: false, calm: false };

describe('trail trip after a level', () => {
  it('stars land first, then the walker hops on; short enough to repeat every level', () => {
    const p = arrivePlan(base);
    expect(p.hopAt ?? 0).toBeGreaterThan(p.starsAt);
    expect(p.hops).toBe(1);
    expect(p.doneAt).toBeLessThanOrEqual(700);
  });

  it('a new world gets the slower walk', () => {
    const p = arrivePlan({ ...base, newWorld: true });
    expect(p.hops).toBeGreaterThan(1);
    expect(p.doneAt).toBeGreaterThan(arrivePlan(base).doneAt * 2);
  });

  it('a replayed level does not move the walker', () => {
    expect(arrivePlan({ ...base, advanced: false }).hopAt).toBeNull();
  });

  it('reduced motion: nothing moves, it is done at once', () => {
    expect(arrivePlan({ ...base, calm: true })).toMatchObject({ hopAt: null, doneAt: 0 });
  });
});
