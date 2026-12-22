import { describe, expect, it } from 'vitest';
import { clampStep, dragIntent, valueFromDrag } from './slider-math';

const r = { min: 0, max: 2, step: 0.1 };

describe('slider rules', () => {
  it('a small movement decides nothing', () => {
    expect(dragIntent(2, 3)).toBe('undecided');
  });
  it('a mostly vertical drag scrolls and never slides', () => {
    expect(dragIntent(5, 40)).toBe('scroll');
  });
  it('a mostly horizontal drag slides', () => {
    expect(dragIntent(40, 8)).toBe('slide');
  });
  it('no movement keeps the value (no jump to the finger)', () => {
    expect(valueFromDrag(r, 1.3, 0, 200)).toBe(1.3);
  });
  it('moves relative to where the knob was, snapped to step and clamped', () => {
    expect(valueFromDrag(r, 1, 50, 200)).toBe(1.5);
    expect(valueFromDrag(r, 1.9, 500, 200)).toBe(2);
    expect(valueFromDrag(r, 0.1, -500, 200)).toBe(0);
    expect(clampStep(r, 0.34)).toBe(0.3);
  });
});
