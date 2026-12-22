import type { FruitDef } from '../content';
import type { GoalDef, GoalKind } from '../goals';
import type { Rng } from '../rng';
import type { RuleUse } from '../rules';
import type { Band, GenTables } from './types';

export interface GoalPlan {
  goal: GoalDef;
  targets: { tiers: number[]; gap: number } | null;
  drops: number;
}

/** Weighted pick from a table of weights (insertion order). */
export function pickWeighted<K extends string>(rng: Rng, weights: Record<K, number>): K {
  const entries = Object.entries(weights) as [K, number][];
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = rng.next() * total;
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  const last = entries[entries.length - 1];
  if (!last) throw new Error('pickWeighted needs at least one entry');
  return last[0];
}

/** How many different target fruits a clear goal has. */
const CLEAR_MIN = 2;
const CLEAR_MAX = 4;

/** Every subset of `items` with min to max members, in a fixed order. */
function subsets(items: readonly number[], min: number, max: number): number[][] {
  const out: number[][] = [];
  const walk = (from: number, acc: number[]) => {
    if (acc.length >= min) out.push(acc);
    if (acc.length === max) return;
    for (let i = from; i < items.length; i++) walk(i + 1, [...acc, items[i] ?? 0]);
  };
  walk(0, []);
  return out;
}

/** Value of a tier in blueberries: each merge doubles it. */
const value = (tier: number) => 2 ** tier;

/** Expected value of one dropped fruit. */
export function dropValue(weights: readonly number[]): number {
  const total = weights.reduce((s, w) => s + w, 0);
  return weights.reduce((s, w, k) => s + (w / total) * value(k), 0);
}

/**
 * Size a goal so it needs about `drops` drops. A fruit of tier T costs 2^T of dropped value, of
 * which a normal player turns `efficiency` into goal fruit.
 */
export function planGoal(
  kind: GoalKind,
  band: Band,
  t: GenTables,
  rng: Rng,
  ctx: {
    drops: number;
    dropValue: number;
    scoreMult: number;
    floorWidth: number;
    /** The trapped rule as this level uses it; a break goal needs it. */
    trapped: RuleUse | null;
    /** The level's length window: a clear goal must fit it. */
    window: { min: number; max: number };
    chain: readonly FruitDef[];
  },
): GoalPlan | null {
  const perDrop = ctx.dropValue * t.efficiency;
  const [lo, hi] = band.goalTiers;
  const tiers = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const countFor = (tier: number) => Math.round((ctx.drops * perDrop) / value(tier));
  const dropsFor = (tier: number, count: number) => Math.round((count * value(tier)) / perDrop);
  switch (kind) {
    case 'make': {
      const fits = tiers.filter((tier) => countFor(tier) >= 2 && countFor(tier) <= 10);
      const tier = fits[rng.int(fits.length)] ?? hi;
      const count = Math.max(1, countFor(tier));
      return { goal: { kind, tier, count }, targets: null, drops: dropsFor(tier, count) };
    }
    case 'clear': {
      const perClear = ctx.dropValue * t.clearEfficiency;
      const pool = Array.from({ length: hi - lo + 2 }, (_, i) => lo - 1 + i).filter((x) => x > 0);
      const plans = subsets(pool, CLEAR_MIN, CLEAR_MAX).flatMap((tiers) => {
        const used = tiers.reduce(
          (s, x) => s + 2 * (ctx.chain[x]?.radius ?? Infinity) + t.targetGap,
          0,
        );
        const drops = Math.round(tiers.reduce((s, x) => s + value(x), 0) / perClear);
        const secs = drops * t.paceSeconds;
        return used <= ctx.floorWidth && secs >= ctx.window.min && secs <= ctx.window.max
          ? [{ tiers, drops }]
          : [];
      });
      const pick = plans[rng.int(plans.length)];
      if (!pick) return null;
      const order = [...pick.tiers];
      for (let i = order.length - 1; i > 0; i--) {
        const j = rng.int(i + 1);
        [order[i], order[j]] = [order[j] ?? 0, order[i] ?? 0];
      }
      return {
        goal: { kind, tiers: pick.tiers },
        targets: { tiers: order, gap: t.targetGap },
        drops: pick.drops,
      };
    }
    case 'score': {
      const points =
        Math.round((ctx.drops * ctx.dropValue * t.pointsPerValue * ctx.scoreMult) / 10) * 10;
      return { goal: { kind, points }, targets: null, drops: ctx.drops };
    }
    case 'break': {
      if (!ctx.trapped) return null;
      // The rule hands out more soon after none are left, so there is always one to break.
      // Blocks come fast, so it takes fewer throws than other goals: limits follow that.
      const { breakShare, fullSeconds, minBreak } = t.length;
      const share = Math.min(1, (ctx.drops * t.paceSeconds) / fullSeconds);
      const count = Math.max(minBreak, Math.round((ctx.trapped.params.goal ?? 1) * share));
      const drops = Math.round(ctx.drops * breakShare);
      return { goal: { kind, count }, targets: null, drops };
    }
    case 'survive':
      return { goal: { kind, drops: ctx.drops }, targets: null, drops: ctx.drops };
  }
}
