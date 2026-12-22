import { describe, expect, it } from 'vitest';
import { feelTuning } from '../content';
import { squashFor, wobbleFor } from './squish';

const sq = feelTuning.squish;

describe('squashFor', () => {
  it('shows nothing inside the dead zone', () => {
    expect(squashFor(0, sq)).toBe(0);
    expect(squashFor(sq.impactDead, sq)).toBe(0);
    expect(squashFor(sq.impactDead * 0.9, sq)).toBe(0);
  });

  it('rises softly and never goes down as the hit grows', () => {
    let last = 0;
    for (let r = 0; r <= 80; r += 0.5) {
      const a = squashFor(r, sq);
      expect(a).toBeGreaterThanOrEqual(last);
      last = a;
    }
    // soft: just above the dead zone is far below the half point
    expect(squashFor(sq.impactDead + 0.5, sq)).toBeLessThan(sq.maxSquash * 0.05);
  });

  it('is capped, so nothing folds flat', () => {
    expect(squashFor(1e6, sq)).toBeLessThanOrEqual(sq.maxSquash);
    expect(squashFor(1e6, sq)).toBeGreaterThan(sq.maxSquash * 0.95);
  });

  it('reaches half of the cap at the half point', () => {
    expect(squashFor(sq.impactDead + sq.impactHalf, sq)).toBeCloseTo(sq.maxSquash / 2, 6);
  });

  it('squashes a light fruit hit by a heavy one a lot, and the heavy one barely', () => {
    const light = 0.2;
    const heavy = 8;
    const speed = 12;
    const impulse = ((light * heavy) / (light + heavy)) * speed;
    expect(squashFor(impulse / light, sq)).toBeGreaterThan(sq.maxSquash * 0.5);
    expect(squashFor(impulse / heavy, sq)).toBeLessThan(sq.maxSquash * 0.1);
  });

  it('squashes a gentle landing hardly and a hard throw clearly', () => {
    expect(squashFor(1.5, sq)).toBeLessThan(0.01);
    expect(squashFor(15, sq)).toBeGreaterThan(0.25);
  });

  it('follows the Squish amount slider (maxSquash scaled)', () => {
    const double = { ...sq, maxSquash: sq.maxSquash * 2 };
    expect(squashFor(5, double)).toBeCloseTo(squashFor(5, sq) * 2, 9);
  });
});

describe('wobbleFor', () => {
  it('wobbles heavier fruit slower and bigger hits longer', () => {
    const small = wobbleFor(sq.massRef, 0.2, sq);
    const big = wobbleFor(sq.massRef * 50, 0.2, sq);
    expect(big.stiffness).toBeLessThan(small.stiffness);
    expect(wobbleFor(sq.massRef, 0.4, sq).damping).toBeLessThan(small.damping);
  });

  it('keeps the lightest fruit at the base spring for a tiny hit', () => {
    const w = wobbleFor(sq.massRef, 0, sq);
    expect(w.stiffness).toBe(sq.stiffness);
    expect(w.damping).toBe(sq.damping);
  });
});
