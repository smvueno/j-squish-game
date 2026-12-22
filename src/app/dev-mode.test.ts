import { describe, expect, it } from 'vitest';
import { createTapCounter } from './dev-mode';

describe('tap counter', () => {
  it('fires on the tenth tap in a row, then starts again', () => {
    let t = 0;
    const c = createTapCounter({ needed: 10, gapMs: 1500, now: () => t });
    const taps = (n: number) => Array.from({ length: n }, () => ((t += 200), c.tap()));
    expect(taps(9).some(Boolean)).toBe(false);
    expect(taps(1)[0]).toBe(true);
    expect(taps(9).some(Boolean)).toBe(false);
    expect(taps(1)[0]).toBe(true);
  });

  it('a long pause starts the count over', () => {
    let t = 0;
    const c = createTapCounter({ needed: 3, gapMs: 1000, now: () => t });
    c.tap();
    t += 200;
    c.tap();
    t += 5000;
    expect(c.tap()).toBe(false);
    t += 200;
    expect(c.tap()).toBe(false);
    t += 200;
    expect(c.tap()).toBe(true);
  });
});
