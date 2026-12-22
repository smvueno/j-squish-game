import { dropBonus, type Limits, type StarRule } from '../goals';
import {
  curveAt,
  genTables,
  isMilestone,
  lengthOf,
  makeLevel,
  waveOf,
  type GenTables,
  type LevelDef,
} from '../levelgen';
import { playLevel, type BotRun } from './play';

/** What the bot learned about one level from several seeded runs. */
export interface LevelStats {
  runs: number;
  clearRate: number;
  /** Medians over the cleared runs. */
  medianSeconds: number;
  medianDrops: number;
  /** Fastest and slowest cleared run. */
  seconds: [number, number];
  /** Median highest pile, as a share of the game-over line. */
  peakFill: number;
  losses: Partial<Record<NonNullable<BotRun['reason']>, number>>;
  /** How often random play wins: how much aim and planning the level asks for. */
  randomWin?: number;
}

export interface VerifiedLevel {
  number: number;
  attempt: number;
  def: LevelDef;
  stars: StarRule;
  bot: LevelStats;
}

export type VerifyResult =
  | { ok: true; level: VerifiedLevel; tried: number }
  | { ok: false; number: number; tried: number; last: LevelStats };

/** Median, to one decimal. */
const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const m = s.length % 2 ? (s[mid] ?? 0) : ((s[mid - 1] ?? 0) + (s[mid] ?? 0)) / 2;
  return s.length === 0 ? 0 : Math.round(m * 10) / 10;
};

export function summarize(runs: readonly BotRun[]): LevelStats {
  const wins = runs.filter((r) => r.won);
  const secs = wins.map((r) => r.seconds);
  const losses: LevelStats['losses'] = {};
  for (const r of runs) if (r.reason) losses[r.reason] = (losses[r.reason] ?? 0) + 1;
  return {
    runs: runs.length,
    clearRate: Math.round((wins.length / Math.max(1, runs.length)) * 100) / 100,
    medianSeconds: median(secs),
    medianDrops: median(wins.map((r) => r.drops)),
    seconds: [secs.length ? Math.min(...secs) : 0, secs.length ? Math.max(...secs) : 0],
    peakFill: median(runs.map((r) => r.peakFill)),
    losses,
  };
}

/** Limits are shown in steps of this size: drops, and seconds. */
const LIMIT_STEP = 5;

/** A limit may be at most this many times what the bot's median run used. */
export const LIMIT_REACH = 2.1;

/**
 * The limits a level shows, from the bot's median clear: a drop budget for every goal but survive
 * (which is a drop count itself, all of it used), and a clock with the timer rule.
 */
export function limitsFor(def: LevelDef, stats: LevelStats, t: GenTables = genTables): Limits {
  const times = (median: number, slack: number) =>
    Math.max(LIMIT_STEP, Math.round((median * slack) / LIMIT_STEP) * LIMIT_STEP);
  return {
    maxDrops:
      def.goal.kind === 'survive'
        ? null
        : times(stats.medianDrops, curveAt(t.limits.drops, def.number)),
    maxSeconds: def.rules.some((r) => r.id === 'timer')
      ? times(stats.medianSeconds, t.limits.time)
      : null,
  };
}

/**
 * A run played without limits, as it ends with them: lost past a limit, else paid for the drops left.
 * The bot plays the same either way, so this is exactly the run it would play (verify.test.ts).
 */
export function underLimits(run: BotRun, { maxDrops, maxSeconds }: Limits, mult: number): BotRun {
  if (!run.won) return run;
  const late = maxSeconds !== null && run.seconds >= maxSeconds;
  if (late || (maxDrops !== null && run.drops > maxDrops))
    return {
      ...run,
      won: false,
      reason: late ? 'outOfTime' : 'outOfDrops',
      score: run.score - run.bonus,
      bonus: 0,
    };
  const pay = maxDrops === null ? 0 : (maxDrops - run.drops) * dropBonus(mult);
  return { ...run, score: run.score + pay, bonus: run.bonus + pay };
}

/** The star formula, also written into data/levels/levels.json "notes" by npm run levels:verify. */
export const STAR_NOTES =
  'Stars: 1 = goal reached. 2 and 3 = goal reached with at least "two" / "three" points. ' +
  'The score counts merges (times their combo), every unused drop and every fruit left in the jar, ' +
  "all times the level's multiplier. From the bot's cleared runs: " +
  'two = 75% of the median score, so a solid run gets it; three = the best run, so it is hard but the bot did it. ' +
  'Rounded down to 10; on a score goal both sit above the goal points. ' +
  'Inside a world the targets never go down from one level to the next of the same sort ' +
  '(breaking blocks, which is quick and pays little, or any other goal). ' +
  "Limits: the bot's median clear times the slack in generator.json; randomWin is how often random play wins.";

/** Star scores round down to this. */
const STAR_STEP = 10;

/** The least a level can ask for stars 2 and 3: above the goal's own points, three above two. */
const starFloor = ({ goal }: LevelDef): number =>
  goal.kind === 'score' ? goal.points + STAR_STEP : STAR_STEP;

/** Stars 2 and 3 from the bot's cleared runs: see STAR_NOTES. */
export function starRule(def: LevelDef, runs: readonly BotRun[]): StarRule {
  const scores = runs.filter((r) => r.won).map((r) => r.score);
  const down = (v: number) => Math.floor(v / STAR_STEP) * STAR_STEP;
  const two = Math.max(starFloor(def), down(median(scores) * 0.75));
  return { two, three: Math.max(two + STAR_STEP, down(Math.max(0, ...scores))) };
}

