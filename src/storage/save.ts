/**
 * The one saved document. Rule: never change its shape without adding a migration step and a
 * fixture (see MAP.md). Older saves are converted step by step; broken ones are kept under a backup
 * key and never crash the game.
 */
export const SCHEMA = 3;
export const SAVE_KEY = 'j-squish.save';
/** The save as it was before the last migration. */
export const BACKUP_KEY = 'j-squish.backup';
/** A save that could not be read, kept as it was found. */
export const BROKEN_KEY = 'j-squish.backup.broken';
/** Schema 0: before the single document, every value had its own key. */
export const LEGACY_KEYS = {
  best: 'j-squish.best',
  muted: 'j-squish.muted',
  settings: 'j-squish.settings',
  progress: 'j-squish.progress',
  seen: 'j-squish.seen',
} as const;

export interface Save {
  schema: number;
  /** Endless high score. */
  best: number;
  muted: boolean;
  vibration: boolean;
  /** Calmer effects (the reduced-motion preset). */
  calm: boolean;
  devMode: boolean;
  /** The tuning panel's changed values as JSON text. */
  settings: string | null;
  /** Level progress: { results: { [level]: { ..., gen } } }. Read by the progression module. */
  progress: unknown;
  /** One-time hints already shown. */
  seen: string[];
  /** How many visits this device has made (for return-rate counts; not an identifier). */
  sessions: number;
  /** The day (days since 1970) of the first visit; 0 when not known. */
  firstDay: number;
  /** What the device knows about its own player for the statistics (no identifier). */
  player: PlayerLog;
  /** The daily challenge and its streak (written by the daily module). */
  daily: DailyLog;
}

/** Days are calendar days on the device, counted from 1970; 0 means none. */
export interface DailyLog {
  /** The last day whose daily was won, and the best score and stars of that day. */
  day: number;
  score: number;
  stars: number;
  /** Days in a row as of `day`, the longest such run, and how many dailies were won. */
  streak: number;
  best: number;
  total: number;
  /** The last missed day that was forgiven. */
  free: number;
  /** The real time (ms) the streak's days have used up, see daily/streak. */
  at: number;
}

export const emptyDaily = (): DailyLog => ({
  day: 0,
  score: 0,
  stars: 0,
  streak: 0,
  best: 0,
  total: 0,
  free: 0,
  at: 0,
});

/** The player's own history, kept on the device. Rows sent to the statistics carry flags and totals worked out from it. */
export interface PlayerLog {
  /** A statistics row was already made on this device. */
  sent: boolean;
  /** Local day (YYYY-MM-DD), ISO week (YYYY-Www) and month (YYYY-MM) of the last row made; '' for never. */
  day: string;
  week: string;
  month: string;
  /** The highest level started in a real (not test) run. */
  highestLevel: number;
  /** Seconds of play so far (time the game actually ran, not paused or in the background). */
  playSeconds: number;
}

export const emptyPlayer = (): PlayerLog => ({
  sent: false,
  day: '',
  week: '',
  month: '',
  highestLevel: 0,
  playSeconds: 0,
});

/** Results saved before levels carried a generator version were all played on this one. */
export const LEGACY_GENERATOR_VERSION = 2;

type Raw = Record<string, unknown>;

