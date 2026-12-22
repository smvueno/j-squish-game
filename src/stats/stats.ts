import type { StatsConfig } from '../content';
import type { PlayerLog } from '../storage';
import { claimFlags } from './player';

export type LevelResult = 'won' | 'lost' | 'quit';
export type TapKind = 'share' | 'support' | 'install';

export interface PowerTally {
  /** Power-ups that arrived. */
  got: number;
  used: number;
  /** Lost because the bar was full. */
  lost: number;
}

export interface LevelRow {
  n: number;
  gen: number;
  result: LevelResult;
  /** Why it was lost (overflow, outOfDrops, outOfTime). */
  reason?: string;
  stars: number;
  /** The level's score multiplier. */
  mult?: number;
  /** The end-of-level bonus in the score (0 on a loss). */
  bonus?: number;
  /** Seconds the game ran in this level: not paused, not in the background, not menus or the result screen. */
  seconds: number;
  drops: number;
  /** Blocks round trapped fruits broken. */
  blocks?: number;
  powers: PowerTally;
  /** A daily challenge (`n` is then its number in the daily pool): the streak after this result. */
  daily?: { streak: number };
}

export interface EndlessRow {
  score: number;
  seconds: number;
  /** Tier of the biggest fruit made. */
  biggest: number;
  /** The highest score multiplier reached (1, then 2, 4... with each board clear). */
  mult: number;
  /** Watermelons made. */
  melons: number;
}

/** The player's history so far, as rows carry it (no identifier). */
export interface PlayerTotals {
  highest_level: number;
  stars: number;
  sessions: number;
  play_seconds: number;
}

/** What the device remembers between visits, so return rates can be counted without any identifier. */
export interface DeviceCounters {
  /** This visit's number on this device, 1 for the first. */
  session: number;
  daysSinceFirst: number;
}

/** The device's own memory of its player (the storage module), used for first-row flags and totals. */
export interface PlayerStore {
  read(): PlayerLog;
  write(log: PlayerLog): void;
  /** Stars earned over all levels so far. */
  stars(): number;
}

export interface StatsDeps {
  config: StatsConfig;
  version: string;
  device: DeviceCounters;
  player: PlayerStore;
  /** The device's own clock; day, week and month are its local ones. */
  date: () => Date;
  /** "small", "medium" or "large". */
  screen: string;
  /** Two letters, for example "en". */
  lang: string;
  /** Milliseconds, any clock that only goes forward. */
  now: () => number;
  /** Sends one request. Failures are the sender's to swallow. */
  send: (
    url: string,
    init: { method: 'POST'; headers: Record<string, string>; body: string; keepalive: true },
  ) => void;
}

export interface Stats {
  levelStarted(): void;
  /** `n` is the level of a real (not test) run. */
  levelEnded(row: Omit<LevelRow, 'seconds' | 'powers'>): void;
  /** The level was left before it ended. */
  levelQuit(row: Pick<LevelRow, 'n' | 'gen' | 'drops' | 'mult' | 'blocks' | 'daily'>): void;
  endlessStarted(): void;
  endlessEnded(row: Omit<EndlessRow, 'seconds'>): void;
  power(kind: keyof PowerTally): void;
  tap(kind: TapKind): void;
  /** The totals up to now, the run that is on included. */
  totals(): PlayerTotals;
  /** The game ran for this many seconds (real time of one frame). Only counts while a level or endless game is on. */
  tick(seconds: number): void;
  /** The player leaves the page: sends the session summary if anything happened since the last one. */
  sessionEnd(): void;
}

export const screenClass = (width: number): string =>
  width < 360 ? 'small' : width < 430 ? 'medium' : 'large';

/**
 * Anonymous play statistics. It keeps the session in memory and sends one small row per finished
 * level or endless game, and one summary per session. Rows hold no identifier, name or exact device
 * data. With the url or key empty it records nothing and sends nothing.
 */
export function createStats(d: StatsDeps): Stats {
  const on = d.config.url !== '' && d.config.anonKey !== '';
  const start = d.now();
  const levels: LevelRow[] = [];
  const endless: EndlessRow[] = [];
  const taps: Record<TapKind, number> = { share: 0, support: 0, install: 0 };
  /** Play seconds of the run on now, and how many of them are already in the player's total. */
  let runPlay = 0;
  let banked = 0;
  let running = false;
  let tally: PowerTally = { got: 0, used: 0, lost: 0 };
  let dirty = false;
  let part = 0;
  const sinceStart = () => Math.round((d.now() - start) / 1000);

  /** Moves the play seconds not yet counted into the player's total. */
  const bank = () => {
    if (runPlay === banked) return;
    const log = d.player.read();
    d.player.write({ ...log, playSeconds: log.playSeconds + (runPlay - banked) });
    banked = runPlay;
  };
  const totals = (): PlayerTotals => {
    bank();
    const log = d.player.read();
    return {
      highest_level: log.highestLevel,
      stars: d.player.stars(),
      sessions: d.device.session,
      play_seconds: Math.round(log.playSeconds),
    };
  };
  const post = (kind: 'result' | 'session', payload: Record<string, unknown>) => {
    bank();
    const claimed = claimFlags(d.player.read(), d.date());
    d.player.write(claimed.log);
    const row = {
      app_version: d.version,
      session_number: d.device.session,
      days_since_first: d.device.daysSinceFirst,
      session_seconds: sinceStart(),
      kind,
      payload: {
        screen: d.screen,
        lang: d.lang,
        ...claimed.flags,
        totals: totals(),
        ...payload,
      },
    };
    d.send(`${d.config.url.replace(/\/$/, '')}/rest/v1/${d.config.table}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: d.config.anonKey,
        Authorization: `Bearer ${d.config.anonKey}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
      keepalive: true,
    });
  };
  const beginRun = () => {
    runPlay = 0;
    banked = 0;
    running = true;
    tally = { got: 0, used: 0, lost: 0 };
  };
  const finishLevel = (row: LevelRow) => {
    if (!on) return;
    running = false;
    const log = d.player.read();
    if (!row.daily && row.n > log.highestLevel) d.player.write({ ...log, highestLevel: row.n });
    levels.push(row);
    dirty = true;
    post('result', { level: row });
  };
  return {
    totals,
    levelStarted: beginRun,
    levelEnded: (row) => {
      finishLevel({ ...row, seconds: Math.round(runPlay), powers: { ...tally } });
    },
    levelQuit: (row) => {
      finishLevel({
        ...row,
        result: 'quit',
        stars: 0,
        seconds: Math.round(runPlay),
        powers: { ...tally },
      });
    },
    endlessStarted: beginRun,
    endlessEnded(row) {
      if (!on) return;
      running = false;
      const full = { ...row, seconds: Math.round(runPlay) };
      endless.push(full);
      dirty = true;
      post('result', { endless: full });
    },
    tick(seconds) {
      if (running && seconds > 0) runPlay += seconds;
    },
    power(kind) {
      tally[kind]++;
    },
    tap(kind) {
      taps[kind]++;
      dirty = true;
    },
    sessionEnd() {
      if (!on || !dirty) return;
      dirty = false;
      part++;
      // Only what is new since the previous part, so summing the parts of a visit never counts a result twice.
      post('session', { part, levels: [...levels], endless: [...endless], taps: { ...taps } });
      levels.length = 0;
      endless.length = 0;
      for (const k of Object.keys(taps) as TapKind[]) taps[k] = 0;
    },
  };
}
