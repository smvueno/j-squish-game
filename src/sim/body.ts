import type { FruitDef, Tuning } from '../content';

/** What the physics needs to build one fruit, from its chain data and the weight tuning. */
export interface BodySpec {
  /** Effective weight: chain weight to the power of tuning.weight.spread, capped. 1 = blueberry. */
  weight: number;
  mass: number;
  gravityScale: number;
  /** Linear damping (air drag). */
  damping: number;
}

function cap(t: Tuning, w: number): number {
  return Math.min(t.weight.maxWeight, Math.max(1, w));
}

/** Weight that gets the plain merge push and the plain impact strength. */
export function referenceWeight(t: Tuning): number {
  return cap(t, t.weight.reference ** t.weight.spread);
}

/**
 * Mass, gravity and drag of a fruit. Mass is the blueberry's area times the material density, times
 * the fruit's effective weight, so the chain data (not the area) decides how heavy each fruit is.
 * The gravity and drag differences shrink to nothing as tuning.weight.float goes to 0.
 */
export function bodyFor(chain: readonly FruitDef[], t: Tuning, tier: number): BodySpec {
  const def = chain[tier];
  const first = chain[0];
  if (!def || !first) throw new Error(`No fruit at tier ${String(tier)}`);
  const weight = cap(t, def.weight ** t.weight.spread);
  const blueberryMass = t.material.density * Math.PI * first.radius * first.radius;
  const f = t.weight.float;
  return {
    weight,
    mass: blueberryMass * weight,
    gravityScale: Math.max(0.1, 1 + (def.gravityScale - 1) * f),
    damping: t.material.linearDamping * Math.max(0, 1 + (def.airDrag - 1) * f),
  };
}
