/** A damped spring pulling `value` toward `rest`, semi-implicit Euler. */
export interface Spring {
  value: number;
  velocity: number;
}

/** Longer frames are cut into steps of at most this: one big step overshoots far (a merged fruit drew oversized). */
const MAX_STEP = 1 / 60;
/** No frame advances the spring further than this, which also bounds the loop. */
const MAX_ADVANCE = 0.25;

export function stepSpring(
  s: Spring,
  rest: number,
  stiffness: number,
  damping: number,
  dt: number,
) {
  const total = Math.min(dt, MAX_ADVANCE);
  if (total <= 0) return;
  // The small allowance keeps a 60 fps frame with timer jitter at one step.
  const steps = Math.max(1, Math.ceil(total / MAX_STEP - 0.05));
  const h = total / steps;
  for (let i = 0; i < steps; i++) {
    s.velocity += (-stiffness * (s.value - rest) - damping * s.velocity) * h;
    s.value += s.velocity * h;
  }
}

export function settled(s: Spring, rest: number): boolean {
  return Math.abs(s.value - rest) < 0.002 && Math.abs(s.velocity) < 0.01;
}
