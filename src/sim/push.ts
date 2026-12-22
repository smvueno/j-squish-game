import type { Tuning } from '../content';
import { referenceWeight } from './body';
import type { Physics, Vec } from './physics';

/** What the merge push needs to know about a fruit; it writes the new velocity back to `vel`. */
export interface Pushable {
  id: number;
  body: number;
  radius: number;
  weight: number;
  x: number;
  y: number;
  vel: Vec;
}

/** The merge shockwave: fruits near (x, y) get an outward kick that fades with the gap. */
export function pushNeighbours(
  t: Tuning,
  physics: Physics,
  fruits: Iterable<Pushable>,
  at: { x: number; y: number; radius: number; skip: number | null },
) {
  const { neighbourImpulse, neighbourRange } = t.merge;
  const ref = referenceWeight(t);
  for (const f of fruits) {
    if (f.id === at.skip) continue;
    const dx = f.x - at.x;
    const dy = f.y - at.y;
    const dist = Math.hypot(dx, dy);
    const gap = dist - at.radius - f.radius;
    if (gap >= neighbourRange || dist === 0) continue;
    // The push is an impulse: the speed it gives is the reference fruit's, divided by this fruit's weight.
    const kick =
      (neighbourImpulse * (ref / f.weight) * (1 - Math.max(0, gap) / neighbourRange)) / dist;
    const v = physics.velocity(f.body);
    f.vel = { x: v.x + dx * kick, y: v.y + dy * kick };
    physics.setVelocity(f.body, f.vel);
  }
}
