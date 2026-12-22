/** How long the screen transition's circle takes to grow, in milliseconds, at speed 1. */
const GROW_MS = 900;

/** Slow at the finger, then faster and faster. */
export const GROW_EASE = 'cubic-bezier(0.55, 0.05, 0.85, 0.55)';

/** How far past the farthest corner the circle ends, so its soft edge has left the screen. */
const PAST = 32;

/** The growth at a chosen speed (the developer menu's "Transition speed"; above 1 is faster). */
export function wipePlan(speed: number): { growMs: number } {
  const s = speed > 0 ? speed : 1;
  return { growMs: Math.round(GROW_MS / s) };
}

/** A view transition's picture of the page, as its computed styles give it. */
export interface Picture {
  width: number;
  height: number;
  /** Where the window's top left corner is in it (a phone's address bar makes the picture bigger). */
  left: number;
  top: number;
  /** Its units per screen pixel. */
  unit: number;
}

/**
 * The full-grown circle from a tap at screen (x, y) in a window of w by h: its radius in screen
 * pixels, and the same circle as the parts of a clip-path on the picture, in percent.
 */
export function wipeCircle(x: number, y: number, w: number, h: number, p: Picture) {
  const radius = Math.hypot(Math.max(x, w - x), Math.max(y, h - y)) + PAST;
  const percent = (n: number, of: number) => `${((n / of) * 100).toFixed(3)}%`;
  return {
    radius,
    at: `${percent(p.left + x * p.unit, p.width)} ${percent(p.top + y * p.unit, p.height)}`,
    // A clip circle's percent is of the box's diagonal over root two.
    clipRadius: percent(radius * p.unit, Math.hypot(p.width, p.height) / Math.SQRT2),
  };
}
