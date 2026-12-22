import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../sim';
import { createGoalTracker, goalsTuning } from './index';

const settle = goalsTuning.settleTicks;
const merge = (tick: number, tier: number, a = 1, b = 2): SimEvent => ({
  type: 'merge',
  tick,
  a,
  b,
  tier,
  id: 99,
  x: 0,
  y: 0,
  chain: 1,
  combo: 1,
  points: 1,
});
const place = (id: number, tier: number): SimEvent => ({
  type: 'spawn',
  tick: 0,
  id,
  tier,
  x: 0,
  y: 0,
  cause: 'place',
});
/** The new fruit a merge of two `tier` fruits spawns (what a make goal counts). */
const merged = (tick: number, tier: number): SimEvent => ({
  type: 'spawn',
  tick,
  id: 99,
  tier: tier + 1,
  x: 0,
  y: 0,
  cause: 'merge',
});
const noLimits = { maxDrops: null, maxSeconds: null };

describe('make goal', () => {
  it('counts merges that make the fruit and wins at the target', () => {
    const g = createGoalTracker({ kind: 'make', tier: 3, count: 2 }, noLimits);
    g.onEvent(merged(5, 2));
    g.onEvent(merged(6, 1)); // makes a grape, not a lemon
    expect(g.progress()).toEqual({ current: 1, target: 2, done: false });
    g.onEvent(merged(9, 2));
    g.onTick(9);
    expect(g.outcome()).toEqual({ state: 'won', tick: 9 });
  });
});

describe('score goal', () => {
  it('wins once the total reaches the points', () => {
    const g = createGoalTracker({ kind: 'score', points: 100 }, noLimits);
    g.onEvent({ type: 'score', tick: 3, points: 60, total: 60 });
    g.onTick(3);
    expect(g.outcome().state).toBe('playing');
    g.onEvent({ type: 'score', tick: 4, points: 45, total: 105 });
    g.onTick(4);
    expect(g.progress()).toEqual({ current: 100, target: 100, done: true });
    expect(g.outcome().state).toBe('won');
  });
});

describe('clear goal', () => {
  it('needs every target placed at the start gone, by merge or remove', () => {
    const g = createGoalTracker({ kind: 'clear', tiers: [4, 5] }, noLimits);
    g.onEvent(place(1, 4));
    g.onEvent(place(2, 5));
    g.onEvent(place(3, 1)); // other tier: not a target
    g.onDrop();
    g.onEvent(place(4, 4)); // placed after the first drop: not a target
    g.onEvent(merge(10, 4, 1, 7));
    expect(g.progress()).toEqual({ current: 1, target: 2, done: false });
    g.onEvent({ type: 'remove', tick: 11, id: 2, tier: 4, x: 0, y: 0 });
    g.onTick(11);
    expect(g.outcome()).toEqual({ state: 'won', tick: 11 });
  });
});

describe('survive goal', () => {
  it('wins when the jar settles after the last drop without overflowing', () => {
    const g = createGoalTracker({ kind: 'survive', drops: 2 }, noLimits);
    g.onDrop();
    g.onTick(10);
    g.onDrop();
    g.onTick(20);
    expect(g.progress()).toEqual({ current: 2, target: 2, done: false });
    expect(g.dropsLeft()).toBe(0);
    g.onTick(20 + settle - 1);
    expect(g.outcome().state).toBe('playing');
    g.onTick(20 + settle);
    expect(g.outcome()).toEqual({ state: 'won', tick: 20 + settle });
  });
});

describe('lose conditions', () => {
  it('overflow loses', () => {
    const g = createGoalTracker({ kind: 'score', points: 10 }, noLimits);
    g.onEvent({ type: 'gameOver', tick: 50, score: 3 });
    g.onTick(50);
    expect(g.outcome()).toEqual({ state: 'lost', reason: 'overflow', tick: 50 });
  });

  it('out of drops loses after the settle time, unless a late merge wins', () => {
    const lose = createGoalTracker(
      { kind: 'make', tier: 1, count: 1 },
      { maxDrops: 1, maxSeconds: null },
    );
    lose.onDrop();
    lose.onTick(5);
    expect(lose.dropsLeft()).toBe(0);
    lose.onTick(5 + settle);
    expect(lose.outcome()).toEqual({ state: 'lost', reason: 'outOfDrops', tick: 5 + settle });

    const late = createGoalTracker(
      { kind: 'make', tier: 1, count: 1 },
      { maxDrops: 1, maxSeconds: null },
    );
    late.onDrop();
    late.onTick(5);
    late.onEvent(merged(30, 0));
    late.onTick(30);
    expect(late.outcome().state).toBe('won');
  });

  it('out of time loses at the limit', () => {
    const g = createGoalTracker({ kind: 'score', points: 10 }, { maxDrops: null, maxSeconds: 2 });
    g.onTick(119);
    expect(g.outcome().state).toBe('playing');
    expect(g.secondsLeft(119)).toBeCloseTo(1 / 60);
    g.onTick(120);
    expect(g.outcome()).toEqual({ state: 'lost', reason: 'outOfTime', tick: 120 });
  });

  it('the outcome is final', () => {
    const g = createGoalTracker({ kind: 'score', points: 10 }, noLimits);
    g.onEvent({ type: 'score', tick: 1, points: 10, total: 10 });
    g.onTick(1);
    g.onEvent({ type: 'gameOver', tick: 2, score: 10 });
    g.onTick(2);
    expect(g.outcome().state).toBe('won');
  });
});

describe('break goal', () => {
  const trap = (tick: number, id: number, was: number, left: number): SimEvent => ({
    type: 'trap',
    tick,
    id,
    tier: 2,
    x: 0,
    y: 0,
    was,
    left,
  });

  it('counts blocks that broke, not cracks, and wins at the target', () => {
    const g = createGoalTracker({ kind: 'break', count: 2 }, noLimits);
    for (const e of [trap(0, 1, 0, 2), trap(0, 2, 0, 1), trap(5, 1, 2, 1), trap(6, 2, 1, 0)])
      g.onEvent(e);
    g.onTick(6);
    expect(g.progress()).toEqual({ current: 1, target: 2, done: false });
    g.onEvent(trap(9, 1, 1, 0));
    g.onTick(9);
    expect(g.outcome()).toEqual({ state: 'won', tick: 9 });
    expect(g.broken()).toBe(2);
  });
});
