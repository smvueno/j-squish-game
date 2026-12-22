import type { FruitDef, Tuning } from '../content';
import { aimOf, tuneOf, type PowerSettings, type PowerupId, type Target } from '../powerups';
import type { FruitState } from '../sim';

/** How far outside a fruit's edge a tap still picks it, world units. */
const TAP_SLACK = 0.12;

/** A fruit power-up is drawn at least this big (world units), so a pop on a blueberry still reads. */
const MIN_FRUIT_AREA = 0.8;

/** What a tap on a slot does: select it, cancel (tap the selected one again), or nothing. */
export type SlotTap = { kind: 'arm'; slot: number } | { kind: 'cancel' } | { kind: 'none' };

export function tapSlot(
  armed: number | null,
  slot: number,
  slots: readonly (PowerupId | null)[],
): SlotTap {
  if (armed === slot) return { kind: 'cancel' };
  const id = slots[slot] ?? null;
  if (id === null) return armed === null ? { kind: 'none' } : { kind: 'cancel' };
  return { kind: 'arm', slot };
}

/** The fruit under a tap, nearest first, or null. */
export function fruitAt(
  fruits: readonly FruitState[],
  chain: readonly FruitDef[],
  x: number,
  y: number,
): FruitState | null {
  let hit: FruitState | null = null;
  let nearest = Infinity;
  for (const f of fruits) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d <= (chain[f.tier]?.radius ?? 0) + TAP_SLACK && d < nearest) {
      hit = f;
      nearest = d;
    }
  }
  return hit;
}

/** The target an armed power-up takes from a tap at (x, y), or null when the tap misses. */
export function targetAt(
  id: PowerupId,
  fruits: readonly FruitState[],
  chain: readonly FruitDef[],
  x: number,
  y: number,
): Target | null {
  const aim = aimOf(id);
  if (aim === 'spot') return { kind: 'spot', x, y };
  const f = fruitAt(fruits, chain, x, y);
  return f ? { kind: 'fruit', id: f.id } : null;
}

/**
 * Where a power-up's effect is and how big, world units: the blast or pull radius round a spot, a
 * little more than the fruit for a fruit, Drawn at this size.
 */
export function effectArea(
  id: PowerupId,
  target: Target | null,
  fruits: readonly FruitState[],
  chain: readonly FruitDef[],
  settings?: PowerSettings,
  jar?: { width: number; height: number },
): { x: number; y: number; radius: number } {
  if (target?.kind === 'spot') {
    if (id === 'onion') {
      // The ripple runs to the farthest corner of the jar.
      const w = (jar?.width ?? 0) / 2;
      const far = Math.max(
        Math.hypot(Math.abs(target.x) + w, target.y),
        Math.hypot(Math.abs(target.x) + w, (jar?.height ?? 0) - target.y),
      );
      return { x: target.x, y: target.y, radius: Math.max(1, far) };
    }
    const radius = id === 'radish' || id === 'tomato' ? tuneOf(id, 'radius', settings) : 1;
    return { x: target.x, y: target.y, radius };
  }
  if (target?.kind === 'fruit') {
    const f = fruits.find((q) => q.id === target.id);
    const r = f ? (chain[f.tier]?.radius ?? 0.5) : 0.5;
    // The cabbage's whirl is big: it is where every fruit of the kind arrives.
    const radius = id === 'cabbage' ? Math.max(1.8, r * 3.2) : Math.max(MIN_FRUIT_AREA, r * 1.6);
    return { x: f?.x ?? 0, y: f?.y ?? 0, radius };
  }
  return { x: 0, y: 0, radius: 0 };
}

/** Whether a world point is inside the jar's play area (between the walls, floor to rim). */
export function inJar(tuning: Tuning, x: number, y: number): boolean {
  const half = tuning.jar.width / 2;
  return Math.abs(x) <= half && y >= 0 && y <= tuning.jar.height;
}

/** The nearest point of the jar's play area to a world point. */
export function clampToJar(tuning: Tuning, x: number, y: number): { x: number; y: number } {
  const half = tuning.jar.width / 2;
  return {
    x: Math.min(half, Math.max(-half, x)),
    y: Math.min(tuning.jar.height, Math.max(0, y)),
  };
}
