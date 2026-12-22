import { genTables } from './tables';
import type { LevelDef } from './types';

/** Most times one goal and rule combination may appear across a release (levels 1 to 60). */
export const MAX_SAME_COMBO = 5;

const rulesKey = (d: LevelDef): string =>
  d.rules
    .map((r) => r.id)
    .sort()
    .join('+') || 'none';

/** What the player meets: the goal type and the rule set. */
export const goalType = (d: LevelDef): string => d.goal.kind;

/** The goal with its fruit size (a cherry goal and a melon goal feel different) and the rule set. */
export function comboKey(d: LevelDef): string {
  const g = d.goal;
  const size = g.kind === 'make' ? `-${String(g.tier)}` : '';
  // Blocks look, sound and count differently in each world, so each world's are their own combination.
  const blocks = d.rules.some((r) => r.id === 'trapped') ? ` w${String(d.world)}` : '';
  return `${g.kind}${size} / ${rulesKey(d)}${blocks}`;
}

/**
 * Problems that make a level set feel repetitive: two neighbours with the same goal type and the
 * same rules, or one goal and rule combination used too often. Empty when the set is fine.
 */
export function varietyProblems(defs: readonly LevelDef[]): string[] {
  const sorted = [...defs].sort((a, b) => a.number - b.number);
  const problems: string[] = [];
  sorted.forEach((d, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.number !== d.number - 1) return;
    if (goalType(prev) === goalType(d) && rulesKey(prev) === rulesKey(d))
      problems.push(`levels ${String(prev.number)} and ${String(d.number)} repeat ${comboKey(d)}`);
  });
  const seen = new Map<string, number[]>();
  for (const d of sorted) seen.set(comboKey(d), [...(seen.get(comboKey(d)) ?? []), d.number]);
  for (const [key, numbers] of seen)
    if (numbers.length > MAX_SAME_COMBO)
      problems.push(
        `${key} appears ${String(numbers.length)} times (levels ${numbers.join(', ')})`,
      );
  return problems;
}

/** First level the variety check may reroll: the ones before are kept varied by their intro goals. */
export const FIRST_REROLLABLE = 11;

/**
 * Which levels to reroll to cure the problems: the later level of a repeated pair, and the last
 * users of an overused combination, never a level before FIRST_REROLLABLE.
 */
export function varietyFixes(
  defs: readonly LevelDef[],
  /** Levels whose goal is fixed (the set pieces): another level changes instead. */
  pinned: readonly number[] = genTables.rush.setPieces,
): number[] {
  const sorted = [...defs].sort((a, b) => a.number - b.number);
  const fix = new Set<number>();
  sorted.forEach((d, i) => {
    const prev = sorted[i - 1];
    if (!prev || prev.number !== d.number - 1) return;
    if (
      goalType(prev) === goalType(d) &&
      rulesKey(prev) === rulesKey(d) &&
      d.number >= FIRST_REROLLABLE
    )
      // A boss or a set piece is what it is: the level before it changes instead.
      fix.add(d.wave === 'boss' || pinned.includes(d.number) ? prev.number : d.number);
  });
  const seen = new Map<string, number[]>();
  for (const d of sorted) seen.set(comboKey(d), [...(seen.get(comboKey(d)) ?? []), d.number]);
  for (const numbers of seen.values()) {
    const movable = numbers.filter((x) => x >= FIRST_REROLLABLE && !pinned.includes(x)).reverse();
    for (const x of movable.slice(0, Math.max(0, numbers.length - MAX_SAME_COMBO))) fix.add(x);
  }
  return [...fix].sort((a, b) => a - b);
}
