import { fail, isRecord, num } from '../content';
import { TICK_SECONDS } from '../sim';
import goalsJson from '../../data/goals/goals.json';

export interface GoalsTuning {
  /** After the last allowed drop, merges still count for this long before the level ends. */
  settleTicks: number;
  /** Bonus points of a fruit left in the jar at a win, by tier (before the level's multiplier). */
  bonus: number[];
  /** Points of a drop left unused at a win (before the level's multiplier). */
  dropPoints: number;
}

export function parseGoalsTuning(raw: unknown): GoalsTuning {
  const where = 'data/goals/goals.json';
  if (!isRecord(raw)) fail(where, 'expected an object');
  const seconds = num(raw, 'settleSeconds', where);
  if (seconds <= 0) fail(where, 'settleSeconds must be positive');
  const bonus = raw.bonusByTier;
  if (!Array.isArray(bonus) || bonus.length === 0) fail(where, 'bonusByTier must be a list');
  for (const b of bonus)
    if (typeof b !== 'number' || b < 0) fail(where, 'bonusByTier: numbers from 0');
  return {
    settleTicks: Math.round(seconds / TICK_SECONDS),
    bonus: bonus as number[],
    dropPoints: num(raw, 'dropPoints', where),
  };
}

export const goalsTuning = parseGoalsTuning(goalsJson);
