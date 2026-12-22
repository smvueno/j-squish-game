import { describe, expect, it } from 'vitest';
import {
  emptyProgress,
  isUnlocked,
  lastLevel,
  levelAfter,
  nextLevel,
  recordResult,
  releaseComplete,
  totalStars,
} from './index';

const win = (stars: number, score: number, drops: number) => ({
  won: true,
  stars,
  score,
  drops,
  gen: 2,
});
const loss = { won: false, stars: 0, score: 900, drops: 40, gen: 2 };

describe('progression', () => {
  it('starts at level 1 with only level 1 open', () => {
    const p = emptyProgress();
    expect(nextLevel(p)).toBe(1);
    expect(isUnlocked(p, 1)).toBe(true);
    expect(isUnlocked(p, 2)).toBe(false);
  });

  it('a clear opens the next level; a loss counts as a try only', () => {
    let p = recordResult(emptyProgress(), 1, loss);
    expect(nextLevel(p)).toBe(1);
    expect(p.results[1]).toEqual({
      cleared: false,
      stars: 0,
      bestScore: 0,
      bestDrops: null,
      tries: 1,
      gen: 2,
    });
    p = recordResult(p, 1, win(2, 500, 90));
    expect(nextLevel(p)).toBe(2);
    expect(isUnlocked(p, 2)).toBe(true);
    expect(isUnlocked(p, 3)).toBe(false);
  });

  it('keeps the best of each result and never loses a clear', () => {
    let p = recordResult(emptyProgress(), 1, win(2, 500, 90));
    p = recordResult(p, 1, win(3, 450, 80));
    p = recordResult(p, 1, loss);
    expect(p.results[1]).toEqual({
      cleared: true,
      stars: 3,
      bestScore: 500,
      bestDrops: 80,
      tries: 3,
      gen: 2,
    });
    expect(totalStars(p)).toBe(3);
  });

  it('does not change the old progress (results are values)', () => {
    const before = emptyProgress();
    recordResult(before, 1, win(1, 1, 1));
    expect(before.results).toEqual({});
  });

  it('refuses a result for a level that is not open', () => {
    expect(() => recordResult(emptyProgress(), 3, win(1, 1, 1))).toThrow();
  });
});

describe('end of the release', () => {
  const cleared = (upTo: number) => {
    let p = emptyProgress();
    for (let n = 1; n <= upTo; n++)
      p = recordResult(p, n, { won: true, stars: 1, score: 1, drops: 1, gen: 1 });
    return p;
  };

  it('level 60 is the last level; after it there is no next level', () => {
    expect(lastLevel).toBe(60);
    expect(levelAfter(59)).toEqual({ kind: 'level', level: 60 });
    expect(levelAfter(60)).toEqual({ kind: 'complete' });
  });

  it('with levels 1 to 59 cleared level 60 opens; the release is complete once 60 is cleared', () => {
    expect(nextLevel(cleared(59))).toBe(60);
    expect(releaseComplete(cleared(59))).toBe(false);
    const done = cleared(60);
    expect(releaseComplete(done)).toBe(true);
    expect(nextLevel(done)).toBe(60);
    expect(isUnlocked(done, 61)).toBe(false);
    expect(() =>
      recordResult(done, 61, { won: true, stars: 1, score: 1, drops: 1, gen: 1 }),
    ).toThrow();
  });
});
