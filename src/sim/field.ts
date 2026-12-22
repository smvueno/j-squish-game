import type { Physics, Vec } from './physics';
import type { FieldBody, ForceField } from './types';

/** What the field step needs of a fruit; it writes the new velocity back to `vel`. */
export interface Fieldable {
  id: number;
  tier: number;
  body: number;
  collider: number;
  radius: number;
  weight: number;
  x: number;
  y: number;
  vel: Vec;
  /** Hits left on the block round it; 0 = free. */
  trapped: number;
  gravity: number;
  /** Tick until which the fruit is left out of the game-over check. */
  graceUntil: number;
  /** Passes through other fruits (set by a field's `ghost`). */
  ghost: boolean;
}

interface Running {
  field: ForceField;
  age: number;
}

/** The force fields that are on: each tick they kick fruits, then age; spent ones drop out. */
export function createFields() {
  let on: Running[] = [];
  return {
    add(field: ForceField) {
      if (field.ticks > 0) on.push({ field, age: 0 });
    },
    /** For the state hash: how many are on and how old each is. */
    state: (): number[] => on.flatMap((r) => [r.age, r.field.ticks]),
    /**
     * Apply every field once to every fruit, from the state before this tick: who is a ghost, who
     * is popped (their ids are returned for the sim to take out), then the kicks.
     */
    step(
      physics: Physics,
      fruits: readonly Fieldable[],
      reference: number,
      tick: number,
      ceiling: number,
      halfWidth: number,
    ): number[] {
      const anyGhost = fruits.some((f) => f.ghost);
      if (on.length === 0 && !anyGhost) return [];
      const all: FieldBody[] = fruits.map((f) => ({
        id: f.id,
        tier: f.tier,
        x: f.x,
        y: f.y,
        vx: f.vel.x,
        vy: f.vel.y,
        radius: f.radius,
        heft: f.weight / reference,
        trapped: f.trapped > 0,
        gravity: f.gravity,
        ceiling,
        halfWidth,
        ghost: f.ghost,
      }));
      // Ghosts first: a fruit no field holds as a ghost any more collides again in this tick's step.
      all.forEach((b, i) => {
        const f = fruits[i];
        if (!f) return;
        const want = on.some((r) => r.field.ghost?.(b, all, r.age) === true);
        if (want !== f.ghost) {
          f.ghost = want;
          physics.setGhost(f.collider, want);
        }
        b.ghost = want;
      });
      const popped: number[] = [];
      all.forEach((b) => {
        if (on.some((r) => r.field.pop?.(b, r.age) === true)) popped.push(b.id);
      });
      const dv = all.map(() => ({ x: 0, y: 0 }));
      for (const r of on) {
        all.forEach((b, i) => {
          const k = r.field.kick(b, all, r.age);
          const d = dv[i];
          const f = fruits[i];
          if (k && d && f) {
            d.x += k.x;
            d.y += k.y;
            if (r.field.grace) f.graceUntil = Math.max(f.graceUntil, tick + r.field.grace);
          }
        });
        r.age++;
      }
      fruits.forEach((f, i) => {
        const d = dv[i];
        if (!d || (d.x === 0 && d.y === 0)) return;
        const v = physics.velocity(f.body);
        f.vel = { x: v.x + d.x, y: v.y + d.y };
        physics.setVelocity(f.body, f.vel);
      });
      on = on.filter((r) => r.age < r.field.ticks);
      return popped;
    },
  };
}
