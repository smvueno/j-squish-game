/**
 * The fruit that walks around the current level. Its walk runs on one clock that never resets, so
 * it keeps going when the trail redraws on scroll and when a node comes back into view.
 */

/** One lap around the node, in milliseconds (the CSS animation uses the same). */
export const LAP_MS = 11000;
/** One waddle step of the picture. */
export const WADDLE_MS = 550;
/** The pulse of the ring under the fruit. */
export const PULSE_MS = 1400;

/** The animation delay that puts an animation of `period` at the phase of the shared clock. */
export function clockDelay(now: number, period: number): string {
  return `${String(-(now % period))}ms`;
}

/** What to do with a node's walker when the node is painted again. A walker that exists is never rebuilt. */
export function walkerStep(has: boolean, current: boolean): 'keep' | 'add' | 'remove' | 'none' {
  if (current) return has ? 'keep' : 'add';
  return has ? 'remove' : 'none';
}
