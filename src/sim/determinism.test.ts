import { beforeAll, describe, expect, it } from 'vitest';
import { baseTuning } from '../content';
import { createRng } from '../rng';
import { initPhysics } from './physics';
import { makeSim } from './test-helpers';
import type { SimEvent } from './types';

beforeAll(initPhysics);

/** A scripted endless run: a drop at a seeded x every cooldown, as a player tapping fast would. */
function replay(seed: number, ticks: number) {
  const sim = makeSim(seed);
  const inputs = createRng(1234);
  const half = baseTuning.jar.width / 2;
  const events: SimEvent[] = [];
  for (let i = 0; i < ticks; i++) {
    if (i % baseTuning.dropCooldownTicks === 0) sim.drop(inputs.next() * 2 * half - half);
    sim.step();
    events.push(...sim.events());
  }
  const result = { hash: sim.stateHash(), events, snap: sim.snapshot() };
  sim.dispose();
  return result;
}

describe('determinism', () => {
  it('same seed and inputs give the identical state hash and event stream', () => {
    const a = replay(77, 1800);
    const b = replay(77, 1800);
    expect(a.events.filter((e) => e.type === 'merge').length).toBeGreaterThan(10);
    expect(a.hash).toBe(b.hash);
    expect(a.events).toEqual(b.events);
  });

  it('a different seed gives a different run', () => {
    expect(replay(77, 600).hash).not.toBe(replay(78, 600).hash);
  });

  it('matches the golden replay hash', () => {
    // Pinned on Node 22. Changes only when physics, data or sim rules change on purpose;
    // then update it in the same commit and say why. Plan task 4.5 checks it on phones.
    const { hash, snap } = replay(77, 1800);
    expect({ hash, tick: snap.tick, score: snap.score }).toEqual(GOLDEN);
  });
});

// Changed on purpose: a combo pays (was score 707). With comboMax 1 the old hash still comes out: same physics.
const GOLDEN = { hash: 3161499753, tick: 1800, score: 2314 };
