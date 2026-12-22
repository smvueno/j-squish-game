import { fail, isRecord, num, rec } from '../content';
import type { Limits, StarRule } from '../goals';
import levelsJson from '../../data/levels/levels.json';
import { makeLevel } from './make-level';
import { genTables } from './tables';
import type { GenTables, LevelDef } from './types';

/** A level ready to play: its definition and its star thresholds (null if the bot has not verified it). */
export interface PlayableLevel {
  def: LevelDef;
  stars: StarRule | null;
  verified: boolean;
}

interface Entry {
  attempt: number;
  stars: StarRule;
  limits: Limits;
}

const where = 'data/levels/levels.json';

/**
 * The verified set: for each level, the attempt that passed the bot, and the limits and stars measured
 * on it. The rest is rebuilt from (number, attempt), never read from the file, so the file cannot
 * drift from the generator.
 */
export function parseVerified(raw: unknown, t: GenTables): Map<number, Entry> {
  if (!isRecord(raw) || !Array.isArray(raw.levels))
    fail(where, 'expected { generatorVersion, levels }');
  // Levels verified with another generator version do not apply.
  if (num(raw, 'generatorVersion', where) !== t.version) return new Map();
  return new Map(
    raw.levels.map((l: unknown): [number, Entry] => {
      if (!isRecord(l)) fail(where, 'each level must be an object');
      const s = rec(l, 'stars', where);
      // levels.json keeps the whole definition, daily.json only the limits.
      const limits = rec(isRecord(l.def) ? l.def : l, 'limits', where);
      const limit = (key: string) => (limits[key] === null ? null : num(limits, key, where));
      return [
        num(l, 'number', where),
        {
          attempt: num(l, 'attempt', where),
          stars: { two: num(s, 'two', where), three: num(s, 'three', where) },
          limits: { maxDrops: limit('maxDrops'), maxSeconds: limit('maxSeconds') },
        },
      ];
    }),
  );
}

const verified = parseVerified(levelsJson, genTables);

/** Hash of the canonical tuning the stored set was verified on (see `tuningHash` in content). */
export const verifiedTuningHash: string = (levelsJson as { tuningHash?: string }).tuningHash ?? '';

/** Level `n` as players get it: the verified attempt where there is one, else attempt 0 unverified. */
export function playableLevel(n: number): PlayableLevel {
  const v = verified.get(n);
  return v
    ? { def: { ...makeLevel(n, v.attempt), limits: v.limits }, stars: v.stars, verified: true }
    : { def: makeLevel(n), stars: null, verified: false };
}

/** How many levels from 1 up are verified without a gap. */
export function verifiedCount(): number {
  let n = 0;
  while (verified.has(n + 1)) n++;
  return n;
}
