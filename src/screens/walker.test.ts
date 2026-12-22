import { describe, expect, it } from 'vitest';
import { clockDelay, LAP_MS, walkerStep } from './walker';

describe('walker', () => {
  it('is never rebuilt while the node stays current', () => {
    expect(walkerStep(true, true)).toBe('keep');
    expect(walkerStep(false, true)).toBe('add');
    expect(walkerStep(true, false)).toBe('remove');
    expect(walkerStep(false, false)).toBe('none');
  });

  it('starts at the phase of one shared clock, so a new element continues the walk', () => {
    expect(clockDelay(0, LAP_MS)).toBe('0ms');
    expect(clockDelay(LAP_MS + 2500, LAP_MS)).toBe('-2500ms');
    expect(clockDelay(2500, LAP_MS)).toBe(clockDelay(LAP_MS * 7 + 2500, LAP_MS));
  });
});
