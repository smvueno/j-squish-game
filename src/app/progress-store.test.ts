import { describe, expect, it } from 'vitest';
import { createStorage } from '../storage';
import { createProgressStore } from './progress-store';

const memory = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
};
const win = { won: true, stars: 2, score: 500, drops: 30, gen: 2 };

describe('progress store', () => {
  it('opens the next level on a win and keeps it after a reload', () => {
    const backend = memory();
    const a = createProgressStore(createStorage(backend));
    expect(a.next()).toBe(1);
    a.add(1, win);
    expect(a.next()).toBe(2);
    expect(a.stars()).toBe(2);
    const b = createProgressStore(createStorage(backend));
    expect(b.next()).toBe(2);
    expect(b.record(1)?.stars).toBe(2);
  });

  it('does not record a level that is not open, and a loss opens nothing', () => {
    const s = createProgressStore(createStorage(memory()));
    s.add(5, win);
    expect(s.record(5)).toBeNull();
    s.add(1, { ...win, won: false, stars: 0 });
    expect(s.next()).toBe(1);
    expect(s.record(1)?.tries).toBe(1);
  });

  it('resets to a fresh start, saved', () => {
    const backend = memory();
    const s = createProgressStore(createStorage(backend));
    s.add(1, win);
    s.reset();
    expect(s.next()).toBe(1);
    expect(createProgressStore(createStorage(backend)).next()).toBe(1);
  });
});
