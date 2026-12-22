import { describe, expect, it } from 'vitest';
import { dayNumber } from './day';

describe('dayNumber', () => {
  it('changes at local midnight and counts one a day, across a month and a year', () => {
    const at = (...d: [number, number, number, number?, number?]) => dayNumber(new Date(...d));
    expect(at(2026, 11, 21, 23, 59)).toBe(at(2026, 11, 21, 0, 0));
    expect(at(2026, 11, 22, 0, 0)).toBe(at(2026, 11, 21) + 1);
    expect(at(2027, 0, 1)).toBe(at(2026, 11, 31) + 1);
    // Daylight saving moves the clock, never the count.
    expect(at(2027, 2, 29)).toBe(at(2027, 2, 28) + 1);
    expect(at(1970, 0, 2)).toBe(1);
  });
});
