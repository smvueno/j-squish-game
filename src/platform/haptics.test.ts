import { describe, expect, it } from 'vitest';
import { createWebHaptics } from './index';

describe('web haptics', () => {
  it('passes the pattern to navigator.vibrate', () => {
    const calls: number[][] = [];
    const h = createWebHaptics({
      vibrate: (p) => {
        calls.push(p);
        return true;
      },
    });
    expect(h.available).toBe(true);
    h.pulse([20, 40, 20]);
    expect(calls).toEqual([[20, 40, 20]]);
  });

  it('is a quiet no-op where vibrate does not exist', () => {
    const h = createWebHaptics({});
    expect(h.available).toBe(false);
    expect(() => {
      h.pulse([10]);
    }).not.toThrow();
    expect(createWebHaptics(undefined).available).toBe(false);
  });

  it('stops after vibrate throws, without throwing itself', () => {
    let calls = 0;
    const h = createWebHaptics({
      vibrate: () => {
        calls++;
        throw new Error('blocked');
      },
    });
    h.pulse([10]);
    h.pulse([10]);
    expect(calls).toBe(1);
    expect(h.available).toBe(false);
  });
});
