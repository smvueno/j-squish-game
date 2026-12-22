/** One trip on the trail after a level, in milliseconds from the moment the trail shows. */
export interface ArrivePlan {
  /** The finished level's new stars land. */
  starsAt: number;
  /** The walker leaves the finished level (null: it does not move). */
  hopAt: number | null;
  hopMs: number;
  /** Little jumps on the way: one normally, a walk of several when a new world opens. */
  hops: number;
  /** Everything has landed: what comes next may start. */
  doneAt: number;
}

/**
 * The trip after a level: stars land on the finished node, then the walker hops on to the next one.
 * About half a second normally (it repeats every level), a slower walk only when a new world opens,
 * nothing that moves with reduced motion.
 */
export function arrivePlan(o: {
  /** The walker moves on (the level was the next one, and it was cleared). */
  advanced: boolean;
  /** The level's record got better: its stars land again. */
  improved: boolean;
  /** The next level is in a new world. */
  newWorld: boolean;
  calm: boolean;
}): ArrivePlan {
  if (o.calm) return { starsAt: 0, hopAt: null, hopMs: 0, hops: 0, doneAt: 0 };
  const starsAt = 60;
  const stars = o.improved ? 240 : 0;
  if (!o.advanced) return { starsAt, hopAt: null, hopMs: 0, hops: 0, doneAt: starsAt + stars };
  const hopAt = starsAt + (o.improved ? 140 : 0);
  const hops = o.newWorld ? 4 : 1;
  const hopMs = o.newWorld ? 1500 : 300;
  return { starsAt, hopAt, hopMs, hops, doneAt: hopAt + hopMs + 40 };
}
