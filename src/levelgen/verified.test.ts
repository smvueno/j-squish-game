import { describe, expect, it } from 'vitest';
import levelsJson from '../../data/levels/levels.json';
import { LIMIT_REACH, randomBand } from '../bot';
import { tuningHash } from '../content';
import {
  genTables,
  lengthOf,
  makeLevel,
  parseVerified,
  playableLevel,
  verifiedCount,
  varietyProblems,
  verifiedTuningHash,
} from './index';

describe('verified levels', () => {
  it('the stored levels were verified on the current canonical tuning', () => {
    // Fails after any change to data/tuning/canonical.json, the sim numbers or the throw numbers:
    // run `npm run levels:verify` and commit data/levels/levels.json.
    expect(verifiedTuningHash, 'canonical tuning changed: run npm run levels:verify').toBe(
      tuningHash,
    );
  });

  it('every level has a drop budget (a survive goal is one), and a clock with the timer', () => {
    for (const l of levelsJson.levels) {
      const { def } = playableLevel(l.number);
      expect(def.limits.maxDrops === null).toBe(def.goal.kind === 'survive');
      expect(def.limits.maxSeconds !== null).toBe(def.rules.some((r) => r.id === 'timer'));
    }
  });

  it('every limit is above the bot median run and within reach of it', () => {
    // Below it the level asks too much; far above, the limit could never matter.
    for (const l of levelsJson.levels) {
      const { maxDrops, maxSeconds } = l.def.limits;
      for (const [limit, median] of [
        [maxDrops, l.bot.medianDrops],
        [maxSeconds, l.bot.medianSeconds],
      ] as const) {
        if (limit === null) continue;
        expect(limit, `level ${String(l.number)}`).toBeGreaterThan(median);
        expect(limit, `level ${String(l.number)}`).toBeLessThanOrEqual(median * LIMIT_REACH);
      }
    }
  });

  it('random play wins less and less: nearly always at first, hardly ever at the end', () => {
    const share = (from: number, to: number) => {
      const some = levelsJson.levels.slice(from - 1, to).map((l) => l.bot.randomWin);
      return some.reduce((a, b) => a + b, 0) / some.length;
    };
    const slope = [share(1, 10), share(11, 20), share(21, 30), share(31, 40), share(41, 60)];
    expect(slope[0]).toBeGreaterThanOrEqual(0.9);
    // Each stretch is clearly harder than the one before, without a cliff.
    slope.slice(1).forEach((x, i) => {
      expect(x).toBeLessThan(slope[i] ?? 0);
      expect((slope[i] ?? 0) - x).toBeLessThan(0.5);
    });
    expect(slope[4]).toBeLessThan(0.1);
    for (const l of levelsJson.levels) {
      const band = randomBand(l.number) ?? { min: 0, max: 1 };
      expect(l.bot.randomWin, `level ${String(l.number)}`).toBeGreaterThanOrEqual(band.min);
      expect(l.bot.randomWin, `level ${String(l.number)}`).toBeLessThanOrEqual(band.max);
    }
  });

  it('levels 1 to 60 are verified, and nothing else', () => {
    expect(genTables.lastLevel).toBe(60);
    expect(verifiedCount()).toBe(genTables.lastLevel);
    expect(levelsJson.levels).toHaveLength(genTables.lastLevel);
  });

  it('the verified set is varied: no repeated neighbours, no overused combination', () => {
    expect(varietyProblems(levelsJson.levels.map((l) => playableLevel(l.number).def))).toEqual([]);
  });

  it('world 2 grows into the full chain: bigger goal fruit, a milestone at 40 and 50, a watermelon boss', () => {
    const goalTier = (n: number): number => {
      const g = playableLevel(n).def.goal;
      return g.kind === 'make' ? g.tier : 0;
    };
    const tiers = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, i) => goalTier(from + i));
    expect(Math.max(...tiers(1, 30))).toBeLessThanOrEqual(6);
    expect(Math.max(...tiers(31, 50))).toBeGreaterThan(6);
    expect(Math.max(...tiers(51, 59))).toBeGreaterThanOrEqual(8);
    expect(playableLevel(60).def.goal).toEqual({ kind: 'make', tier: 10, count: 1 });
    expect(playableLevel(40).def.milestone).toBe(true);
    expect(playableLevel(50).def.milestone).toBe(true);
    expect(levelsJson.levels.filter((l) => 'milestone' in l.def).map((l) => l.number)).toEqual([
      40, 50,
    ]);
    const boss = playableLevel(60).def;
    expect(boss.difficulty).toBe(Math.max(...levelsJson.levels.map((l) => l.def.difficulty)));
    expect(boss.rules.length).toBeGreaterThan(0);
  });

  it('world 2 mixes the rules, two together on hard levels', () => {
    const w2 = levelsJson.levels.slice(30).map((l) => l.def);
    const ids = new Set(w2.flatMap((d) => d.rules.map((r) => r.id)));
    expect([...ids].sort()).toEqual(['narrow-jar', 'timer', 'trapped']);
    expect(w2.some((d) => d.rules.length >= 2)).toBe(true);
  });

  it('trapped fruit: more blocks the further in, in every world, and break goals teach and return', () => {
    const uses = levelsJson.levels.flatMap((l) => {
      const p = playableLevel(l.number).def.rules.find((r) => r.id === 'trapped')?.params;
      // The finale has its own setup: as many blocks, bigger fruit in them, fewer hits.
      return p && l.number < genTables.lastLevel ? [{ n: l.number, p }] : [];
    });
    expect(uses[0]?.n).toBe(11);
    expect(uses.length).toBeGreaterThan(20);
    const { setPieces } = genTables.rush;
    const worlds = [uses.filter((u) => u.n <= 30), uses.filter((u) => u.n > 30)].map((w) =>
      w.filter((u) => !setPieces.includes(u.n)),
    );
    for (const world of worlds)
      world.slice(1).forEach(({ n, p }, i) => {
        const before = world[i]?.p ?? {};
        // Break levels bring blocks faster, so arrivals only compare with levels of the same sort.
        const breaks = (k: number) => playableLevel(k).def.goal.kind === 'break';
        const sort = world.slice(0, i + 1).filter((u) => breaks(u.n) === breaks(n));
        expect(p.every, `level ${String(n)} every`).toBeLessThanOrEqual(
          sort.at(-1)?.p.every ?? p.every ?? 0,
        );
        for (const key of ['start', 'layers', 'tier', 'cap'])
          expect(p[key], `level ${String(n)} ${key}`).toBeGreaterThanOrEqual(before[key] ?? 0);
      });
    // Much more in the later world's packed end than in the first's, and more than at the start.
    const [early, one, two] = [uses[0]?.p, worlds[0]?.at(-1)?.p, worlds[1]?.at(-1)?.p];
    expect(one?.start).toBeGreaterThanOrEqual(2 * (early?.start ?? 0));
    expect(two?.start).toBeGreaterThanOrEqual((one?.start ?? 0) + 4);
    // The last stretch always has blocks.
    for (let n = 51; n <= genTables.lastLevel; n++)
      expect(uses.some((u) => u.n === n) || n === genTables.lastLevel, `level ${String(n)}`).toBe(
        true,
      );
    expect(playableLevel(genTables.lastLevel).def.rules.map((r) => r.id)).toEqual(['trapped']);
    const count = (n: number) => {
      const { goal } = playableLevel(n).def;
      return goal.kind === 'break' ? goal.count : 0;
    };
    expect(playableLevel(11).def.goal.kind).toBe('break');
    for (const n of setPieces) expect(count(n), `level ${String(n)}`).toBeGreaterThan(count(11));
    expect(count(57)).toBeGreaterThanOrEqual(3 * count(11));
  });

  it('every stored definition is exactly what the generator builds from its number and attempt', () => {
    expect(levelsJson.generatorVersion).toBe(genTables.version);
    for (const l of levelsJson.levels) {
      // The limits are measured by the bot, so only they come from the file.
      expect({ ...makeLevel(l.number, l.attempt), limits: l.def.limits }).toEqual(l.def);
      expect(playableLevel(l.number).def).toEqual(l.def);
    }
  });

  it('every verified level cleared at the required rate inside its length window', () => {
    for (const l of levelsJson.levels) {
      expect(l.bot.clearRate).toBeGreaterThanOrEqual(genTables.verify.minClearRate);
      const { min, breakMin, max } = lengthOf(l.number);
      expect(l.bot.medianSeconds).toBeGreaterThanOrEqual(
        l.def.goal.kind === 'break' ? breakMin : min,
      );
      expect(l.bot.medianSeconds).toBeLessThanOrEqual(max);
    }
  });

  it('stars are strictly ordered and never easier than the goal, on every level', () => {
    expect(levelsJson.notes).toContain('two = 75% of the median');
    for (const l of levelsJson.levels) {
      const at = `level ${String(l.number)}`;
      const { two, three } = l.stars;
      const { goal } = l.def;
      expect(two, `${at}: two`).toBeGreaterThan(goal.kind === 'score' ? (goal.points ?? 0) : 0);
      expect(three, `${at}: three above two`).toBeGreaterThan(two);
      expect(playableLevel(l.number).stars).toEqual(l.stars);
    }
  });

  it('beyond the verified set a level is attempt 0, marked unverified', () => {
    const n = verifiedCount() + 1;
    expect(playableLevel(n)).toEqual({ def: makeLevel(n), stars: null, verified: false });
  });

  it('a set from another generator version is ignored', () => {
    const other = { generatorVersion: genTables.version + 1, levels: levelsJson.levels };
    expect(parseVerified(other, genTables).size).toBe(0);
  });
});

describe('score multiplier', () => {
  it('climbs inside each world and starts again at the next', () => {
    const mult = (n: number) => playableLevel(n).def.scoreMult;
    expect(mult(1)).toBe(1);
    expect(mult(30)).toBe(2);
    expect(mult(31)).toBe(1);
    for (let n = 2; n <= 30; n++) expect(mult(n)).toBeGreaterThanOrEqual(mult(n - 1));
    for (let n = 32; n <= 60; n++) expect(mult(n)).toBeGreaterThanOrEqual(mult(n - 1));
  });

  it('point targets never go down from one level to the next of its sort inside a world', () => {
    const last = new Map<string, { two: number; three: number }>();
    for (const l of levelsJson.levels) {
      const sort = `${String(l.def.world)} ${String(l.def.goal.kind === 'break')}`;
      const before = last.get(sort) ?? { two: 0, three: 0 };
      expect(l.stars.two, `level ${String(l.number)} two`).toBeGreaterThanOrEqual(before.two);
      expect(l.stars.three, `level ${String(l.number)} three`).toBeGreaterThanOrEqual(before.three);
      last.set(sort, l.stars);
    }
  });
});
