import type { FeelTuning } from '../content';
import { flickVelocity, type PointerSample } from './flick';

export interface InputHandlers {
  /** Screen position in CSS pixels to world units. */
  worldX(clientX: number): number;
  worldY(clientY: number): number;
  /**
   * The held fruit should go to world x, dy above (negative: below) the drop height.
   * snap = jump there at once, no trailing.
   */
  aim(x: number, dy: number, snap: boolean): void;
  /** Release: a flick velocity in world units per second, (0, 0) for a plain drop. */
  drop(vx: number, vy: number): void;
}

export interface Input {
  /** Whether a finger is down on the jar. */
  dragging(): boolean;
  /** The flick the finger would throw right now, (0, 0) when not dragging. */
  flick(): { vx: number; vy: number };
}

const KEY_STEP = 0.3;
/** Samples kept, enough for the longest window at a fast touch rate. */
const MAX_SAMPLES = 24;

/**
 * Drag to aim, flick and let go to throw, or let go without a flick to drop. Mouse hover also aims.
 * Arrow keys move and Space or Enter drops. Only the gesture is read here; the sim gets the result.
 * Everything detaches when `signal` aborts.
 */
export function attachInput(
  target: HTMLElement,
  h: InputHandlers,
  getAim: () => number,
  throwCfg: FeelTuning['throw'],
  signal: AbortSignal,
): Input {
  let down = false;
  let samples: PointerSample[] = [];
  let startY = 0;
  const opts = { signal };

  const sample = (e: PointerEvent) => {
    samples.push({ x: h.worldX(e.clientX), y: h.worldY(e.clientY), t: e.timeStamp });
    if (samples.length > MAX_SAMPLES) samples.shift();
  };
  /** Held fruit height from the finger: the touch-down height counts as zero, as in J-FRUITS. */
  const lift = (e: PointerEvent) =>
    down ? (h.worldY(e.clientY) - startY) * throwCfg.verticalRatio : 0;
  const flick = () =>
    down ? flickVelocity(samples, performance.now(), throwCfg) : { vx: 0, vy: 0 };

  target.addEventListener(
    'pointerdown',
    (e) => {
      down = true;
      target.setPointerCapture(e.pointerId);
      samples = [];
      startY = h.worldY(e.clientY);
      sample(e);
      h.aim(h.worldX(e.clientX), 0, true);
    },
    opts,
  );
  target.addEventListener(
    'pointermove',
    (e) => {
      if (down) sample(e);
      if (down || e.pointerType === 'mouse') h.aim(h.worldX(e.clientX), lift(e), false);
    },
    opts,
  );
  target.addEventListener(
    'pointerup',
    (e) => {
      if (!down) return;
      sample(e);
      const v = flickVelocity(samples, e.timeStamp, throwCfg);
      const dy = lift(e);
      down = false;
      samples = [];
      h.aim(h.worldX(e.clientX), dy, false);
      h.drop(v.vx, v.vy);
    },
    opts,
  );
  target.addEventListener(
    'pointercancel',
    () => {
      down = false;
      samples = [];
    },
    opts,
  );
  target.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft') h.aim(getAim() - KEY_STEP, 0, true);
      else if (e.key === 'ArrowRight') h.aim(getAim() + KEY_STEP, 0, true);
      else if (e.key === ' ' || e.key === 'Enter') h.drop(0, 0);
      else return;
      e.preventDefault();
    },
    opts,
  );

  return { dragging: () => down, flick };
}
