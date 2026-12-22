import { describe, expect, it } from 'vitest';
import { createAppear, popScale } from './appear';

describe('held fruit after a throw', () => {
  it('is fully there before any throw', () => {
    expect(createAppear(0.3, 0.2).update(0.016, true)).toBe(1);
  });

  it('stays hidden for the minimum delay even if the way is clear', () => {
    const a = createAppear(0.3, 0.2);
    a.thrown();
    let t = 0;
    while (t < 0.29) {
      expect(a.update(0.01, true)).toBe(0);
      t += 0.01;
    }
  });

  it('stays hidden while the thrown fruit is still in the way, then pops in', () => {
    const a = createAppear(0.1, 0.2);
    a.thrown();
    for (let i = 0; i < 100; i++) expect(a.update(0.01, false)).toBe(0);
    const seen: number[] = [];
    for (let i = 0; i < 40; i++) seen.push(a.update(0.01, true));
    expect(Math.max(...seen)).toBeGreaterThan(1);
    expect(seen[seen.length - 1]).toBe(1);
    expect(seen.find((s) => s > 0)).toBeLessThan(1);
    expect(a.update(0.01, false)).toBe(1);
  });

  it('reset brings the held fruit back at once', () => {
    const a = createAppear(0.3, 0.2);
    a.thrown();
    a.reset();
    expect(a.update(0.01, false)).toBe(1);
  });

  it('pop curve runs 0 to 1', () => {
    expect(popScale(0)).toBe(0);
    expect(popScale(1)).toBe(1);
    expect(popScale(0.5)).toBeGreaterThan(0.5);
  });
});
