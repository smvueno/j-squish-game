/** Counts taps in a row: the count restarts when the pause between two taps is too long. */
export function createTapCounter(opts: { needed: number; gapMs: number; now: () => number }) {
  let count = 0;
  let last = -Infinity;
  return {
    /** One tap. True on the tap that completes the run (the count then starts again). */
    tap(): boolean {
      const at = opts.now();
      count = at - last > opts.gapMs ? 1 : count + 1;
      last = at;
      if (count < opts.needed) return false;
      count = 0;
      return true;
    },
  };
}
