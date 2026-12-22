import { describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { makeLevel, playableLevel } from '../levelgen';
import { factLines, goalLabel, meterText } from './describe';
import { hudElementsOf, hudPlan, quantitiesOf } from './hud-plan';

function must<T>(v: T | undefined): T {
  if (v === undefined) throw new Error('missing level');
  return v;
}

const levels = Array.from({ length: 120 }, (_, i) => playableLevel(i + 1));
const generated = Array.from({ length: 120 }, (_, i) => ({
  def: makeLevel(i + 1, 0),
  stars: null,
}));

describe('every quantity a level depends on has a HUD element', () => {
  it('goal, drop limit, timer and star rule of all levels are mapped', () => {
    for (const l of [...levels, ...generated]) {
      const shown = hudElementsOf(hudPlan(l.def, l.stars));
      for (const q of quantitiesOf(l.def, l.stars))
        expect(shown, `level ${String(l.def.number)} ${q}`).toContain(q);
      expect(shown).toContain('score');
    }
  });

  it('covers every goal kind, both limits and the stars of the trail', () => {
    const seen = new Set(levels.flatMap((l) => quantitiesOf(l.def, l.stars)));
    for (const q of ['goal:make', 'goal:score', 'goal:break', 'limit:drops', 'limit:time', 'stars'])
      expect(seen, q).toContain(q);
    // The daily has survive goals; clear is in the type and must map when it appears.
    const base = must(levels[0]).def;
    const clear = { ...base, goal: { kind: 'clear' as const, tiers: [1, 2] } };
    expect(hudElementsOf(hudPlan(clear, null))).toContain('goal:clear');
    const survive = { ...base, goal: { kind: 'survive' as const, drops: 40 } };
    expect(hudElementsOf(hudPlan(survive, null))).toContain('goal:survive');
  });

  it('a survive goal shows only its drops with the target, not a second drops number', () => {
    const base = must(levels[0]).def;
    const def = {
      ...base,
      goal: { kind: 'survive' as const, drops: 20 },
      limits: { maxDrops: null, maxSeconds: null },
    };
    expect(hudPlan(def, null).drops).toBe(false);
    const limited = { ...def, limits: { maxDrops: 18, maxSeconds: null } };
    expect(hudPlan(limited, null).drops).toBe(false);
  });
});

describe('meter and end-screen words match the card', () => {
  it('shows the score next to what the next star needs', () => {
    const rule = { two: 640, three: 1010 };
    expect(meterText(rule, 100)).toBe('100 / 640 ★★');
    expect(meterText(rule, 640)).toBe('640 / 1,010 ★★★');
    expect(meterText(rule, 1010)).toBe('★★★');
  });

  it('a loss lists how far the goal got', () => {
    const l = must(levels.find((x) => x.def.limits.maxDrops !== null));
    const progress = { current: 2, target: 5, done: false };
    const lost = factLines(l.def, fruitChain, progress);
    expect(lost).toEqual([`${goalLabel(l.def, fruitChain)}: 2 / 5`]);
  });
});
