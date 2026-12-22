import { describe, expect, it } from 'vitest';
import { createOverlayStack, OVERLAY_BASE, type OverlayItem } from './overlays';

const item = (name: string, log: string[], back = true) => {
  const s = { name, covered: false, z: 0 };
  const it: OverlayItem = {
    cover: (c) => {
      s.covered = c;
    },
    depth: (z) => {
      s.z = z;
    },
    ...(back ? { back: () => log.push(`back ${name}`) } : {}),
  };
  return { it, s };
};

describe('overlay stack', () => {
  it('settings opened from pause draws on top, pause is covered, closing returns to pause', () => {
    const stack = createOverlayStack();
    const log: string[] = [];
    const pause = item('pause', log);
    const settings = item('settings', log);
    stack.open(pause.it);
    stack.open(settings.it);
    expect(settings.s.z).toBeGreaterThan(pause.s.z);
    expect(pause.s.covered).toBe(true);
    expect(settings.s.covered).toBe(false);
    stack.close(settings.it);
    expect(pause.s.covered).toBe(false);
    expect(stack.top()).toBe(pause.it);
  });

  it('every pair of overlays: the newest is the only one uncovered and on top', () => {
    const names = ['pause', 'settings', 'tuning', 'privacy', 'card', 'result'];
    for (const a of names)
      for (const b of names) {
        if (a === b) continue;
        const stack = createOverlayStack();
        const x = item(a, []);
        const y = item(b, []);
        stack.open(x.it);
        stack.open(y.it);
        expect(y.s.z, `${b} over ${a}`).toBe(OVERLAY_BASE + 1);
        expect([x.s.covered, y.s.covered]).toEqual([true, false]);
      }
  });

  it('back closes one step at a time; reopening moves an item to the top', () => {
    const stack = createOverlayStack();
    const log: string[] = [];
    const a = item('pause', log);
    const b = item('settings', log);
    const c = item('privacy', log);
    stack.open(a.it);
    stack.open(b.it);
    stack.open(c.it);
    expect(stack.back()).toBe(true);
    expect(log).toEqual(['back privacy']);
    stack.open(a.it);
    expect(stack.top()).toBe(a.it);
    expect([b.s.covered, c.s.covered, a.s.covered]).toEqual([true, true, false]);
    const none = createOverlayStack();
    none.open(item('result', log, false).it);
    expect(none.back()).toBe(false);
  });
});