export const isRecord = (v: unknown): v is Raw =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parseJson(text: unknown): unknown {
  if (typeof text !== 'string') return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Each step turns the shape of schema `index` into the shape of `index + 1`. Add new ones at the end. */
const STEPS: readonly ((doc: Raw) => Raw)[] = [
  // 0 -> 1: the separate keys become one document; every level result gets its generator version.
  (old) => {
    const best = Number(old.best);
    const progress = parseJson(old.progress);
    const results: Raw = {};
    if (isRecord(progress) && isRecord(progress.results))
      for (const [n, r] of Object.entries(progress.results))
        if (isRecord(r)) results[n] = { ...r, gen: LEGACY_GENERATOR_VERSION };
    return {
      schema: 1,
      best: Number.isInteger(best) && best > 0 ? best : 0,
      muted: old.muted === '1',
      settings: typeof old.settings === 'string' ? old.settings : null,
      progress: { results },
      seen: parseJson(old.seen),
    };
  },
  // 1 -> 2: the player's own log for the statistics. A device that has played before is not a new
  // player: its first row after the update is not first_ever (but is first of its day, week, month).
  (old) => {
    const results =
      isRecord(old.progress) && isRecord(old.progress.results) ? old.progress.results : {};
    const levels = Object.keys(results)
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    const played = count(old.sessions) > 0 || count(old.best) > 0 || levels.length > 0;
    return {
      ...old,
      player: { ...emptyPlayer(), sent: played, highestLevel: Math.max(0, ...levels) },
    };
  },
  // 2 -> 3: the daily challenge starts empty.
  (old) => ({ ...old, daily: emptyDaily() }),
];

export const emptySave = (devMode = false): Save => ({
  schema: SCHEMA,
  best: 0,
  muted: false,
  vibration: true,
  calm: false,
  devMode,
  settings: null,
  progress: null,
  seen: [],
  sessions: 0,
  firstDay: 0,
  player: emptyPlayer(),
  daily: emptyDaily(),
});

const count = (v: unknown): number =>
  typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0;

const text = (v: unknown, re: RegExp): string => (typeof v === 'string' && re.test(v) ? v : '');

function sanitizePlayer(v: unknown): PlayerLog {
  const r = isRecord(v) ? v : {};
  return {
    sent: r.sent === true,
    day: text(r.day, /^\d{4}-\d{2}-\d{2}$/),
    week: text(r.week, /^\d{4}-W\d{2}$/),
    month: text(r.month, /^\d{4}-\d{2}$/),
    highestLevel: count(r.highestLevel),
    playSeconds: typeof r.playSeconds === 'number' && r.playSeconds > 0 ? r.playSeconds : 0,
  };
}

function sanitizeDaily(v: unknown): DailyLog {
  const d = emptyDaily();
  if (isRecord(v)) for (const key of Object.keys(d) as (keyof DailyLog)[]) d[key] = count(v[key]);
  return d;
}

/** A document of the current shape with every field checked; wrong fields fall back to defaults. */
export function sanitize(raw: Raw): Save {
  const d = emptySave();
  const best = raw.best;
  return {
    schema: SCHEMA,
    best: typeof best === 'number' && Number.isInteger(best) && best > 0 ? best : d.best,
    muted: typeof raw.muted === 'boolean' ? raw.muted : d.muted,
    vibration: typeof raw.vibration === 'boolean' ? raw.vibration : d.vibration,
    calm: typeof raw.calm === 'boolean' ? raw.calm : d.calm,
    devMode: raw.devMode === true,
    settings: typeof raw.settings === 'string' ? raw.settings : null,
    progress: isRecord(raw.progress) ? raw.progress : null,
    seen: Array.isArray(raw.seen) ? raw.seen.filter((s): s is string => typeof s === 'string') : [],
    sessions: count(raw.sessions),
    firstDay: count(raw.firstDay),
    player: sanitizePlayer(raw.player),
    daily: sanitizeDaily(raw.daily),
  };
}

/** Walks a document up to the current schema. Throws if a step cannot do it. */
export function migrate(doc: Raw, from: number): Save {
  let cur = doc;
  for (let v = from; v < SCHEMA; v++) {
    const step = STEPS[v];
    if (!step) throw new Error(`No migration from schema ${String(v)}`);
    cur = step(cur);
  }
  return sanitize(cur);
}

export interface Keys {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

export type LoadOutcome = 'fresh' | 'current' | 'migrated' | 'recovered';

/**
 * Loads the save. A damaged one is copied to the broken-save key and the game starts clean; an older
 * one is copied to the backup key, then migrated. Nothing here throws.
 */
export function loadSave(keys: Keys): { save: Save; outcome: LoadOutcome } {
  const text = keys.get(SAVE_KEY);
  if (text === null) {
    const legacy: Raw = {};
    let found = false;
    for (const [name, key] of Object.entries(LEGACY_KEYS)) {
      const v = keys.get(key);
      legacy[name] = v;
      if (v !== null) found = true;
    }
    if (!found) return { save: emptySave(), outcome: 'fresh' };
    keys.set(BACKUP_KEY, JSON.stringify({ schema: 0, data: legacy }));
    try {
      return { save: migrate(legacy, 0), outcome: 'migrated' };
    } catch {
      return { save: emptySave(), outcome: 'recovered' };
    }
  }
  const doc = parseJson(text);
  const schema = isRecord(doc) ? doc.schema : null;
  if (!isRecord(doc) || typeof schema !== 'number' || !Number.isInteger(schema) || schema < 0) {
    if (keys.get(BROKEN_KEY) === null) keys.set(BROKEN_KEY, text);
    return { save: emptySave(), outcome: 'recovered' };
  }
  if (schema === SCHEMA) return { save: sanitize(doc), outcome: 'current' };
  // Older (migrate) or newer (a later version of the game wrote it): keep a copy either way.
  keys.set(schema < SCHEMA ? BACKUP_KEY : BROKEN_KEY, text);
  try {
    return { save: migrate(doc, schema), outcome: schema < SCHEMA ? 'migrated' : 'recovered' };
  } catch {
    return { save: emptySave(), outcome: 'recovered' };
  }
}
