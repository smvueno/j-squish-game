import { describe, expect, it } from 'vitest';
import { SOUND_NAMES } from '../content';
import { FAMILIES, levelTable } from './families';

describe('sound families', () => {
  it('only name real sounds, each in one family', () => {
    const all = Object.values(FAMILIES).flat();
    expect(new Set(all).size).toBe(all.length);
    for (const s of all) expect(SOUND_NAMES).toContain(s);
  });
  it('turning a family changes only its sounds', () => {
    const t = levelTable({ big: 0.5 });
    expect(t.get('reward')).toBe(0.5);
    expect(t.get('watermelon')).toBe(0.5);
    expect(t.get('merge')).toBeUndefined();
  });
});
