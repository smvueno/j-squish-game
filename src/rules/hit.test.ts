import { describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { HIT_FALLOFF, carried } from './hit';

const r = fruitChain[2]?.radius ?? 0;
const at = (id: number, x: number, y: number) => ({ id, tier: 2, x, y });
/** A column of touching fruit: id 1 at the bottom. */
const column = (n: number) => Array.from({ length: n }, (_, i) => at(i + 1, 0, r + i * 2 * r));

describe('carried', () => {
  it('travels down a column, weaker at every fruit', () => {
    const got = carried(column(4), fruitChain, [4, 3], 20, 10);
    expect(got.get(4)).toBe(20);
    expect(got.get(3)).toBe(20);
    expect(got.get(2)).toBeCloseTo(20 * HIT_FALLOFF);
    expect(got.get(1)).toBeCloseTo(20 * HIT_FALLOFF ** 2);
  });

  it('starts at the lower of the two that hit, never goes up, and stops when too weak', () => {
    expect([...carried(column(4), fruitChain, [2], 20, 10).keys()].sort()).toEqual([1, 2]);
    const faded = carried(column(4), fruitChain, [4], 20, 20 * HIT_FALLOFF);
    expect([...faded.keys()].sort()).toEqual([3, 4]);
  });

  it('does not jump a gap', () => {
    const fruits = [at(1, 0, r), at(2, 0, r + 2 * r + 0.5)];
    expect([...carried(fruits, fruitChain, [2], 20, 10).keys()]).toEqual([2]);
  });
});
