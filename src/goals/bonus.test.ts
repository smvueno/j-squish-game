import { describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { dropBonus, endBonus, endlessResult, fruitBonus, goalsTuning, scoreParts } from './index';

describe('end-of-level bonus', () => {
  it('has a value for every tier, rising with the tier, steeply', () => {
    const t = goalsTuning.bonus;
    expect(t).toHaveLength(fruitChain.length);
    for (let i = 1; i < t.length; i++) expect(t[i]).toBeGreaterThanOrEqual(t[i - 1] ?? 0);
    expect(t[0]).toBeLessThanOrEqual(2);
    expect(t.at(-1)).toBeGreaterThan(50 * (t[0] ?? 1));
  });

  it('a jar of small fruit pays less than one big fruit', () => {
    const tiers = Array.from({ length: 30 }, () => 1);
    expect(endBonus(true, { tiers, dropsLeft: null }, 1)).toBeLessThan(fruitBonus(8, 1));
  });

  it('pays every fruit and every unused drop, with the level multiplier, as the numbers shown', () => {
    expect(fruitBonus(2, 1.5, [1, 3, 11])).toBe(17);
    expect(dropBonus(1)).toBe(goalsTuning.dropPoints);
    expect(dropBonus(1.3)).toBe(Math.round(goalsTuning.dropPoints * 1.3));
    const fruit = fruitBonus(2, 1.3) + 2 * fruitBonus(5, 1.3);
    expect(endBonus(true, { tiers: [2, 5, 5], dropsLeft: 4 }, 1.3)).toBe(
      fruit + 4 * dropBonus(1.3),
    );
    expect(endBonus(true, { tiers: [2, 5, 5], dropsLeft: null }, 1.3)).toBe(fruit);
    expect(endBonus(true, { tiers: [], dropsLeft: 0 }, 2)).toBe(0);
  });

  it('a loss pays nothing', () => {
    expect(endBonus(false, { tiers: [5, 9, 10], dropsLeft: 9 }, 2)).toBe(0);
  });

  it('a tier past the table pays the last one', () => {
    expect(fruitBonus(99, 1)).toBe(goalsTuning.bonus.at(-1));
  });
});

describe('endless end bonus', () => {
  it('pays every fruit left by the same table, without a multiplier, into the final score', () => {
    const tiers = [0, 3, 3, 7];
    const bonus = endBonus(true, { tiers, dropsLeft: null }, 1);
    expect(bonus).toBeGreaterThan(0);
    expect(endlessResult(500, tiers)).toEqual({ bonus, score: 500 + bonus });
    expect(endlessResult(500, [])).toEqual({ bonus: 0, score: 500 });
    // After board clears the leftovers count at the multiplier too.
    expect(endlessResult(500, tiers, 4)).toEqual({ bonus: bonus * 4, score: 500 + bonus * 4 });
  });
});

describe('the parts of a final score', () => {
  it('add up to it: the merges, the unused drops, the fruit left', () => {
    const left = { tiers: [1, 4], dropsLeft: 10 };
    const bonus = endBonus(true, left, 1.3);
    const parts = scoreParts(2000 + bonus, bonus, 10, 1.3);
    expect(parts.drops).toEqual({ n: 10, each: dropBonus(1.3) });
    expect(parts.merges).toBe(2000);
    expect(parts.merges + 10 * dropBonus(1.3) + parts.fruit).toBe(2000 + bonus);
    expect(parts.fruit).toBe(fruitBonus(1, 1.3) + fruitBonus(4, 1.3));
  });

  it('name no drops when none were left or there was no budget', () => {
    expect(scoreParts(100, 0, 0, 2).drops).toBeNull();
    expect(scoreParts(100, 0, null, 2).drops).toBeNull();
  });
});
