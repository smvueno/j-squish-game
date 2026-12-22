import { beforeAll, describe, expect, it } from 'vitest';
import { dropBonus } from '../goals';
import { genTables, makeLevel } from '../levelgen';
import { initPhysics } from '../sim';
import {
  LIMIT_REACH,
  limitsFor,
  monotonicStars,
  passes,
  playLevel,
  randomBand,
  starRule,
  summarize,
  underLimits,
  verifyLevel,
  type BotRun,
  type VerifiedLevel,
} from './index';

beforeAll(initPhysics);

const run = (won: boolean, seconds: number, drops: number, score = 0): BotRun => ({
  won,
  reason: won ? null : 'overflow',
  blocks: 0,
  seconds,
  drops,
  score,
  bonus: 0,
  arrived: 0,
  lost: 0,
  used: 0,
  usedBy: {},
  peakFill: 0.5,
});

describe('summarize and passes', () => {
  const runs = [run(true, 150, 100), run(true, 130, 90), run(false, 80, 50), run(true, 170, 110)];

  it('clear rate, medians over clears and losses', () => {
    expect(summarize(runs)).toEqual({
      runs: 4,
      clearRate: 0.75,
      medianSeconds: 150,
      medianDrops: 100,
      seconds: [130, 170],
      peakFill: 0.5,
      losses: { overflow: 1 },
    });
  });

  it('needs the clear rate and a median inside the length window of its level', () => {
    const long = {
      number: 30,
      goal: makeLevel(30).goal,
      limits: { maxDrops: null, maxSeconds: null },
    };
    expect(passes(summarize(runs), genTables, long)).toBe(true);
    expect(passes(summarize([...runs, run(false, 1, 1), run(false, 1, 1)]), genTables, long)).toBe(
      false,
    );
    expect(passes(summarize([run(true, 60, 40)]), genTables, long)).toBe(false);
    expect(passes(summarize([run(true, 300, 200)]), genTables, long)).toBe(false);
  });

  it('stars from the bot: 75% of the median score for two, the best run for three', () => {
    const scored = [500, 700, 600, 9000].map((score, i) => run(i < 3, 150, 100, score));
    expect(starRule(makeLevel(1), scored)).toEqual({ two: 450, three: 700 });
    // Three is above two even when every run is the same.
    const same = [run(true, 150, 100, 10), run(true, 150, 100, 10)];
    expect(starRule(makeLevel(1), same)).toEqual({ two: 10, three: 20 });
  });

  it('a star on a points goal sits above the goal, however low the bot scored', () => {
    const def = { ...makeLevel(1), goal: { kind: 'score' as const, points: 1200 } };
    const rule = starRule(def, [run(true, 150, 100, 1200), run(true, 150, 100, 1210)]);
    expect(rule.two).toBeGreaterThan(1200);
    expect(rule.three).toBeGreaterThan(rule.two);
  });
});

describe('star targets inside a world', () => {
  it('never go down, never above what the bot reached, never under a points goal', () => {
    const level = (number: number, two: number, three: number, points?: number): VerifiedLevel => ({
      number,
      attempt: 0,
      def: {
        ...makeLevel(number),
        ...(points ? { goal: { kind: 'score' as const, points } } : {}),
      },
      stars: { two, three },
      bot: summarize([]),
    });
    const levels = [
      level(1, 100, 200),
      level(2, 400, 900, 380),
      level(3, 300, 800),
      level(4, 500, 700),
    ];
    monotonicStars(levels);
    expect(levels.map((l) => l.stars)).toEqual([
      { two: 100, three: 200 },
      { two: 390, three: 700 },
      { two: 390, three: 700 },
      { two: 500, three: 700 },
    ]);
  });

  it('a level about breaking blocks does not pull the others down, nor they it', () => {
    const level = (number: number, two: number, broken = false): VerifiedLevel => ({
      number,
      attempt: 0,
      def: {
        ...makeLevel(number),
        goal: broken ? { kind: 'break', count: 3 } : { kind: 'make', tier: 3, count: 1 },
      },
      stars: { two, three: two * 2 },
      bot: summarize([]),
    });
    const levels = [level(31, 500), level(32, 600), level(33, 200, true), level(34, 700)];
    levels.push(level(35, 300, true));
    monotonicStars(levels);
    expect(levels.map((l) => l.stars.two)).toEqual([500, 600, 200, 700, 300]);
  });
});

