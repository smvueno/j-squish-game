/** What a level asks for. Tiers index the fruit chain, smallest first. */
export type GoalDef =
  /** Make `count` fruits of `tier`, by merging or with a power-up (a potato grow). */
  | { kind: 'make'; tier: number; count: number }
  /** Reach a total score. */
  | { kind: 'score'; points: number }
  /**
   * The target fruits placed in the jar before the first drop, one of each tier in `tiers`, must all
   * be gone (merged or removed). Different tiers, so targets never merge with each other.
   */
  | { kind: 'clear'; tiers: number[] }
  /** Make `drops` drops and let the jar settle without overflowing. */
  | { kind: 'survive'; drops: number }
  /** Break `count` blocks round trapped fruits (the trapped rule supplies them). */
  | { kind: 'break'; count: number };

export type GoalKind = GoalDef['kind'];

/** Null = no such limit in this level. */
export interface Limits {
  maxDrops: number | null;
  maxSeconds: number | null;
}

export type LoseReason = 'overflow' | 'outOfDrops' | 'outOfTime';

export type Outcome =
  | { state: 'playing' }
  | { state: 'won'; tick: number }
  | { state: 'lost'; reason: LoseReason; tick: number };

/** For the HUD: how far the goal is, in the goal's own unit (fruits, points, drops or blocks). */
export interface Progress {
  current: number;
  target: number;
  done: boolean;
}

/**
 * The scores that earn stars 2 and 3, stored with each level. One star is the goal reached. The score
 * counts everything: merges, combos, and at the end the unused drops and the fruit left over.
 */
export interface StarRule {
  two: number;
  three: number;
}

/** What a run stands at: what is left of the limits, and the score. */
export interface StarReading {
  dropsLeft: number | null;
  secondsLeft: number | null;
  score: number;
}
