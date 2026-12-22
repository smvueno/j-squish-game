import type { RuleData, RuleUse } from './types';

/** A param's value at a difficulty between 0 (easy) and 1 (hard). */
export function blend(data: RuleData, name: string, difficulty: number): number {
  const p = data.params[name];
  if (!p) throw new Error(`Rule ${data.id} has no param ${name}`);
  const d = Math.min(1, Math.max(0, difficulty));
  return p.easy + (p.hard - p.easy) * d;
}

/** A resolved param of a rule in use; throws if the level data lacks it. */
export function param(use: RuleUse, name: string): number {
  const v = use.params[name];
  if (v === undefined || !Number.isFinite(v)) throw new Error(`Rule ${use.id} needs param ${name}`);
  return v;
}
