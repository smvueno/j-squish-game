import { describe, expect, it } from 'vitest';
import { makeLevel, playableLevel } from './index';
import { MAX_SAME_COMBO, varietyFixes, varietyProblems } from './variety';
import type { LevelDef } from './types';

const withNumber = (d: LevelDef, number: number): LevelDef => ({ ...d, number });

describe('variety check', () => {
  const base = makeLevel(40, 0);
  const a = { ...base, goal: { kind: 'survive', drops: 100 }, rules: [] } as LevelDef;

  it('flags two neighbours with the same goal type and rules', () => {
    const set = [withNumber(a, 40), withNumber(a, 41)];
    expect(varietyProblems(set)).toHaveLength(1);
    expect(varietyFixes(set)).toEqual([41]);
  });

  it('accepts a different goal or different rules next door', () => {
    const score = { ...a, goal: { kind: 'score', points: 500 } } as LevelDef;
    expect(varietyProblems([withNumber(a, 40), withNumber(score, 41)])).toEqual([]);
  });

  it('flags a combination used more than the allowed number of times, and rerolls the last users', () => {
    const other = { ...a, goal: { kind: 'score', points: 500 } } as LevelDef;
    const set = Array.from({ length: 2 * (MAX_SAME_COMBO + 1) }, (_, i) =>
      withNumber(i % 2 === 0 ? a : other, 31 + i),
    );
    expect(varietyProblems(set).some((p) => p.includes('times'))).toBe(true);
    expect(varietyFixes(set).length).toBeGreaterThan(0);
  });

  it('leaves a set piece alone and rerolls another user of the combination', () => {
    const set = [withNumber(a, 40), withNumber(a, 41)];
    expect(varietyFixes(set, [41])).toEqual([40]);
  });

  it('never rerolls levels 1 to 10: their few old repeats are the only ones it has', () => {
    const w1 = Array.from({ length: 10 }, (_, i) => playableLevel(i + 1).def);
    expect(varietyProblems(w1)).toEqual([]);
    expect(varietyFixes(w1)).toEqual([]);
  });
});
