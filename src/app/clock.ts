import { TICK_SECONDS } from '../sim';

/** The longest stretch of real time one frame may account for. A tab that was in the background does not replay it. */
export const MAX_FRAME_SECONDS = 0.1;

export interface Clock {
  /** Add real elapsed seconds. Returns how many sim ticks to run, and how far past the last tick we are (0 to 1). */
  advance(seconds: number): { steps: number; alpha: number };
  /** Forget elapsed time, e.g. after a pause. */
  reset(): void;
}

/** Fixed 60 Hz stepping from variable frame times. */
export function createClock(): Clock {
  let rest = 0;
  return {
    advance(seconds) {
      rest += Math.min(Math.max(seconds, 0), MAX_FRAME_SECONDS);
      const steps = Math.floor(rest / TICK_SECONDS);
      rest -= steps * TICK_SECONDS;
      return { steps, alpha: rest / TICK_SECONDS };
    },
    reset() {
      rest = 0;
    },
  };
}
