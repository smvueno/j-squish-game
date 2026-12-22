import { beforeAll, describe, expect, it } from 'vitest';
import { playEndless } from '../bot';
import { canonicalTuning, endlessRules, parseEndless } from '../content';
import { initPhysics } from '../sim';
import { createEndlessRun } from './index';

beforeAll(initPhysics);

describe('endless mode', () => {
  it('plays on the canonical tuning with its own jar width; levels keep theirs', () => {
    const run = createEndlessRun(canonicalTuning, 1);
    expect(run.tuning.jar).toEqual({ ...canonicalTuning.jar, width: endlessRules.jarWidth });
    expect(canonicalTuning.jar.width).toBe(6.4);
    run.sim.dispose();
  });

  it('a seeded bot game comes out the same every time', () => {
    const play = () => playEndless(11, endlessRules, 40);
    const a = play();
    expect(a).toEqual(play());
    expect(a.drops).toBe(40);
    expect(a.score).toBeGreaterThan(0);
  });

  it('refuses broken data', () => {
    const good = { jarWidth: 6, first: { points: 1, popTiers: 1 }, spawn: [[1]], waiting: [1] };
    expect(parseEndless(good, 11)).toEqual(good);
    for (const bad of [{ spawn: [] }, { spawn: [[0, 0]] }, { waiting: [-1] }, { jarWidth: 0 }]) {
      expect(() => parseEndless({ ...good, ...bad }, 11)).toThrow('endless-run.json');
    }
  });
});
