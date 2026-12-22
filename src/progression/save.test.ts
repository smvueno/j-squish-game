import { describe, expect, it } from 'vitest';
import { emptyProgress, nextLevel, recordResult } from './progress';
import { parseProgress, serializeProgress } from './save';

const won = { won: true, stars: 2, score: 900, drops: 40, gen: 2 };

describe('progress save', () => {
  it('round-trips through text', () => {
    const p = recordResult(recordResult(emptyProgress(), 1, won), 2, { ...won, stars: 3 });
    expect(parseProgress(serializeProgress(p))).toEqual(p);
    expect(nextLevel(parseProgress(serializeProgress(p)))).toBe(3);
  });

  it('starts fresh from nothing, junk or the wrong shape', () => {
    for (const text of [null, '', 'not json', '[]', '{"results":5}', 'null'])
      expect(parseProgress(text)).toEqual(emptyProgress());
  });

  it('skips bad records and clamps numbers', () => {
    const text = JSON.stringify({
      results: {
        '1': { cleared: true, stars: 9, bestScore: -4, bestDrops: null, tries: 2.7 },
        '2': 'oops',
        x: { cleared: true },
        '0': { cleared: true },
      },
    });
    expect(parseProgress(text)).toEqual({
      results: { 1: { cleared: true, stars: 3, bestScore: 0, bestDrops: null, tries: 2, gen: 0 } },
    });
  });
});
