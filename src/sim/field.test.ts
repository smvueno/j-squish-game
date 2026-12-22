import { beforeAll, describe, expect, it } from 'vitest';
import { fruitChain } from '../content';
import { initPhysics } from './physics';
import { makeSim, run } from './test-helpers';
import type { ForceField } from './types';

beforeAll(initPhysics);

/** A field that pushes every fruit right by `dv` for `ticks` ticks, scaled by 1 / heft. */
const pushRight = (dv: number, ticks: number): ForceField => ({
  ticks,
  kick: (f) => ({ x: dv / f.heft, y: 0 }),
});

describe('force fields', () => {
  it('kicks fruits inside the fixed step, for its ticks only, and lighter ones more', () => {
    const sim = makeSim(1, { gravity: 0 });
    const light = sim.place(0, -2, 4);
    const heavy = sim.place(8, 1, 4);
    sim.addField(pushRight(1, 3));
    const x0 = sim.snapshot().fruits.map((f) => f.x);
    run(sim, 3);
    const x3 = sim.snapshot().fruits.map((f) => f.x);
    run(sim, 1);
    const fruits = sim.snapshot().fruits;
    const moved = fruits.map((f, i) => f.x - (x3[i] ?? 0));
    expect(x3[0]).toBeGreaterThan(x0[0] ?? 0);
    // After the field ends the light fruit keeps more speed than the heavy one.
    expect(moved[0]).toBeGreaterThan((moved[1] ?? 0) * 3);
    expect(fruits.map((f) => f.id)).toEqual([light, heavy]);
  });

  it('every fruit sees the state from before this tick', () => {
    const seen: number[] = [];
    const sim = makeSim(1);
    sim.place(1, -1, 1);
    sim.place(1, 1, 1);
    sim.addField({
      ticks: 1,
      kick(f, all) {
        seen.push(all.length, f.radius === fruitChain[1]?.radius ? 1 : 0);
        return null;
      },
    });
    run(sim, 2);
    expect(seen).toEqual([2, 1, 2, 1]);
  });

  it('is deterministic and part of the state hash while it is on', () => {
    const play = (field: boolean) => {
      const sim = makeSim(4);
      sim.place(2, -1, 2);
      sim.place(3, 1, 3);
      if (field) sim.addField(pushRight(2, 20));
      run(sim, 5);
      const mid = sim.stateHash();
      run(sim, 60);
      return [mid, sim.stateHash()];
    };
    expect(play(true)).toEqual(play(true));
    expect(play(true)[1]).not.toBe(play(false)[1]);
  });

  it('wakes sleeping fruits', () => {
    const sim = makeSim(1);
    sim.place(2, 0, 0.5);
    run(sim, 400);
    const rest = sim.snapshot().fruits[0];
    expect(rest?.sleeping).toBe(true);
    sim.addField({ ticks: 1, kick: () => ({ x: 0, y: 4 }) });
    run(sim, 2);
    const f = sim.snapshot().fruits[0];
    expect(f?.sleeping).toBe(false);
    expect(f?.y).toBeGreaterThan((rest?.y ?? 0) + 0.05);
  });
});
