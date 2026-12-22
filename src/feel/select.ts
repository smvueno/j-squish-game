import type { EffectEvent, EffectRule } from '../content';

export interface Occasion {
  event: EffectEvent;
  tier: number;
  strength: number;
  combo: number;
}

/** The recipe for an event: the first rule that matches it, or null for "do nothing". */
export function selectRecipe(rules: readonly EffectRule[], o: Occasion): string | null {
  for (const r of rules)
    if (
      r.event === o.event &&
      o.tier >= r.minTier &&
      o.strength >= r.minStrength &&
      o.combo >= r.minCombo
    )
      return r.recipe;
  return null;
}
