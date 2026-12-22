import { emptyProgress, type LevelRecord, type PlayerProgress } from './progress';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0;

function parseRecord(v: unknown): LevelRecord | null {
  if (!isObject(v)) return null;
  return {
    cleared: v.cleared === true,
    stars: Math.min(3, count(v.stars)),
    bestScore: count(v.bestScore),
    bestDrops: v.bestDrops === null || v.bestDrops === undefined ? null : count(v.bestDrops),
    tries: count(v.tries),
    gen: count(v.gen),
  };
}

/** The save as text. */
export const serializeProgress = (p: PlayerProgress): string => JSON.stringify(p);

/**
 * Progress from saved text. Anything unreadable gives a fresh start; single bad records are skipped,
 * so a damaged save never blocks the game.
 */
export function parseProgress(text: string | null): PlayerProgress {
  if (text === null) return emptyProgress();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return emptyProgress();
  }
  if (!isObject(raw) || !isObject(raw.results)) return emptyProgress();
  const results: Record<number, LevelRecord> = {};
  for (const [key, value] of Object.entries(raw.results)) {
    const n = Number(key);
    const record = parseRecord(value);
    if (Number.isInteger(n) && n >= 1 && record) results[n] = record;
  }
  return { results };
}
