import type { Sim } from '../sim';
import {
  NO_SETTINGS,
  powerupData,
  tuneOf,
  type Aim,
  type PowerSettings,
  type PowerupId,
} from './data';
import { blast, gather, magnet, magnetPairs, ripple } from './forces';

/** Where a power-up is used: a spot in the jar (world units) or a fruit. */
export type Target = { kind: 'spot'; x: number; y: number } | { kind: 'fruit'; id: number };

type Apply = (sim: Sim, target: Target | null, topTier: number, settings: PowerSettings) => boolean;

const spot =
  (
    make: (x: number, y: number, settings: PowerSettings) => Parameters<Sim['addField']>[0],
  ): Apply =>
  (sim, target, _top, settings) => {
    if (target?.kind !== 'spot') return false;
    sim.addField(make(target.x, target.y, settings));
    return true;
  };

/** One plugin per power-up: what it does to the sim. */
const effects: Record<PowerupId, Apply> = {
  radish: spot(blast),
  cabbage(sim, target, _top, settings) {
    if (target?.kind !== 'fruit') return false;
    const fruits = sim.snapshot().fruits;
    const anchor = fruits.find((f) => f.id === target.id);
    if (!anchor || anchor.trapped) return false;
    // Trapped fruits cannot merge, so they stay where they are.
    const others = fruits
      .filter((f) => f.tier === anchor.tier && f.id !== anchor.id && !f.trapped)
      .map((f) => f.id)
      .sort((a, b) => a - b);
    // Nothing else of this kind: say no and keep the power-up.
    if (others.length === 0) return false;
    sim.addField(gather(anchor, others, settings));
    return true;
  },
  pea: (sim, target) => target?.kind === 'fruit' && sim.remove(target.id),
  tomato(sim, target, _top, settings) {
    if (target?.kind !== 'spot') return false;
    // Nothing to pull together in the area: say no and keep the power-up.
    if (magnetPairs(sim.snapshot().fruits, target, settings).length === 0) return false;
    sim.addField(magnet(target.x, target.y, settings));
    return true;
  },
  onion(sim, target, _top, settings) {
    if (target?.kind !== 'spot') return false;
    const small = smallFruits(sim.snapshot().fruits, settings);
    // No small fruit in the jar: say no and keep the power-up.
    if (small.length === 0) return false;
    const reach = Math.max(...small.map((f) => Math.hypot(f.x - target.x, f.y - target.y) + 1));
    sim.addField(ripple(target.x, target.y, reach, settings));
    return true;
  },
  potato(sim, target, topTier) {
    if (target?.kind !== 'fruit') return false;
    const f = sim.snapshot().fruits.find((q) => q.id === target.id);
    // A trapped fruit cannot grow before it is free: say no and keep the power-up.
    if (!f || f.tier >= topTier || f.trapped) return false;
    return sim.grow(f.id);
  },
};

/** The fruits the onion pops: every fruit of the smallest kinds (how many kinds is in the data). */
export function smallFruits<T extends { tier: number }>(
  fruits: readonly T[],
  settings?: PowerSettings,
): T[] {
  const kinds = tuneOf('onion', 'smallKinds', settings);
  return fruits.filter((f) => f.tier < kinds);
}

/** The fruits the cabbage gathers when its target is `id`: the same kind, not trapped (the target first). */
export function sameKind<T extends { id: number; tier: number; trapped?: number }>(
  fruits: readonly T[],
  id: number,
): T[] {
  const anchor = fruits.find((f) => f.id === id);
  if (!anchor) return [];
  return [anchor, ...fruits.filter((f) => f.tier === anchor.tier && f.id !== id && !f.trapped)];
}

export const aimOf = (id: PowerupId): Aim => powerupData.byId[id].aim;

/**
 * Use a power-up on the sim. Spot ones need a spot, fruit ones a fruit id in the jar. `settings` are the panel's Power-ups values (endless) or the canonical ones (levels). topTier is the last tier of the chain (it cannot grow). False changes nothing.
 */
export function usePowerup(
  id: PowerupId,
  sim: Sim,
  target: Target | null,
  topTier: number,
  settings: PowerSettings = NO_SETTINGS,
): boolean {
  return effects[id](sim, target, topTier, settings);
}
