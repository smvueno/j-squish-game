import type { GoalKind, StarRule } from '../goals';
import type { LevelDef } from '../levelgen';

/** The live readouts the HUD must show for one level. One entry per quantity the level depends on. */
export interface HudPlan {
  /** Always: the score. A score goal shows it once, in the goal chip with its target. */
  score: true;
  /** The goal chip, by goal kind. */
  goal: GoalKind;
  /** Drops left: a drop limit. A survive goal shows its drops in the goal chip instead. */
  drops: boolean;
  /** Time left: a timer. */
  time: boolean;
  /** The star line; false when the level has no star rule. */
  stars: boolean;
}

export function hudPlan(def: LevelDef, rule: StarRule | null): HudPlan {
  return {
    score: true,
    goal: def.goal.kind,
    drops: def.limits.maxDrops !== null && def.goal.kind !== 'survive',
    time: def.limits.maxSeconds !== null,
    stars: rule !== null,
  };
}

/** Every quantity a level can depend on, so a test can check that each has a HUD element. */
export function quantitiesOf(def: LevelDef, rule: StarRule | null): string[] {
  const out = ['goal:' + def.goal.kind];
  // Every limit the card shows is listed, so a limit the HUD hides (a survive goal's) fails the test.
  if (def.limits.maxDrops !== null) out.push('limit:drops');
  if (def.limits.maxSeconds !== null) out.push('limit:time');
  if (rule) out.push('stars');
  return out;
}

/** The HUD element that shows each quantity (the test fails for a quantity missing here). */
export function hudElementsOf(plan: HudPlan): Set<string> {
  const out = new Set<string>(['score', 'goal:' + plan.goal]);
  if (plan.drops) out.add('limit:drops');
  if (plan.time) out.add('limit:time');
  if (plan.stars) out.add('stars');
  return out;
}