/**
 * Inside a world, a later level never asks for fewer points than an earlier one of its sort: break
 * levels end after far fewer drops than the rest, so they are kept apart, or they would pull every
 * earlier target down to theirs. Walking back from the
 * world's last level lowers an earlier target to the next one's, so every target stays reachable. A
 * points goal keeps its floor, though, so walking forward then lifts the later ones to it, never above
 * what the bot reached there.
 */
export function monotonicStars(levels: readonly VerifiedLevel[]): void {
  const groups = new Map<string, VerifiedLevel[]>();
  for (const l of [...levels].sort((a, b) => a.number - b.number)) {
    const key = `${String(l.def.world)} ${String(l.def.goal.kind === 'break')}`;
    groups.set(key, [...(groups.get(key) ?? []), l]);
  }
  for (const list of groups.values()) {
    const best = new Map(list.map((l) => [l, l.stars.three]));
    let near: StarRule = { two: Infinity, three: Infinity };
    for (const l of [...list].reverse()) {
      const two = Math.max(starFloor(l.def), Math.min(l.stars.two, near.two));
      near = { two, three: Math.max(two + STAR_STEP, Math.min(l.stars.three, near.three)) };
      l.stars = near;
    }
    near = { two: 0, three: 0 };
    for (const l of list) {
      const top = best.get(l) ?? 0;
      const three = Math.max(l.stars.three, Math.min(near.three, top));
      const two = Math.max(l.stars.two, Math.min(near.two, three - STAR_STEP));
      near = { two, three };
      l.stars = near;
    }
  }
}

/**
 * The band random play's win rate must fall in on level `n`; null when it is not measured. A hard
 * beat (a boss, a milestone, a set piece) may be harder than its neighbours, never easier.
 */
export function randomBand(n: number, t: GenTables = genTables) {
  const { random } = t.verify;
  if (!random) return null;
  const beat = waveOf(n, t) === 'boss' || isMilestone(n, t) || t.rush.setPieces.includes(n);
  return { min: beat ? 0 : curveAt(random.min, n), max: curveAt(random.max, n) };
}

/**
 * A level passes when the bot clears it often enough, its median clear fits its length window, its
 * limits are in reach and random play wins as often as its place in the release allows.
 */
export function passes(
  stats: LevelStats,
  t: GenTables = genTables,
  def: Pick<LevelDef, 'number' | 'goal' | 'limits'>,
): boolean {
  const window = lengthOf(def.number, t);
  const min = def.goal.kind === 'break' ? window.breakMin : window.min;
  // A limit far above what the level needs can never matter.
  const inReach = (limit: number | null | undefined, median: number) =>
    limit === null || limit === undefined || limit <= median * LIMIT_REACH;
  const band = randomBand(def.number, t);
  const share = stats.randomWin;
  // Not measured yet: verifyLevel plays the random runs only once the rest passes.
  const inBand = !band || share === undefined || (share >= band.min && share <= band.max);
  return (
    inBand &&
    inReach(def.limits.maxDrops, stats.medianDrops) &&
    inReach(def.limits.maxSeconds, stats.medianSeconds) &&
    stats.clearRate >= t.verify.minClearRate &&
    stats.medianSeconds >= min &&
    stats.medianSeconds <= window.max
  );
}

/** The share of `runs` games that random play wins; gives up once it is sure to be above `max`. */
function randomWin(def: LevelDef, runs: number, max: number): number {
  let won = 0;
  for (let i = 0; i < runs && won <= max * runs; i++)
    if (playLevel(def, i + 1, 'random').won) won++;
  return won / runs;
}

/**
 * Play level `n` from attempt `start` on; the first attempt that passes ships. Rerolls are
 * deterministic, so the recorded attempt rebuilds the same level anywhere.
 */
export function verifyLevel(
  n: number,
  start = 0,
  t: GenTables = genTables,
  make: typeof makeLevel = makeLevel,
): VerifyResult {
  let last: LevelStats | null = null;
  for (let tried = 1; tried <= t.verify.maxAttempts; tried++) {
    const attempt = start + tried - 1;
    const def = make(n, attempt, t);
    // Stop an attempt as soon as too many runs are lost for it to reach the required rate.
    const needed = Math.ceil(t.verify.minClearRate * t.verify.runs - 1e-9);
    const runs: BotRun[] = [];
    for (
      let i = 0;
      i < t.verify.runs && runs.filter((r) => !r.won).length <= t.verify.runs - needed;
      i++
    )
      runs.push(playLevel(def, i + 1));
    const limits = limitsFor(def, summarize(runs), t);
    const limited = runs.map((r) => underLimits(r, limits, def.scoreMult));
    const stats = summarize(limited);
    const played = { ...def, limits };
    if (passes(stats, t, played)) {
      const band = randomBand(n, t);
      if (band && t.verify.random)
        stats.randomWin = randomWin(played, t.verify.random.runs, band.max);
      if (passes(stats, t, played))
        return {
          ok: true,
          tried,
          level: {
            number: n,
            attempt,
            def: played,
            stars: starRule(played, limited),
            bot: stats,
          },
        };
    }
    last = stats;
  }
  if (!last) throw new Error('verify.maxAttempts must be at least 1');
  return { ok: false, number: n, tried: t.verify.maxAttempts, last };
}
