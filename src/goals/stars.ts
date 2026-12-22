import type { StarReading, StarRule } from './types';

/** The tier a score reaches if the goal were reached now: 1, 2 or 3. The live meter uses it. */
export function starTier(rule: StarRule, score: number): 1 | 2 | 3 {
  return score >= rule.three ? 3 : score >= rule.two ? 2 : 1;
}

/** The next star: its tier, the score it needs, and how far off that is. */
export interface NextStar {
  tier: 2 | 3;
  need: number;
  short: number;
}

/** What the next star asks for. Null at three stars. */
export function nextStar(rule: StarRule, score: number): NextStar | null {
  const tier = starTier(rule, score);
  if (tier === 3) return null;
  const need = tier === 1 ? rule.two : rule.three;
  return { tier: tier === 1 ? 2 : 3, need, short: need - score };
}

/**
 * The one star result of a finished run. Everything that shows or keeps the stars (the result
 * screen's marks and its note, the saved record, the stats row, the trail node) reads this object.
 */
export interface StarResult {
  stars: 0 | 1 | 2 | 3;
  rule: StarRule | null;
  reading: StarReading;
  /** What the next star asked for; null at three stars, on a loss and on a level without a rule. */
  next: NextStar | null;
}

export function runStars(won: boolean, rule: StarRule | null, r: StarReading): StarResult {
  if (!won) return { stars: 0, rule, reading: r, next: null };
  if (!rule) return { stars: 1, rule, reading: r, next: null };
  return { stars: starTier(rule, r.score), rule, reading: r, next: nextStar(rule, r.score) };
}
