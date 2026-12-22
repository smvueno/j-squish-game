import { describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { MOST_BLOCKS } from '../rules';
import { genTables, lengthOf, levelSeed, makeLevel, newPowerupAt, rushOf, waveOf } from './index';

const rushSetPiece = () => genTables.rush.setPieces.at(-1) ?? 0;
const levels = Array.from({ length: 60 }, (_, i) => makeLevel(i + 1));

describe('makeLevel', () => {
  it('same number, version and attempt always give the same level', () => {
    expect(makeLevel(17)).toEqual(makeLevel(17));
    expect(makeLevel(17, 3)).toEqual(makeLevel(17, 3));
    expect(makeLevel(17, 3)).not.toEqual(makeLevel(17, 4));
    expect(levelSeed(1, 17, 0)).not.toBe(levelSeed(2, 17, 0));
  });

  it('a level is plain data (JSON round trip keeps it)', () => {
    const def = makeLevel(23);
    expect(JSON.parse(JSON.stringify(def))).toEqual(def);
  });

  it('difficulty comes in waves: two easier, then one hard', () => {
    expect(levels.slice(0, 9).map((l) => l.wave)).toEqual([
      'easy',
      'easy',
      'hard',
      'easy',
      'easy',
      'hard',
      'easy',
      'easy',
      'hard',
    ]);
    for (const n of [3, 6, 9, 12, 27]) {
      const [a, b, hard] = [levels[n - 3], levels[n - 2], levels[n - 1]];
      expect(hard?.difficulty).toBeGreaterThan(a?.difficulty ?? 1);
      expect(hard?.difficulty).toBeGreaterThan(b?.difficulty ?? 1);
      expect(levels[n]?.difficulty).toBeLessThan(hard?.difficulty ?? 0);
    }
  });

  it('a boss ends every world', () => {
    expect(levels[29]?.wave).toBe('boss');
    expect(levels[59]?.wave).toBe('boss');
    expect(levels[30]?.world).toBe(2);
    expect(levels.filter((l) => l.wave === 'boss')).toHaveLength(2);
  });

  it('a milestone is a hard beat inside a world (40 and 50), and a boss is never one', () => {
    const marked = levels.filter((l) => l.milestone).map((l) => l.number);
    expect(marked).toEqual(genTables.difficulty.milestones.levels);
    expect(marked).toEqual([40, 50]);
    for (const n of marked) {
      expect(levels[n - 1]?.difficulty).toBeGreaterThan(levels[n - 2]?.difficulty ?? 1);
      expect(levels[n - 1]?.difficulty).toBeGreaterThan(levels[n]?.difficulty ?? 1);
    }
    expect(levels[29]?.milestone).toBeUndefined();
    expect(levels[59]?.milestone).toBeUndefined();
  });

  it('world 2 is harder than world 1 and its boss is the hardest level', () => {
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const [w1, w2] = [levels.slice(0, 30), levels.slice(30)].map((w) =>
      mean(w.map((l) => l.difficulty)),
    );
    expect(w2).toBeGreaterThan(w1 ?? 1);
    expect(Math.max(...levels.map((l) => l.difficulty))).toBe(levels[59]?.difficulty);
    expect(levels[59]?.goal).toEqual({ kind: 'make', tier: 10, count: 1 });
  });

  it('early levels use only the first fruits, for drops and goals', () => {
    for (const l of levels.slice(0, 10)) {
      expect(l.spawnWeights.length).toBeLessThanOrEqual(3);
      if (l.goal.kind === 'make') expect(l.goal.tier).toBeLessThan(6);
      if (l.goal.kind === 'clear') expect(Math.max(...l.goal.tiers)).toBeLessThan(6);
    }
    for (const l of levels) {
      expect(l.spawnWeights.every((w) => w > 0)).toBe(true);
      expect(l.spawnWeights.length).toBeLessThan(fruitChain.length);
    }
  });

  it('each rule debuts on its level, and none appears before it', () => {
    for (const r of genTables.rules) {
      expect(levels[r.from - 1]?.rules.map((u) => u.id)).toContain(r.id);
      for (const l of levels.slice(0, r.from - 1))
        expect(l.rules.map((u) => u.id)).not.toContain(r.id);
    }
  });

  it('rules respect their exclusions and the wave limit', () => {
    for (const l of levels) {
      const ids = l.rules.map((u) => u.id);
      // A rule every late level has comes on top of the wave's room.
      const extra = genTables.rules.filter((r) => r.always && l.number >= r.always).length;
      expect(ids.length).toBeLessThanOrEqual(
        genTables.maxRules[l.milestone ? 'hard' : l.wave] + extra,
      );
      expect(new Set(ids).size).toBe(ids.length);
      for (const r of genTables.rules) {
        if (ids.includes(r.id)) for (const x of r.excludes) expect(ids).not.toContain(x);
      }
      if (l.goal.kind === 'clear') expect(ids).not.toContain('trapped');
    }
  });

  it('every level aims inside its length window; its limits come with the verified set', () => {
    for (const l of levels) {
      expect(l.limits).toEqual({ maxDrops: null, maxSeconds: null });
      const { min, breakMin, max } = lengthOf(l.number);
      expect(l.expected.seconds).toBeGreaterThanOrEqual(
        Math.floor(l.goal.kind === 'break' ? breakMin : min),
      );
      expect(l.expected.seconds).toBeLessThanOrEqual(Math.ceil(max));
    }
  });

  it('clear goals put different target fruits that fit on the floor', () => {
    // The shipped tables give clear goals no weight (they finish too fast); force them here.
    const t = {
      ...genTables,
      intro: [],
      length: {
        ...genTables.length,
        points: genTables.length.points.map((p) => ({ ...p, min: 20 })),
      },
      bands: genTables.bands.map((b) => ({
        ...b,
        goals: { make: 0, score: 0, survive: 0, clear: 1, break: 0 },
      })),
    };
    const clears = Array.from({ length: 30 }, (_, i) => makeLevel(i + 1, 0, t));
    for (const l of clears) {
      expect(l.goal.kind).toBe('clear');
      const tiers = l.targets?.tiers ?? [];
      expect(l.goal).toEqual({ kind: 'clear', tiers: [...tiers].sort((a, b) => a - b) });
      expect(new Set(tiers).size).toBe(tiers.length);
      const width = l.rules.find((u) => u.id === 'narrow-jar')?.params.width ?? 6.4;
      const used = tiers.reduce((s, x) => s + 2 * (fruitChain[x]?.radius ?? 99) + t.targetGap, 0);
      expect(used).toBeLessThanOrEqual(width);
    }
  });

  it('falls back to a make goal when no other kind fits', () => {
    const t = {
      ...genTables,
      intro: [],
      // A window no clear goal can reach.
      length: {
        ...genTables.length,
        points: genTables.length.points.map((p) => ({ ...p, min: 120, max: 240 })),
      },
      bands: genTables.bands.map((b) => ({
        ...b,
        goals: { make: 0, score: 0, survive: 0, clear: 1, break: 0 },
      })),
    };
    expect(makeLevel(5, 0, t).goal.kind).toBe('make');
  });

  it("the length curve: quick wins first, today's length by level 17, longer later", () => {
    for (let n = 1; n <= 10; n++) {
      const expected = levels[n - 1]?.expected ?? { seconds: 0, drops: 0 };
      expect(expected.seconds, `level ${String(n)} seconds`).toBeGreaterThanOrEqual(25);
      expect(expected.seconds, `level ${String(n)} seconds`).toBeLessThanOrEqual(50);
      expect(expected.drops, `level ${String(n)} drops`).toBeGreaterThanOrEqual(17);
      expect(expected.drops, `level ${String(n)} drops`).toBeLessThanOrEqual(40);
    }
    const aims = levels.map((l) => lengthOf(l.number).min);
    expect(aims).toEqual([...aims].sort((a, b) => a - b));
    expect(lengthOf(17).aim).toBeGreaterThanOrEqual(150);
    expect(lengthOf(59).aim).toBeGreaterThan(lengthOf(29).aim);
  });

  it("the first ten levels teach one thing each, in the data's order", () => {
    expect(levels.slice(0, 10).map((l) => l.goal.kind)).toEqual(genTables.intro);
    for (let n = 2; n <= 10; n++)
      expect(levels[n - 1]?.goal.kind).not.toBe(levels[n - 2]?.goal.kind);
  });

  it("each world unlocks one more power-up, in the data's order", () => {
    expect(genTables.powerups).toEqual(['radish', 'potato', 'tomato', 'pea', 'cabbage', 'onion']);
    for (const l of levels)
      expect(l.powerups, `level ${String(l.number)}`).toEqual(genTables.powerups.slice(0, l.world));
    expect(makeLevel(1).powerups).toEqual(['radish']);
    expect(newPowerupAt(1)).toBe('radish');
    expect(newPowerupAt(31)).toBe('potato');
    expect(newPowerupAt(2)).toBeNull();
    expect(newPowerupAt(30)).toBeNull();
  });

  it('the rush: none in a first half, climbing in the second, higher per world, full at set pieces', () => {
    const { rush } = genTables;
    for (let n = 1; n <= 15; n++) expect([rushOf(n), rushOf(30 + n)]).toEqual([0, 0]);
    expect(rushOf(22)).toBeGreaterThan(0);
    expect(rushOf(29)).toBeGreaterThan(rushOf(22));
    expect(rushOf(59)).toBeGreaterThan(rushOf(29));
    // The finale is hard enough by its goal.
    expect(rushOf(60)).toBe(0);
    for (const n of rush.setPieces) {
      expect(rushOf(n)).toBeGreaterThan(rushOf(n + 1));
      expect(levels[n - 1]?.goal.kind, `level ${String(n)}`).toBe('break');
      for (const near of [n - 2, n]) expect(levels[near]?.goal.kind).not.toBe('break');
    }
  });

  it('a rushed level packs more blocks in, faster, and never past the body cap', () => {
    const trap = (n: number): Readonly<Record<string, number>> =>
      levels[n - 1]?.rules.find((u) => u.id === 'trapped')?.params ?? {};
    const [calm, packed] = [trap(11), trap(rushSetPiece())];
    expect(packed.start).toBeGreaterThanOrEqual(2 * (calm.start ?? Infinity));
    expect(packed.every).toBeLessThan(calm.every ?? 0);
    for (const l of levels) {
      const p = l.rules.find((u) => u.id === 'trapped')?.params;
      if (!p) continue;
      expect(p.cap, `level ${String(l.number)}`).toBeLessThanOrEqual(MOST_BLOCKS);
      expect(p.start).toBeLessThanOrEqual(p.cap ?? 0);
      expect(p.layers).toBeLessThanOrEqual(3);
    }
  });

  it('waveOf follows the data pattern', () => {
    expect(waveOf(1)).toBe('easy');
    expect(waveOf(3)).toBe('hard');
    expect(waveOf(30)).toBe('boss');
  });
});
