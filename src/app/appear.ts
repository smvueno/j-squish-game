/** Overshooting ease: 0 to 1 with a small bounce past 1. */
export function popScale(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export interface Appear {
  /** A fruit was just thrown: the next held fruit hides. */
  thrown(): void;
  /**
   * Advance by dt seconds. `clear` says the thrown fruit has moved far enough away that the two
   * would not overlap. Returns the held fruit's scale: 0 hidden, popping in, then 1.
   */
  update(dt: number, clear: boolean): number;
  /** New run: the held fruit is simply there. */
  reset(): void;
}

/**
 * The held fruit after a throw: hidden until the minimum delay has passed and the thrown fruit is
 * clear of it, then a quick pop-in. The two never overlap.
 */
export function createAppear(minDelay: number, popSeconds: number): Appear {
  let since = Infinity;
  let shownAt: number | null = null;
  return {
    reset() {
      since = Infinity;
      shownAt = null;
    },
    thrown() {
      since = 0;
      shownAt = null;
    },
    update(dt, clear) {
      if (since === Infinity) return 1;
      since += dt;
      if (shownAt === null && since >= minDelay && clear) shownAt = since;
      if (shownAt === null) return 0;
      const t = (since - shownAt) / Math.max(popSeconds, 1e-6);
      if (t >= 1) {
        since = Infinity;
        return 1;
      }
      return popScale(t);
    },
  };
}
