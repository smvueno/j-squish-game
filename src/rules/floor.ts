import type { RuleContext } from './types';

/**
 * Put one fruit of each tier in `tiers` on the jar floor, left to right, at least `minGap` apart
 * and from the walls. The spare room is shared out by the rng so levels differ. Used for clear-goal
 * targets and by placeInRows. Returns their ids in the same order.
 */
export function placeOnFloor(
  ctx: Pick<RuleContext, 'sim' | 'rng' | 'chain' | 'tuning'>,
  tiers: readonly number[],
  minGap = 0,
  /** Height the row stands on. */
  base = 0,
): number[] {
  const radii = tiers.map((tier) => {
    const r = ctx.chain[tier]?.radius;
    if (r === undefined) throw new Error(`No fruit at tier ${String(tier)}`);
    return r;
  });
  const width = ctx.tuning.jar.width;
  const used = radii.reduce((s, r) => s + 2 * r + minGap, 0);
  if (used > width) throw new Error(`Fruits of tiers ${tiers.join(', ')} do not fit on the floor`);
  const shares = radii.map(() => ctx.rng.next());
  const total = shares.reduce((s, v) => s + v, 0) + ctx.rng.next();
  const spare = width - used;
  let x = -width / 2;
  return tiers.map((tier, i) => {
    const r = radii[i] ?? 0;
    x += ((shares[i] ?? 0) / total) * spare + minGap / 2 + r;
    const id = ctx.sim.place(tier, x, base + r);
    x += r + minGap / 2;
    return id;
  });
}

/**
 * Place any number of fruits: as many side by side on the floor as fit, the rest in rows above them
 * (they fall onto the row below). Used for blocks that wait in the jar. Returns their ids in order.
 */
export function placeInRows(
  ctx: Pick<RuleContext, 'sim' | 'rng' | 'chain' | 'tuning'>,
  tiers: readonly number[],
): number[] {
  const size = (tier: number) => 2 * (ctx.chain[tier]?.radius ?? 0);
  const rows: number[][] = [];
  let used = Infinity;
  for (const tier of tiers) {
    if (used + size(tier) > ctx.tuning.jar.width) {
      rows.push([]);
      used = 0;
    }
    rows[rows.length - 1]?.push(tier);
    used += size(tier);
  }
  let base = 0;
  return rows.flatMap((row) => {
    const ids = placeOnFloor(ctx, row, 0, base);
    base += Math.max(...row.map(size));
    return ids;
  });
}
