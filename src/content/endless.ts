import { fail, isRecord, num, rec } from './validate';

/** What endless mode changes against the canonical tuning (data/tuning/endless-run.json). */
export interface EndlessRules {
  jarWidth: number;
  first: { points: number; popTiers: number };
  /** The held fruit's chances, smallest first, after 0, 1, 2... board clears (the last stays). */
  spawn: number[][];
  /** The chances while a watermelon waits for its partner. */
  waiting: number[];
}

export function parseEndless(raw: unknown, chainLength: number): EndlessRules {
  const where = 'data/tuning/endless-run.json';
  if (!isRecord(raw)) fail(where, 'expected an object');
  const first = rec(raw, 'first', where);
  const spawn = raw.spawn;
  const mix = (w: unknown): w is number[] =>
    Array.isArray(w) &&
    w.length <= chainLength &&
    w.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0) &&
    w.some((n: number) => n > 0);
  if (!Array.isArray(spawn) || spawn.length === 0 || !spawn.every(mix)) {
    fail(where, 'spawn must be lists of chances, one per fruit kind at most');
  }
  const waiting = raw.waiting;
  if (!mix(waiting)) fail(where, 'waiting must be a list of chances');
  const rules = {
    waiting,
    jarWidth: num(raw, 'jarWidth', where),
    first: { points: num(first, 'points', where), popTiers: num(first, 'popTiers', where) },
    spawn,
  };
  if (rules.jarWidth <= 0) fail(where, 'jarWidth must be above 0');
  return rules;
}
