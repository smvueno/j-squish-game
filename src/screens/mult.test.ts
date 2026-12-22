import { describe, expect, it } from 'vitest';
import { boostText, multText } from './mult';

describe('multiplier badge', () => {
  it('shows no badge at x1 and a short one above', () => {
    expect(multText(1)).toBeNull();
    expect(multText(1.3)).toBe('x1.3');
    expect(multText(1.35)).toBe('x1.4');
    expect(multText(2)).toBe('x2.0');
  });

  it('shows the board clears’ multiplier whole, from the first clear on', () => {
    expect([1, 2, 8, 1048576].map(boostText)).toEqual([null, 'x2', 'x8', 'x1M']);
  });
});
