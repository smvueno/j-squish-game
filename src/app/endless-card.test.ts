import { describe, expect, it } from 'vitest';
import { endlessCard } from './endless-card';

describe('the endless result card', () => {
  const setup = (score: number, oldBest: number) => {
    const shown: number[] = [];
    let cheers = 0;
    const card = endlessCard(
      score,
      oldBest,
      (n) => shown.push(n),
      () => cheers++,
    );
    return { card, shown, cheers: () => cheers };
  };

  it('counts up to the final score and settles on it', () => {
    const s = setup(900, 1000);
    s.card.progress(0.5);
    s.card.settle();
    expect(s.shown).toEqual([450, 900]);
    expect(s.cheers()).toBe(0);
  });

  it('a new best is celebrated once, when the count passes the old one', () => {
    const s = setup(2000, 1000);
    s.card.progress(0.4);
    expect(s.cheers()).toBe(0);
    s.card.progress(0.8);
    s.card.settle();
    expect(s.cheers()).toBe(1);
  });
});
