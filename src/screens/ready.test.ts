import { describe, expect, it } from 'vitest';
import { whenReady } from './ready';

/** A hand-driven clock: frames and the safety timeout run only when the test says so. */
function setup(pending: Promise<unknown>[] = []) {
  let now = 0;
  let frames: (() => void)[] = [];
  let timeout: (() => void) | null = null;
  let opened = 0;
  whenReady(
    {
      now: () => now,
      frame: (fn) => frames.push(fn),
      timeout: (fn) => {
        timeout = fn;
      },
      pending: () => pending,
    },
    () => opened++,
  );
  return {
    async frame(ms = 16) {
      now += ms;
      const due = frames;
      frames = [];
      for (const fn of due) fn();
      await new Promise((r) => setTimeout(r, 0));
    },
    expire: () => timeout?.(),
    opened: () => opened,
  };
}

describe('the next screen is drawn before the cover opens', () => {
  it('waits for some drawn frames, then opens once', async () => {
    const s = setup();
    await s.frame();
    await s.frame();
    expect(s.opened()).toBe(0);
    for (let i = 0; i < 5; i++) await s.frame();
    expect(s.opened()).toBe(1);
    s.expire();
    expect(s.opened()).toBe(1);
  });

  it('holds the cover while frames are still slow (the screen is being built)', async () => {
    const s = setup();
    for (let i = 0; i < 6; i++) await s.frame(300);
    expect(s.opened()).toBe(0);
    await s.frame();
    await s.frame();
    expect(s.opened()).toBe(1);
  });

  it('waits for the pictures to be decoded', async () => {
    let done: () => void = () => undefined;
    const s = setup([new Promise<void>((r) => (done = r))]);
    for (let i = 0; i < 6; i++) await s.frame();
    expect(s.opened()).toBe(0);
    done();
    await s.frame();
    await s.frame();
    expect(s.opened()).toBe(1);
  });

  it('a picture that fails does not hold it, and the safety timeout opens whatever happens', async () => {
    const s = setup([Promise.reject(new Error('broken'))]);
    for (let i = 0; i < 6; i++) await s.frame();
    expect(s.opened()).toBe(1);
    const stuck = setup([new Promise(() => undefined)]);
    stuck.expire();
    expect(stuck.opened()).toBe(1);
  });
});
