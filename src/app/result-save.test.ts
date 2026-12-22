import { beforeAll, describe, expect, it } from 'vitest';
import { createLevelRun } from '../level';
import { makeLevel } from '../levelgen';
import { initPhysics } from '../sim';
import { createStorage } from '../storage';
import { createProgressStore } from './progress-store';
import { saveResult } from './result-save';

beforeAll(initPhysics);

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};
const win = { won: true, stars: 3, score: 900, drops: 20, gen: 2 };

describe('test runs (a power-up given from Developer tuning)', () => {
  it('a normal run saves its result and opens the next level', () => {
    const store = createProgressStore(createStorage(memory()));
    const run = createLevelRun(makeLevel(1));
    expect(run.testRun()).toBe(false);
    expect(saveResult(store, 1, run, win)).toBe(true);
    expect(store.record(1)?.stars).toBe(3);
    expect(store.next()).toBe(2);
    run.dispose();
  });

  it('a run that was given a vegetable saves no stars, no tries and opens nothing', () => {
    const backend = memory();
    const store = createProgressStore(createStorage(backend));
    const run = createLevelRun(makeLevel(1));
    run.give('radish');
    expect(run.testRun()).toBe(true);
    expect(run.slots()).toContain('radish');
    expect(saveResult(store, 1, run, win)).toBe(false);
    expect(store.record(1)).toBeNull();
    expect(store.next()).toBe(1);
    expect(createProgressStore(createStorage(backend)).record(1)).toBeNull();
    run.dispose();
  });
});
