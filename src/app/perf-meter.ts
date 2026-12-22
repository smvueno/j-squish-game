/** The numbers behind the developer performance readout: frame rate, frame time and physics step time. */

/** The "lowest fps" looks this many seconds back. */
const LOW_SECONDS = 3;

export interface PerfSample {
  fps: number;
  /** Rate of the slowest single frame of the last few seconds. */
  lowFps: number;
  frameMs: number;
  /** Average physics step, or null when none ran. */
  stepMs: number | null;
}

export function createPerfMeter(everySeconds: number) {
  let frames = 0;
  let time = 0;
  let worst = 0;
  let steps = 0;
  let stepTime = 0;
  /** Worst frame of each finished window, newest last. */
  const past: number[] = [];
  const keep = Math.ceil(LOW_SECONDS / everySeconds);

  function reset() {
    frames = time = worst = steps = stepTime = 0;
    past.length = 0;
  }

  return {
    reset,
    step(ms: number) {
      steps++;
      stepTime += ms;
    },
    /** One frame of `dt` seconds. Returns new numbers once per window, otherwise null. */
    frame(dt: number): PerfSample | null {
      if (dt <= 0) return null;
      frames++;
      time += dt;
      worst = Math.max(worst, dt);
      if (time < everySeconds) return null;
      past.push(worst);
      if (past.length > keep) past.shift();
      const sample = {
        fps: frames / time,
        lowFps: 1 / Math.max(...past),
        frameMs: (time / frames) * 1000,
        stepMs: steps > 0 ? stepTime / steps : null,
      };
      frames = time = worst = steps = stepTime = 0;
      return sample;
    },
  };
}
