import type { FeelTuning } from '../content';

/** One finger position: world units, time in milliseconds. */
export interface PointerSample {
  x: number;
  y: number;
  t: number;
}

/** Shortest stretch of finger movement that gives a speed worth reading, in milliseconds. */
const MIN_SPAN_MS = 8;

/**
 * The launch velocity of a flick, in world units per second, y up. Only finger movement within
 * `windowMs` before `now` counts, so a finger that slowed down or stopped before release drops
 * the fruit instead of throwing it. Below `minSpeed` it is a plain drop (0, 0).
 * The sim limits the result again; this only reads the gesture.
 */
export function flickVelocity(
  samples: readonly PointerSample[],
  now: number,
  cfg: FeelTuning['throw'],
): { vx: number; vy: number } {
  const recent = samples.filter((s) => s.t >= now - cfg.windowMs);
  const first = recent[0];
  const last = recent[recent.length - 1];
  if (!first || !last || last.t - first.t < MIN_SPAN_MS) return { vx: 0, vy: 0 };
  const seconds = (last.t - first.t) / 1000;
  const vx = ((last.x - first.x) / seconds) * cfg.gain;
  const vy = ((last.y - first.y) / seconds) * cfg.gain;
  if (Math.hypot(vx, vy) < cfg.minSpeed) return { vx: 0, vy: 0 };
  return { vx, vy };
}
