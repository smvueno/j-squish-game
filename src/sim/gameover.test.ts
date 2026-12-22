import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning } from '../content';
import { initPhysics } from './physics';
import { makeSim, ofType, run } from './test-helpers';

beforeAll(initPhysics);

const graceTicks = 30;
const low = { gameOver: { lineY: 1.0, graceTicks } };

describe('game over (endless)', () => {
  it('ends the run once a landed fruit stays over the line for the grace time', () => {
    const sim = makeSim(1, low);
    sim.place(6, 0, 0.88); // apple, top at 1.76, over a line at 1.0
    const events = run(sim, 200);
    const [on] = ofType(events, 'danger');
    const [over] = ofType(events, 'gameOver');
    expect(on?.on).toBe(true);
    expect(over?.tick).toBe((on?.tick ?? 0) + graceTicks - 1);
    const snap = sim.snapshot();
    expect(snap.over).toBe(true);
    expect(snap.danger).toBe(1);
  });

  it('stops the world after game over', () => {
    const sim = makeSim(1, low);
    sim.place(6, 0, 0.88);
    run(sim, 200);
    const tick = sim.snapshot().tick;
    expect(run(sim, 10)).toEqual([]);
    expect(sim.snapshot().tick).toBe(tick);
    expect(sim.drop(0)).toBeNull();
  });

  it('a falling fruit that has not landed does not count', () => {
    const sim = makeSim(1);
    sim.drop(0); // starts above the line at dropY
    const events = run(sim, 300);
    expect(ofType(events, 'danger')).toEqual([]);
    expect(sim.snapshot().over).toBe(false);
  });

  it('danger turns off when the jar gets back under the line in time', () => {
    const sim = makeSim(1, { gameOver: { lineY: 1.3, graceTicks: 120 } });
    // A cherry lands on the kiwi's shoulder (over the line), then rolls off to the floor.
    sim.place(4, 0, 0.62);
    run(sim, 30);
    sim.place(1, 0.3, 1.6);
    const danger = ofType(run(sim, 200), 'danger');
    expect(danger.map((d) => d.on)).toEqual([true, false]);
    expect(sim.snapshot()).toMatchObject({ over: false, danger: 0 });
  });

  it('can be switched off for modes that end differently', () => {
    const sim = makeSim(1, { gameOver: null });
    sim.place(6, 0, 0.88);
    expect(ofType(run(sim, 200), 'danger')).toEqual([]);
    expect(baseTuning.gameOver).not.toBeNull();
  });
});
