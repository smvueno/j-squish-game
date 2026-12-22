import { genTables, worldOf } from '../levelgen';
import type { RuleId } from '../rules';
import { trailTables, type TrailTables } from './tables';
import { lastLevel } from './themes';

export const firstLevelOf = (world: number): number => (world - 1) * genTables.worldLength + 1;

/** The rule that first appears at level n, if any. */
export function newRuleAt(n: number): RuleId | null {
  return genTables.rules.find((r) => r.from === n)?.id ?? null;
}

/** Can level n be opened from the trail? Only levels on the trail, up to the first one not cleared. */
export function isPlayable(
  n: number,
  next: number,
  unlockAll: boolean,
  t: TrailTables = trailTables,
): boolean {
  return n >= 1 && n <= lastLevel(t) && (unlockAll || n <= next);
}

/** How many more levels must be cleared before level n opens (0 when it is open). */
export const levelsToOpen = (n: number, next: number): number => Math.max(0, n - next);

export { worldOf };
