import { createRng } from '../rng';
import { POWERUP_IDS, type PowerupId } from './data';

/** Seed salt so the power-up order does not repeat the level's own fruit sequence. */
const SALT = 0x5eed_0ff3;

/**
 * The vegetable that arrives as number `index` (0 = the first) of a run with this seed. The order is
 * part of the level: every player of a level gets the same vegetables in the same order. It comes
 * in bags: each bag is a seeded shuffle of the `pool` (all six in endless, the unlocked ones in a
 * level), so a mix is certain.
 */
export function powerAt(
  seed: number,
  index: number,
  pool: readonly PowerupId[] = POWERUP_IDS,
): PowerupId {
  const bag = Math.floor(index / pool.length);
  const rng = createRng(((seed ^ SALT) + Math.imul(bag + 1, 0x9e37_79b1)) >>> 0);
  const order = [...pool];
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [order[i], order[j]] = [order[j] as PowerupId, order[i] as PowerupId];
  }
  return order[index % pool.length] as PowerupId;
}
