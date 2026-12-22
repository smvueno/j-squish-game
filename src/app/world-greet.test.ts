import { describe, expect, it } from 'vitest';
import { firstLevelOf, lastLevel } from '../trail';
import { newWorldAt } from './world-greet';

const unseen = () => false;
const first = firstLevelOf(2);
const record = { stars: 1, score: 1, drops: 1, gen: 1 };

describe('new world moment', () => {
  it('comes on first reaching a later world', () => {
    expect(newWorldAt(first, null, unseen)).toBe(2);
  });
  it('never comes for the first world, mid-world levels or past the trail', () => {
    expect(newWorldAt(1, null, unseen)).toBeNull();
    expect(newWorldAt(first + 1, null, unseen)).toBeNull();
    expect(newWorldAt(lastLevel() + 1, null, unseen)).toBeNull();
  });
  it('comes only once, and not for a level already played', () => {
    expect(newWorldAt(first, null, (id) => id === 'world-2')).toBeNull();
    expect(newWorldAt(first, record as never, unseen)).toBeNull();
  });
});
