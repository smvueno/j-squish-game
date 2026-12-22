import { describe, expect, it } from 'vitest';
import { createHand } from './hand';

describe('hand (the held fruit and its aim)', () => {
  it('is open while a throw is possible', () => {
    const h = createHand(0.2);
    expect(h.update(0.016, true)).toEqual({ scale: 1, aim: true });
  });

  it('once a level is decided: no aim at once, the held fruit is put away and stays away', () => {
    const h = createHand(0.2);
    h.update(0.016, true);
    const first = h.update(0.016, false);
    expect(first.aim).toBe(false);
    expect(first.scale).toBeLessThan(1);
    expect(first.scale).toBeGreaterThan(0);
    expect(h.update(0.3, false)).toEqual({ scale: 0, aim: false });
    // Closed is final for the run, whatever the next frames say.
    expect(h.update(0.016, true)).toEqual({ scale: 0, aim: false });
    expect(h.closed()).toBe(true);
  });

  it('a new run opens it again', () => {
    const h = createHand(0.2);
    h.update(1, false);
    h.reset();
    expect(h.update(0.016, true)).toEqual({ scale: 1, aim: true });
    expect(h.closed()).toBe(false);
  });
});
