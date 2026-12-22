/** A number that rolls up to its target instead of jumping. */
export function createRoller(catchUpSeconds: number) {
  let shown = 0;
  let target = 0;
  return {
    set(value: number) {
      target = value;
    },
    /** Jump without rolling (new game). */
    reset(value: number) {
      shown = value;
      target = value;
    },
    update(dt: number) {
      const gap = target - shown;
      if (Math.abs(gap) < 0.5) {
        shown = target;
        return;
      }
      // Closes 98% of the gap in catchUpSeconds, and always moves at least one point a frame.
      const step = gap * (1 - Math.exp((-4 * dt) / catchUpSeconds));
      shown += Math.abs(step) < 1 ? Math.sign(gap) : step;
      if ((target - shown) * gap <= 0) shown = target;
    },
    /** The whole number to draw. */
    get value() {
      return Math.round(shown);
    },
  };
}
