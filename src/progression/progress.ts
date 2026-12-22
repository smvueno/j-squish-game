import { genTables } from '../levelgen';

/** The last level of this release (level 60, the end of world 2): nothing after it is playable. */
export const lastLevel: number = genTables.lastLevel;

/** One level's best results. */
export interface LevelRecord {
  cleared: boolean;
  stars: number;
  bestScore: number;
  /** Fewest drops in a clear; null until cleared. */
  bestDrops: number | null;
  tries: number;
  /** The level generator version of the run that set this result. The result stays if that level changes later. */
  gen: number;
}

/** The player's level progress, as plain data for the save file. */
export interface PlayerProgress {
  results: Readonly<Record<number, LevelRecord>>;
}

export interface RunResult {
  won: boolean;
  stars: number;
  score: number;
  drops: number;
  /** The generator version of the level that was played. */
  gen: number;
}

export const emptyProgress = (): PlayerProgress => ({ results: {} });

/**
 * The first level not cleared yet. Levels open one by one, so that is the highest open level.
 * Never past the last level of the release: with everything cleared it stays on the last level.
 */
export function nextLevel(p: PlayerProgress): number {
  let n = 1;
  while (n < lastLevel && p.results[n]?.cleared) n++;
  return n;
}

export const isUnlocked = (p: PlayerProgress, n: number): boolean => n >= 1 && n <= nextLevel(p);

/** True once the last level of the release is cleared: the UI shows its finale then. */
export const releaseComplete = (p: PlayerProgress): boolean =>
  p.results[lastLevel]?.cleared === true;

/** What follows level `n`: the next level, or `complete` after the last level of the release. */
export type After = { kind: 'level'; level: number } | { kind: 'complete' };

export const levelAfter = (n: number): After =>
  n < lastLevel ? { kind: 'level', level: n + 1 } : { kind: 'complete' };

/** Add one finished run. Keeps the best stars, score and drops; a clear is never lost. */
export function recordResult(p: PlayerProgress, n: number, run: RunResult): PlayerProgress {
  if (!isUnlocked(p, n)) throw new Error(`Level ${String(n)} is not open yet`);
  const old = p.results[n];
  const record: LevelRecord = {
    cleared: (old?.cleared ?? false) || run.won,
    stars: Math.max(old?.stars ?? 0, run.won ? run.stars : 0),
    bestScore: Math.max(old?.bestScore ?? 0, run.won ? run.score : 0),
    bestDrops: run.won ? Math.min(old?.bestDrops ?? Infinity, run.drops) : (old?.bestDrops ?? null),
    tries: (old?.tries ?? 0) + 1,
    // A run that did not improve the saved result leaves its generator version as it was.
    gen: run.won && run.stars >= (old?.stars ?? 0) ? run.gen : (old?.gen ?? run.gen),
  };
  return { results: { ...p.results, [n]: record } };
}

export const totalStars = (p: PlayerProgress): number =>
  Object.values(p.results).reduce((s, r) => s + r.stars, 0);
