import type { Rng } from '../rng';

/**
 * Picks the tier of each new held fruit. Without weights it is the first `dropPool` tiers, evenly
 * (the endless rule, one rng.int call). With weights (one per tier, smallest first) it is a weighted
 * pick with one rng.next call; levels use this for their own fruit mix.
 */
export function createTierPicker(
  rng: Rng,
  dropPool: number,
  chainLength: number,
  weights?: readonly number[],
): () => number {
  if (!weights) return () => rng.int(dropPool);
  if (weights.length > chainLength) {
    throw new Error(
      `spawnWeights has ${String(weights.length)} entries for ${String(chainLength)} fruits`,
    );
  }
  if (weights.some((w) => !Number.isFinite(w) || w < 0)) {
    throw new Error('spawnWeights must be finite and not negative');
  }
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) throw new Error('spawnWeights must have a positive total');
  let last = weights.length - 1;
  while ((weights[last] ?? 0) <= 0) last--;
  return () => {
    let r = rng.next() * total;
    for (let i = 0; i < last; i++) {
      r -= weights[i] ?? 0;
      if (r < 0) return i;
    }
    return last;
  };
}
