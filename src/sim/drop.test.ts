import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning, fruitChain } from '../content';
import { initPhysics } from './physics';
import { makeSim, ofType, run } from './test-helpers';

beforeAll(initPhysics);

describe('drop', () => {
  it('releases the current fruit at the drop height and moves the queue on', () => {
    const sim = makeSim(5);
    const before = sim.snapshot();
    const id = sim.drop(0.5);
    expect(id).not.toBeNull();
    const [spawn] = ofType(sim.events(), 'spawn');
    expect(spawn).toMatchObject({
      cause: 'drop',
      tier: before.current,
      x: 0.5,
      y: baseTuning.dropY,
    });
    expect(sim.snapshot().current).toBe(before.next);
  });

  it('only drops fruits from the first dropPool tiers', () => {
    const sim = makeSim(9);
    for (let i = 0; i < 40; i++) {
      sim.drop(0);
      run(sim, baseTuning.dropCooldownTicks);
    }
    const tiers = ofType(sim.events(), 'spawn');
    expect(sim.snapshot().next).toBeLessThan(baseTuning.dropPool);
    for (const s of tiers) if (s.cause === 'drop') expect(s.tier).toBeLessThan(baseTuning.dropPool);
  });

  it('keeps the fruit inside the jar walls', () => {
    const sim = makeSim();
    const tier = sim.snapshot().current;
    sim.drop(1000);
    const [spawn] = ofType(sim.events(), 'spawn');
    const edge = baseTuning.jar.width / 2 - (fruitChain[tier]?.radius ?? 0);
    expect(spawn?.x).toBeCloseTo(edge);
  });

  it('waits for the cooldown between drops', () => {
    const sim = makeSim();
    expect(sim.drop(0)).not.toBeNull();
    expect(sim.drop(0)).toBeNull();
    run(sim, baseTuning.dropCooldownTicks - 1);
    expect(sim.drop(0)).toBeNull();
    run(sim, 1);
    expect(sim.drop(0)).not.toBeNull();
  });
});

describe('contact and sleep events', () => {
  it('a dropped fruit lands once with a real speed, then sleeps', () => {
    const sim = makeSim();
    const id = sim.drop(0);
    const events = run(sim, 400);
    const lands = ofType(events, 'land');
    expect(lands).toHaveLength(1);
    expect(lands[0]?.id).toBe(id);
    // Falling about 8 units under gravity 18 means hitting the floor at roughly 17 units/s.
    expect(lands[0]?.strength).toBeGreaterThan(10);
    expect(ofType(events, 'sleep')).toContainEqual(expect.objectContaining({ id, asleep: true }));
    expect(sim.snapshot().fruits[0]?.sleeping).toBe(true);
  });

  it('a fruit hit by a falling fruit reports an impact with the closing speed', () => {
    const sim = makeSim();
    const below = sim.place(4, 0, 0.62);
    run(sim, 60);
    const above = sim.place(3, 0, 6);
    const events = run(sim, 120);
    expect(ofType(events, 'land')).toMatchObject([{ id: above }]);
    const impacts = ofType(events, 'impact');
    expect(impacts[0]).toMatchObject({ id: below, otherId: above });
    expect(impacts[0]?.strength).toBeGreaterThan(8);
  });
});
