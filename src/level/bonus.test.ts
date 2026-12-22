import { beforeAll, describe, expect, it } from 'vitest';
import { fruitBonus } from '../goals';
import { makeLevel, type LevelDef } from '../levelgen';
import { initPhysics } from '../sim';
import { createLevelRun, replayLevel } from './index';

beforeAll(initPhysics);

const base = makeLevel(1);
const def = (over: Partial<LevelDef>): LevelDef => ({ ...base, ...over });

/** Throws a drop every half second until the level is decided or `ticks` pass. */
function play(d: LevelDef, ticks: number) {
  const run = createLevelRun(d);
  const spots = [-2, -1, 0, 1, 2];
  let n = 0;
  for (let i = 0; i < ticks && run.outcome().state === 'playing'; i++) {
    if (i % 30 === 0 && run.launch(spots[n % 5] ?? 0, run.tuning.dropY, 0, -2) !== null) n++;
    run.step();
  }
  return run;
}

describe('end-of-level bonus in a run', () => {
  const win = def({ goal: { kind: 'make', tier: 2, count: 1 }, scoreMult: 1.5 });

  it('a win pays every fruit left, with the multiplier, on top of the merges', () => {
    const run = play(win, 6000);
    expect(run.outcome().state).toBe('won');
    const snap = run.snapshot();
    const expected = snap.fruits.reduce((s, f) => s + fruitBonus(f.tier, 1.5), 0);
    expect(snap.fruits.length).toBeGreaterThan(0);
    expect(run.bonus()).toBe(expected);
    expect(run.bonus()).toBeGreaterThan(0);
    expect(run.finalScore()).toBe(snap.score + expected);
    run.dispose();
  });

  it('pays nothing while playing', () => {
    const run = createLevelRun(win);
    expect(run.bonus()).toBe(0);
    expect(run.finalScore()).toBe(run.snapshot().score);
    run.dispose();
  });

  it('a loss pays nothing', () => {
    const lost = def({
      goal: { kind: 'score', points: 99999 },
      limits: { maxDrops: 4, maxSeconds: null },
    });
    const run = play(lost, 6000);
    expect(run.outcome().state).toBe('lost');
    expect(run.snapshot().fruits.length).toBeGreaterThan(0);
    expect(run.bonus()).toBe(0);
    expect(run.finalScore()).toBe(run.snapshot().score);
    run.dispose();
  });

  it('the app and the bot agree: a replay of the inputs gives the same final score', () => {
    const run = play(win, 6000);
    const again = replayLevel(win, run.inputs(), 6000);
    expect(again.outcome()).toEqual(run.outcome());
    expect(again.bonus()).toBe(run.bonus());
    expect(again.finalScore()).toBe(run.finalScore());
    run.dispose();
    again.dispose();
  });
});
