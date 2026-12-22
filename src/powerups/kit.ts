import type { Sim } from '../sim';
import {
  NO_SETTINGS,
  POWERUP_IDS,
  everyMerges,
  powerupData,
  type PowerSettings,
  type PowerupId,
} from './data';
import { aimOf, usePowerup, type Target } from './effects';
import { powerAt } from './sequence';

/** A vegetable that arrived: into `slot`, or lost (null) because every slot was full. */
export interface Award {
  id: PowerupId;
  slot: number | null;
  /** Its place in the run's order, 0 for the first. */
  index: number;
  /** The merge that completed it, in world units (the jar's middle when not given). */
  at: { x: number; y: number };
}

/** How close the next arrival is. */
export interface PowerProgress {
  /** Merges since the last arrival. */
  merges: number;
  /** Merges between two arrivals now (the panel's value in endless, the canonical one in levels). */
  every: number;
  /** The vegetable that comes next. */
  next: PowerupId;
}

/** The player's power-ups in one run: the three slots, what arrives, and using one. */
export interface PowerKit {
  /**
   * Call on every merge of the run. After every N merges the next vegetable of the run's order goes
   * into the first free slot, or is lost when every slot is full (the order still moves on). No
   * choice, no pause. Returns the arrival, or null.
   */
  onMerge(at?: { x: number; y: number }): Award | null;
  /** Arrivals not yet taken by the screen (each is drained once). */
  takeAwards(): Award[];
  /** Merges so far toward the next arrival, and which vegetable it is. */
  progress(): PowerProgress;
  /** What each slot holds, null = empty. Always powerupData.slots long. */
  slots(): readonly (PowerupId | null)[];
  /**
   * Put `id` straight into a free slot (the oldest one when all are full). For testing: the run is
   * then a test run. Returns the slot it went into.
   */
  give(id: PowerupId): number;
  /** A power-up was given with give(): this run is a test run. */
  tested(): boolean;
  /** Use the power-up in `slot` on `target`; it leaves the slot. False changes nothing. */
  use(slot: number, target: Target | null): boolean;
}

/** One run's power-ups. Same seed and the same calls on the same ticks give the same run. */
export function createKit(
  seed: number,
  sim: Sim,
  topTier: number,
  /** The panel's Power-ups values now (endless), or the canonical ones (levels). Read at each use. */
  settings: () => PowerSettings = () => NO_SETTINGS,
  /** The kinds that arrive (a level's unlocked ones). */
  pool: readonly PowerupId[] = POWERUP_IDS,
): PowerKit {
  let merges = 0;
  let index = 0;
  const arrived: Award[] = [];
  /** Order the slots were filled in: oldest first. */
  const order: number[] = [];
  let given = false;
  const held: (PowerupId | null)[] = Array.from({ length: powerupData.slots }, () => null);
  const inRange = (slot: number) => Number.isInteger(slot) && slot >= 0 && slot < held.length;
  const touch = (slot: number) => {
    const i = order.indexOf(slot);
    if (i >= 0) order.splice(i, 1);
    order.push(slot);
  };
  return {
    onMerge(at = { x: 0, y: 0 }) {
      merges++;
      if (merges < everyMerges(settings())) return null;
      merges = 0;
      const slot = held.indexOf(null);
      const award: Award = {
        id: powerAt(seed, index, pool),
        slot: slot < 0 ? null : slot,
        index,
        at,
      };
      index++;
      if (award.slot !== null) {
        held[award.slot] = award.id;
        touch(award.slot);
      }
      arrived.push(award);
      return award;
    },
    takeAwards: () => arrived.splice(0),
    progress: () => ({ merges, every: everyMerges(settings()), next: powerAt(seed, index, pool) }),
    slots: () => held,
    give(id) {
      const free = held.indexOf(null);
      const at = free >= 0 ? free : (order[0] ?? 0);
      held[at] = id;
      touch(at);
      given = true;
      return at;
    },
    tested: () => given,
    use(slot, target) {
      const id = inRange(slot) ? held[slot] : null;
      // Nothing to aim at while the board clears: the vegetable stays in its slot.
      if (!id || sim.clearing()) return false;
      const aim = aimOf(id);
      if (target?.kind !== aim) return false;
      if (!usePowerup(id, sim, target, topTier, settings())) return false;
      held[slot] = null;
      const i = order.indexOf(slot);
      if (i >= 0) order.splice(i, 1);
      return true;
    },
  };
}
