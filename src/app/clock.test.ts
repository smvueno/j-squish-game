import { describe, expect, it } from 'vitest';
import { TICK_SECONDS } from '../sim';
import { createClock, MAX_FRAME_SECONDS } from './clock';

describe('clock', () => {
  it('runs one tick per 1/60 s and carries the remainder', () => {
    const c = createClock();
    expect(c.advance(TICK_SECONDS * 0.5)).toEqual({ steps: 0, alpha: 0.5 });
    const next = c.advance(TICK_SECONDS * 0.75);
    expect(next.steps).toBe(1);
    expect(next.alpha).toBeCloseTo(0.25, 9);
  });

  it('runs two ticks on a 30 fps frame', () => {
    expect(createClock().advance(1 / 30).steps).toBe(2);
  });

  it('does not replay a long pause: a minute away is at most one capped frame', () => {
    const c = createClock();
    const { steps } = c.advance(60);
    expect(steps).toBe(Math.floor(MAX_FRAME_SECONDS / TICK_SECONDS));
    expect(c.advance(0).steps).toBe(0);
  });

  it('ignores negative time from a clock that went back', () => {
    expect(createClock().advance(-5)).toEqual({ steps: 0, alpha: 0 });
  });

  it('forgets the remainder on reset', () => {
    const c = createClock();
    c.advance(TICK_SECONDS * 0.9);
    c.reset();
    expect(c.advance(0).alpha).toBe(0);
  });
});
