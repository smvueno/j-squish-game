import { goalsTuning } from './tuning';

/** What a won level leaves over, and pays for. */
export interface Leftovers {
  /** Tiers of the fruits still in the jar. */
  tiers: readonly number[];
  /** Drops of the level's budget not used; null when it has none (a survive goal uses them all). */
  dropsLeft: number | null;
}

/**
 * End-of-level bonus, on a win only: every unused drop pays the same round number, and every fruit
 * left in the jar pays by its tier (data/goals/goals.json, a steep curve). All times the level's
 * score multiplier. A drop is worth more unused than anything a throw earns on average, so
 * finishing sooner beats playing on (src/bot/stall.test.ts). Pure and deterministic: the bot and the
 * app get the same number from the same final state.
 */
export function fruitBonus(
  tier: number,
  mult: number,
  table: readonly number[] = goalsTuning.bonus,
) {
  const base = table[Math.min(Math.max(0, Math.floor(tier)), table.length - 1)] ?? 0;
  return Math.round(base * mult);
}

/** What one unused drop pays. */
export const dropBonus = (mult: number): number => Math.round(goalsTuning.dropPoints * mult);

/** The bonus of a level's end: the sum of the numbers shown (each rounded on its own); 0 on a loss. */
export function endBonus(won: boolean, left: Leftovers, mult: number): number {
  if (!won) return 0;
  return left.tiers.reduce(
    (sum, tier) => sum + fruitBonus(tier, mult),
    (left.dropsLeft ?? 0) * dropBonus(mult),
  );
}

/** A won level's final score taken apart, as the result card lists it. The parts add up to it. */
export interface ScoreParts {
  /** Points made while playing. */
  merges: number;
  /** The unused drops and what each paid; null when there were none. */
  drops: { n: number; each: number } | null;
  /** What the fruit left in the jar paid. */
  fruit: number;
}

export function scoreParts(
  score: number,
  bonus: number,
  dropsLeft: number | null,
  mult: number,
): ScoreParts {
  const drops = dropsLeft ? { n: dropsLeft, each: dropBonus(mult) } : null;
  const fruit = bonus - (drops ? drops.n * drops.each : 0);
  return { merges: score - bonus, drops, fruit };
}

/**
 * The end of an endless run: every fruit left pays by the same table as a level, times the
 * multiplier the board clears have built up, on top of the score. This is the final score and what
 * counts for the best.
 */
export function endlessResult(mergeScore: number, tiers: readonly number[], mult = 1) {
  const bonus = endBonus(true, { tiers, dropsLeft: null }, mult);
  return { bonus, score: mergeScore + bonus };
}