describe('limits', () => {
  const stats = summarize([run(true, 150, 100)]);
  const timer = { rules: [{ id: 'timer' as const, params: {} }] };

  it('a budget for every goal but survive, a clock with the timer, tighter further in', () => {
    const make = { ...makeLevel(1), rules: [] };
    const early = limitsFor(make, stats);
    expect(early.maxSeconds).toBeNull();
    expect((early.maxDrops ?? 1) % 5).toBe(0);
    const late = limitsFor({ ...make, ...timer, number: 30 }, stats);
    expect(late.maxDrops).toBeGreaterThan(100);
    expect(late.maxDrops).toBeLessThan(early.maxDrops ?? 0);
    expect(late.maxSeconds).toBeGreaterThan(150);
    const survive = { ...make, goal: { kind: 'survive' as const, drops: 100 } };
    expect(limitsFor(survive, stats)).toEqual({ maxDrops: null, maxSeconds: null });
  });

  it('a run past a limit is lost; inside it, every drop left pays', () => {
    const r = { ...run(true, 150, 100, 500), bonus: 40 };
    const at = (maxDrops: number | null, maxSeconds: number | null) =>
      underLimits(r, { maxDrops, maxSeconds }, 1.5);
    expect(at(null, null)).toEqual(r);
    expect(at(110, 200)).toMatchObject({ won: true, score: 500 + 10 * dropBonus(1.5) });
    expect(at(100, null)).toMatchObject({ won: true, score: 500 });
    expect(at(99, null)).toMatchObject({ won: false, reason: 'outOfDrops', score: 460, bonus: 0 });
    expect(at(110, 150)).toMatchObject({ won: false, reason: 'outOfTime' });
  });

  it('is exactly the run the bot plays with the limits on', () => {
    const def = makeLevel(3);
    const free = playLevel(def, 1);
    for (const maxDrops of [free.drops + 7, free.drops, free.drops - 1]) {
      const limits = { maxDrops, maxSeconds: null };
      const real = playLevel({ ...def, limits }, 1);
      const { won, reason, score } = underLimits(free, limits, def.scoreMult);
      expect({ won: real.won, reason: real.reason }).toEqual({ won, reason });
      if (won) expect(real.score).toBe(score);
    }
  });
});

describe('random play', () => {
  it('the band falls from sure wins to almost none, and a hard beat may be harder', () => {
    const band = (n: number) => randomBand(n) ?? { min: 0, max: 0 };
    expect(band(1).min).toBeGreaterThanOrEqual(0.8);
    for (let n = 2; n <= 60; n++) expect(band(n).max).toBeLessThanOrEqual(band(n - 1).max);
    expect(band(60).max).toBeLessThanOrEqual(0.1);
    expect(band(25).min).toBeGreaterThan(0);
    for (const n of [23, 30]) expect(band(n).min).toBe(0);
  });

  it('a level outside its band does not pass', () => {
    const def = { ...makeLevel(29), limits: { maxDrops: 120, maxSeconds: null } };
    const at = (randomWin: number) =>
      passes({ ...summarize([run(true, 150, 100)]), randomWin }, genTables, def);
    expect([0, 0.2, 0.9].map(at)).toEqual([false, true, false]);
  });
});

describe('limits in reach', () => {
  it('refuses a limit the median run is nowhere near, so none is ever shown', () => {
    // Medians: 100 drops, 150 seconds.
    const stats = summarize([run(true, 150, 100)]);
    // Level 30: its window holds the 150-second median.
    const def = (maxDrops: number | null, maxSeconds: number | null) => ({
      number: 30,
      goal: { kind: 'survive' as const, drops: 1 },
      limits: { maxDrops, maxSeconds },
    });
    expect(passes(stats, genTables, def(100 * LIMIT_REACH, 150 * LIMIT_REACH))).toBe(true);
    expect(passes(stats, genTables, def(100 * LIMIT_REACH + 1, null))).toBe(false);
    expect(passes(stats, genTables, def(null, 150 * LIMIT_REACH + 1))).toBe(false);
  });
});

describe('verifyLevel', () => {
  const quick = { ...genTables, verify: { ...genTables.verify, runs: 2, maxAttempts: 2 } };

  it('ships the first attempt that passes', () => {
    // A few points to reach, in one run: what is checked is which attempt ships, not the play.
    const tables = {
      ...quick,
      length: { ...quick.length, points: quick.length.points.map((p) => ({ ...p, min: 0 })) },
      verify: { ...quick.verify, runs: 1, random: null },
    };
    const short: typeof makeLevel = (...args) => ({
      ...makeLevel(...args),
      goal: { kind: 'score', points: 20 },
    });
    const r = verifyLevel(1, 0, tables, short);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.level.attempt).toBe(0);
      expect(r.level.def).toEqual({ ...short(1, 0, tables), limits: r.level.def.limits });
      expect(r.level.def.limits.maxDrops).toBeGreaterThan(0);
    }
  });

  it('rerolls deterministically and reports a level that never passes', () => {
    const never = { ...quick, verify: { ...quick.verify, minClearRate: 1.1 } };
    const r = verifyLevel(2, 3, never);
    expect(r).toMatchObject({ ok: false, number: 2, tried: 2 });
  });
});
