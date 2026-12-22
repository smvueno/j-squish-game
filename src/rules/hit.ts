import type { FruitDef } from '../content';

/** Share of a hit's speed that reaches the next fruit down. */
export const HIT_FALLOFF = 0.92;
/** Room between two fruits that still counts as resting on each other. */
const TOUCHING = 0.06;

interface Body {
  id: number;
  tier: number;
  x: number;
  y: number;
}

/**
 * How hard a hit arrives at every fruit it reaches: it starts at the two that hit (`from`) and runs
 * down through fruit they rest on, weaker at each step, until it is below `min`. Pure and
 * deterministic: fruit are walked in the order given, and a fruit keeps the strongest hit.
 */
export function carried(
  fruits: readonly Body[],
  chain: readonly FruitDef[],
  from: readonly number[],
  speed: number,
  min: number,
): Map<number, number> {
  const got = new Map<number, number>();
  const radius = (f: Body) => chain[f.tier]?.radius ?? 0;
  const queue: Body[] = [];
  for (const f of fruits) {
    if (!from.includes(f.id) || speed < min) continue;
    got.set(f.id, speed);
    queue.push(f);
  }
  // Grows while it is walked. Only downwards, so it ends.
  for (const f of queue) {
    const next = (got.get(f.id) ?? 0) * HIT_FALLOFF;
    if (next < min) continue;
    for (const g of fruits) {
      if (g.y >= f.y || (got.get(g.id) ?? 0) >= next) continue;
      if (Math.hypot(g.x - f.x, g.y - f.y) >= radius(f) + radius(g) + TOUCHING) continue;
      got.set(g.id, next);
      queue.push(g);
    }
  }
  return got;
}
