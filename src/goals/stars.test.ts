import { describe, expect, it } from 'vitest';
import { nextStar, runStars, starTier, type StarRule } from './index';

const rule: StarRule = { two: 500, three: 600 };
const reading = (score: number) => ({ dropsLeft: 3, secondsLeft: null, score });

describe('stars', () => {
  it('rise with the score', () => {
    expect([0, 499, 500, 599, 600, 900].map((s) => starTier(rule, s))).toEqual([1, 1, 2, 2, 3, 3]);
  });

  it('none for a loss, one for a win on a level without a rule', () => {
    expect(runStars(false, rule, reading(900)).stars).toBe(0);
    expect(runStars(true, null, reading(900)).stars).toBe(1);
    expect(runStars(true, rule, reading(550))).toMatchObject({ stars: 2, next: { tier: 3 } });
  });

  it('the next star: its tier, the score and the gap', () => {
    expect(nextStar(rule, 400)).toEqual({ tier: 2, need: 500, short: 100 });
    expect(nextStar(rule, 580)).toEqual({ tier: 3, need: 600, short: 20 });
    expect(nextStar(rule, 600)).toBeNull();
  });
});
