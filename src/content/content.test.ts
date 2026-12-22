import { describe, expect, it } from 'vitest';
import {
  effectsTuning,
  endlessTuning,
  feelTuning,
  launch,
  fruitChain,
  parseChain,
  parseEffects,
  parseFeel,
  parseLaunch,
} from './index';

describe('fruit chain data', () => {
  it('has the 11 fruits from the spec, in order', () => {
    expect(fruitChain.map((f) => f.name)).toEqual([
      'Blueberry',
      'Cherry',
      'Grape',
      'Lemon',
      'Kiwi',
      'Orange',
      'Apple',
      'Peach',
      'Coconut',
      'Pineapple',
      'Watermelon',
    ]);
  });

  it('grows in size and score along the chain', () => {
    for (let i = 1; i < fruitChain.length; i++) {
      const [a, b] = [fruitChain[i - 1], fruitChain[i]];
      expect(b?.radius).toBeGreaterThan(a?.radius ?? Infinity);
      expect(b?.score).toBeGreaterThan(a?.score ?? Infinity);
    }
  });

  it('rejects a chain that shrinks', () => {
    const bad = {
      chain: [
        {
          id: 'a',
          name: 'A',
          personality: 'x',
          radius: 2,
          color: '#000',
          score: 1,
          weight: 1,
          gravityScale: 1,
          airDrag: 1,
        },
        {
          id: 'b',
          name: 'B',
          personality: 'x',
          radius: 1,
          color: '#000',
          score: 2,
          weight: 2,
          gravityScale: 1,
          airDrag: 1,
        },
      ],
    };
    expect(() => parseChain(bad)).toThrow(/bigger/);
  });

  it('rejects a fruit with a missing radius', () => {
    const bad = { chain: [{ id: 'a', name: 'A', personality: 'x', color: '#000', score: 1 }] };
    expect(() => parseChain(bad)).toThrow(/radius/);
  });

  it('endless tuning keeps the drop point above the game-over line inside the jar', () => {
    const go = endlessTuning.gameOver;
    expect(go).not.toBeNull();
    expect(endlessTuning.dropY).toBeGreaterThan(go?.lineY ?? Infinity);
    expect(endlessTuning.dropY).toBeLessThan(endlessTuning.jar.height);
  });
});

describe('feel data', () => {
  it('loads the merge recipes and squish numbers', () => {
    const small = effectsTuning.recipes.mergeSmall ?? [];
    expect(small.some((s) => s.type === 'burst' && s.count > 0)).toBe(true);
    expect(feelTuning.squish.maxSquash).toBeLessThan(1);
  });

  it('names the file and field when a number is missing', () => {
    const bad = structuredClone(feelTuning) as unknown as { squish: Record<string, unknown> };
    delete bad.squish.stiffness;
    expect(() => parseFeel(bad)).toThrow(/feel\.json.*stiffness/);
  });
});

describe('effects data', () => {
  const raw = () => structuredClone(effectsTuning) as unknown as Record<string, unknown>;

  it('sorts each recipe by start time and fills defaults', () => {
    for (const steps of Object.values(effectsTuning.recipes))
      for (let i = 1; i < steps.length; i++)
        expect(steps[i]?.at).toBeGreaterThanOrEqual(steps[i - 1]?.at ?? 0);
    const ring = effectsTuning.recipes.mergeSmall?.find((s) => s.type === 'ring');
    expect(ring).toMatchObject({ at: 0, color: 'fruit' });
  });

  it('refuses a rule that names a missing recipe', () => {
    const bad = raw();
    bad.rules = [{ event: 'merge', recipe: 'nope' }];
    expect(() => parseEffects(bad)).toThrow(/effects\.json rules\[0\].*recipe/);
  });

  it('refuses an unknown step type and a haptic with an unknown pattern', () => {
    const bad = raw();
    bad.recipes = { x: [{ type: 'fireworks' }] };
    expect(() => parseEffects(bad)).toThrow(/unknown step type fireworks/);
    bad.recipes = { x: [{ type: 'haptic', pattern: 'buzz' }] };
    expect(() => parseEffects(bad)).toThrow(/pattern/);
  });
});

describe('launch settings', () => {
  const ok = {
    supportUrl: 'https://ko-fi.com/x',
    stats: { url: '', anonKey: '', table: 't' },
  };

  it('reads the links and allows empty ones', () => {
    expect(parseLaunch(ok)).toEqual(ok);
  });

  it('takes empty statistics settings, which switch sending off', () => {
    const off = { url: '', anonKey: '', table: 't' };
    expect(parseLaunch({ ...ok, stats: off }).stats).toEqual(off);
  });

  it('rejects wrong values', () => {
    expect(() => parseLaunch({ ...ok, supportUrl: 'http://plain' })).toThrow('https://');
    expect(() => parseLaunch({ ...ok, stats: { ...ok.stats, url: 3 } })).toThrow('url');
    expect(() => parseLaunch(null)).toThrow('object');
  });

  it('ships no statistics address or key in the public settings', () => {
    expect([launch.stats.url, launch.stats.anonKey]).toEqual(['', '']);
    expect(launch.supportUrl).toBe('https://ko-fi.com/jensmadsen');
  });
});
