import { describe, expect, it } from 'vitest';
import { starTier, type GoalDef, type StarRule } from '../goals';
import { playableLevel, type LevelDef } from '../levelgen';
import { bestLine, MIN_GAP, starLine, type LinePlan } from './line-plan';

const base = playableLevel(1).def;
const level = (goal: GoalDef): LevelDef => ({ ...base, goal });
const must = (p: LinePlan | null): LinePlan => {
  if (!p) throw new Error('no line');
  return p;
};
const lit = (p: LinePlan, v: number) => p.marks.filter((m) => v >= m.value).length;
const spots = (p: LinePlan) => p.marks.map((m) => m.at);

const points: StarRule = { two: 600, three: 1000 };
const make: GoalDef = { kind: 'make', tier: 5, count: 5 };

describe('the progress line, mode by mode', () => {
  it('make: fills from the first star to the third', () => {
    const p = must(starLine(level(make), points));
    expect(spots(p)).toEqual([0, 0.6, 1]);
    expect([0, 599, 600, 1000].map((v) => lit(p, v))).toEqual([1, 1, 2, 3]);
    expect(p.place(300)).toBeCloseTo(0.3);
    expect(p.place(5000)).toBe(1);
  });

  it('score goal: the first star waits at the goal', () => {
    const p = must(starLine(level({ kind: 'score', points: 400 }), points));
    expect(spots(p)).toEqual([0.4, 0.6, 1]);
    expect([399, 400].map((v) => lit(p, v))).toEqual([0, 1]);
  });

  it('every other goal: the first star is the goal itself and stands at the start', () => {
    const goals: GoalDef[] = [
      { kind: 'survive', drops: 110 },
      { kind: 'break', count: 18 },
      { kind: 'clear', tiers: [1, 2] },
    ];
    for (const goal of goals)
      expect(spots(must(starLine(level(goal), points)))).toEqual([0, 0.6, 1]);
  });

  it('a level without a star rule has no line', () => {
    expect(starLine(level(make), null)).toBeNull();
  });

  it('endless: leads to the best, and past it the mark slides back', () => {
    expect(bestLine(0, 50)).toBeNull();
    const before = must(bestLine(2000, 500));
    expect(before.marks).toEqual([{ kind: 'best', value: 2000, at: 1 }]);
    expect(before.place(500)).toBe(0.25);
    expect(lit(before, 500)).toBe(0);
    const after = must(bestLine(2000, 4000));
    expect(after.marks[0]?.at).toBe(0.5);
    expect(after.place(4000)).toBe(1);
    expect(lit(after, 4000)).toBe(1);
  });
});

describe('every level that ships', () => {
  it('lights the stars the run would get, keeps them apart, and passes each exactly at its value', () => {
    for (let n = 1; n <= 60; n++) {
      const { def, stars } = playableLevel(n);
      if (!stars) throw new Error(`level ${String(n)} has no star rule`);
      const p = must(starLine(def, stars));
      const at = spots(p);
      expect((at[1] ?? 0) - (at[0] ?? 0), `level ${String(n)}`).toBeGreaterThanOrEqual(
        MIN_GAP - 1e-9,
      );
      expect((at[2] ?? 0) - (at[1] ?? 0)).toBeGreaterThanOrEqual(MIN_GAP - 1e-9);
      expect(at[2]).toBeLessThanOrEqual(1);
      let last = -1;
      for (let v = 0; v <= stars.three * 1.5; v += stars.three / 97) {
        expect(p.place(v)).toBeGreaterThanOrEqual(last);
        last = p.place(v);
        for (const m of p.marks) expect(p.place(v) >= m.at - 1e-9).toBe(v >= m.value - 1e-9);
        // Below its own goal a points goal has not earned the first star yet.
        const first = p.marks[0]?.value ?? 0;
        expect(lit(p, v)).toBe(v < first ? 0 : starTier(stars, v));
      }
    }
  });
});
