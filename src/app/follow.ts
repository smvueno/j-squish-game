/** Longest slice the spring is stepped with, so a long frame cannot blow it up. */
const MAX_STEP = 1 / 120;

/**
 * A point that chases a target on a damped spring, in two dimensions. The held fruit uses it, so it
 * trails the finger a little and swings into place; that lag is what makes a flick feel thrown.
 */
export interface Follower {
  readonly x: number;
  readonly y: number;
  target(x: number, y: number): void;
  /** Jump to (x, y) and aim there, with no speed. */
  snap(x: number, y: number): void;
  update(dt: number): void;
  /** Change the spring while it runs; the fruit keeps its position and speed. */
  tune(stiffness: number, damping: number): void;
}

export function createFollower(initialStiffness: number, initialDamping: number): Follower {
  let stiffness = initialStiffness;
  let damping = initialDamping;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let gx = 0;
  let gy = 0;
  return {
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    target(tx, ty) {
      gx = tx;
      gy = ty;
    },
    tune(k, c) {
      stiffness = k;
      damping = c;
    },
    snap(sx, sy) {
      x = gx = sx;
      y = gy = sy;
      vx = vy = 0;
    },
    update(dt) {
      let left = Math.min(dt, 0.25);
      while (left > 0) {
        const h = Math.min(left, MAX_STEP);
        vx += (stiffness * (gx - x) - damping * vx) * h;
        vy += (stiffness * (gy - y) - damping * vy) * h;
        x += vx * h;
        y += vy * h;
        left -= h;
      }
    },
  };
}
