import { TICK_SECONDS, type SimEvent } from '../sim';
import { goalsTuning } from './tuning';
import type { GoalDef, Limits, Outcome, Progress } from './types';

export interface GoalTracker {
  /** Feed every sim event, in order. */
  onEvent(e: SimEvent): void;
  /** Call when the sim accepted a throw. */
  onDrop(): void;
  /** Call once per tick, after that tick's events. Decides win and loss. */
  onTick(tick: number): void;
  progress(): Progress;
  outcome(): Outcome;
  /** Blocks broken so far, whatever the goal is. */
  broken(): number;
  drops(): number;
  /** Null when the level has no drop limit. A survive goal counts as one. */
  dropsLeft(): number | null;
  /** Null when the level has no timer. */
  secondsLeft(tick: number): number | null;
}

/**
 * Win and loss for one level, from sim events only. A win on the same tick as a loss counts as a
 * win; once decided, the outcome never changes.
 */
export function createGoalTracker(goal: GoalDef, limits: Limits): GoalTracker {
  const { settleTicks } = goalsTuning;
  let made = 0;
  let score = 0;
  let broken = 0;
  let drops = 0;
  let lastDropTick = 0;
  let pendingDrop = false;
  let overflow = false;
  const targets = new Set<number>();
  let targetCount = 0;
  let outcome: Outcome = { state: 'playing' };
  // A survive goal takes no drops past its count; the level's own limit may be lower.
  const dropCap =
    goal.kind === 'survive' ? Math.min(goal.drops, limits.maxDrops ?? Infinity) : limits.maxDrops;

  const progress = (): Progress => {
    switch (goal.kind) {
      case 'make':
        return {
          current: Math.min(made, goal.count),
          target: goal.count,
          done: made >= goal.count,
        };
      case 'score':
        return {
          current: Math.min(score, goal.points),
          target: goal.points,
          done: score >= goal.points,
        };
      case 'clear': {
        const cleared = targetCount - targets.size;
        return {
          current: cleared,
          target: targetCount,
          done: targetCount > 0 && cleared === targetCount,
        };
      }
      case 'break':
        return {
          current: Math.min(broken, goal.count),
          target: goal.count,
          done: broken >= goal.count,
        };
      case 'survive':
        return { current: Math.min(drops, goal.drops), target: goal.drops, done: false };
    }
  };

  const gone = (id: number) => targets.delete(id);

  return {
    onEvent(e) {
      switch (e.type) {
        case 'merge':
          gone(e.a);
          gone(e.b);
          break;
        case 'score':
          score = e.total;
          break;
        case 'spawn':
          // Made, however it was (merge or power-up); a thrown or set-up fruit already was that kind.
          if (goal.kind === 'make' && e.tier === goal.tier) {
            if (e.cause === 'merge' || e.cause === 'grow') made++;
          }
          if (
            goal.kind === 'clear' &&
            e.cause === 'place' &&
            drops === 0 &&
            goal.tiers.includes(e.tier)
          ) {
            targets.add(e.id);
            targetCount++;
          }
          break;
        case 'trap':
          if (e.left === 0) broken++;
          break;
        case 'remove':
          gone(e.id);
          break;
        case 'gameOver':
          overflow = true;
          break;
        default:
          break;
      }
    },
    onDrop() {
      drops++;
      pendingDrop = true;
    },
    onTick(tick) {
      if (pendingDrop) {
        lastDropTick = tick;
        pendingDrop = false;
      }
      if (outcome.state !== 'playing') return;
      const settled = drops > 0 && tick - lastDropTick >= settleTicks;
      const survived = goal.kind === 'survive' && drops >= goal.drops && settled;
      if (progress().done || (survived && !overflow)) outcome = { state: 'won', tick };
      else if (overflow) outcome = { state: 'lost', reason: 'overflow', tick };
      else if (limits.maxSeconds !== null && tick * TICK_SECONDS >= limits.maxSeconds - 1e-9)
        outcome = { state: 'lost', reason: 'outOfTime', tick };
      else if (limits.maxDrops !== null && drops >= limits.maxDrops && settled)
        outcome = { state: 'lost', reason: 'outOfDrops', tick };
    },
    progress,
    outcome: () => outcome,
    broken: () => broken,
    drops: () => drops,
    dropsLeft: () => (dropCap === null ? null : Math.max(0, dropCap - drops)),
    secondsLeft: (tick) =>
      limits.maxSeconds === null ? null : Math.max(0, limits.maxSeconds - tick * TICK_SECONDS),
  };
}
