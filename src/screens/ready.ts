/** What waiting for the next screen needs from the page. */
export interface ReadyHost {
  /** Milliseconds. */
  now: () => number;
  /** Runs `fn` before the next frame is drawn. */
  frame: (fn: () => void) => void;
  /** The safety net: runs `fn` after the longest wait allowed. */
  timeout: (fn: () => void) => void;
  /** What still loads for the screen just built (pictures to decode). */
  pending: () => Promise<unknown>[];
}

/** Frames drawn before the screen counts as painted: layout, the jar's refit, the game's draw. */
const FRAMES = 3;
/** A gap between frames longer than this means the page is still busy building. */
const SMOOTH_MS = 50;
/** Never held longer than this (a hidden tab draws no frames). */
export const READY_TIMEOUT_MS = 1500;

/**
 * Calls `ready` once the screen built just now is on the page: a few frames drawn, the last one
 * without a stall, and its pictures decoded. So the wipe never shows a blank or half screen.
 */
export function whenReady(h: ReadyHost, ready: () => void): void {
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    ready();
  };
  h.timeout(finish);
  let decoded = false;
  let frames = 0;
  let last = h.now();
  const tick = () => {
    if (done) return;
    const now = h.now();
    const smooth = now - last <= SMOOTH_MS;
    last = now;
    frames++;
    // The pictures are asked for after a first frame: the game loop has set its own by then.
    if (frames === 1)
      void Promise.allSettled(h.pending()).then(() => {
        decoded = true;
      });
    if (frames >= FRAMES && smooth && decoded) finish();
    else h.frame(tick);
  };
  h.frame(tick);
}

/** The page as a ReadyHost, waiting for the pictures inside `root`. */
export function pageReady(root: HTMLElement): ReadyHost {
  return {
    now: () => performance.now(),
    frame: (fn) => requestAnimationFrame(fn),
    timeout: (fn) => window.setTimeout(fn, READY_TIMEOUT_MS),
    pending: () =>
      [...root.querySelectorAll('img')].filter((i) => i.src !== '').map((i) => i.decode()),
  };
}
