import type { EffectsTuning } from '../content';

export interface Combo {
  /** The running combo's multiplier, 0 when none. */
  readonly count: number;
  /** 1 right after a step, falls to 0. Drives the counter's pulse. */
  readonly pulse: number;
  /** 0 to 1: the counter fades in once the chain is long enough, and out when it ends. */
  readonly shown: number;
  /** Effect strength multiplier for the current step. */
  readonly boost: number;
  /** A merge at (x, y) with the sim's combo: what its points were multiplied by. */
  merge(combo: number, x: number, y: number): void;
  /** Returns the finished chain's length on the frame it ends, else 0. `at` is where it ended. */
  update(dt: number): number;
  readonly at: { x: number; y: number };
}

/** Counts merges that cascade. The sim decides what a chain is; this times when it is over. */
export function createCombo(t: EffectsTuning['combo']): Combo {
  let count = 0;
  let quiet = 0;
  let pulse = 0;
  let shown = 0;
  const at = { x: 0, y: 0 };
  return {
    get count() {
      return count;
    },
    get pulse() {
      return pulse;
    },
    get shown() {
      return shown;
    },
    get boost() {
      return Math.min(t.maxBoost, 1 + t.perStep * Math.max(0, count - 1));
    },
    at,
    merge(combo, x, y) {
      count = Math.max(1, combo);
      quiet = 0;
      at.x = x;
      at.y = y;
      if (count >= t.show) pulse = 1;
    },
    update(dt) {
      pulse = Math.max(0, pulse - dt * 4);
      const want = count >= t.show ? 1 : 0;
      shown += (want - shown) * Math.min(1, dt * 10);
      if (count === 0) return 0;
      quiet += dt;
      if (quiet < t.endSeconds) return 0;
      const ended = count;
      count = 0;
      return ended;
    },
  };
}
