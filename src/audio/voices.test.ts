import { describe, expect, it } from 'vitest';
import { createVoices } from './voices';

const rule = { cap: 2, minGap: 0.05, priority: 1 };

describe('voices', () => {
  it('admits up to the per-sound cap, then refuses until one has ended', () => {
    const v = createVoices(10);
    expect(v.admit('a', 0, 0.3, rule)).toBe(true);
    expect(v.admit('a', 0.1, 0.4, rule)).toBe(true);
    expect(v.admit('a', 0.2, 0.5, rule)).toBe(false);
    expect(v.admit('a', 0.35, 0.6, rule)).toBe(true);
  });

  it('refuses a repeat of the same sound closer than its minimum gap', () => {
    const v = createVoices(10);
    expect(v.admit('a', 0, 0.1, rule)).toBe(true);
    expect(v.admit('a', 0.02, 0.12, rule)).toBe(false);
    expect(v.admit('b', 0.02, 0.12, rule)).toBe(true);
  });

  it('never holds more voices than the total cap', () => {
    const v = createVoices(3);
    const many = { cap: 99, minGap: 0, priority: 1 };
    let admitted = 0;
    for (let i = 0; i < 30; i++) if (v.admit(`s${String(i)}`, 0, 1, many)) admitted++;
    expect(admitted).toBe(3);
    expect(v.active(0.5)).toBe(3);
    expect(v.active(1)).toBe(0);
  });

  it('forgets everything on clear', () => {
    const v = createVoices(1);
    v.admit('a', 0, 5, rule);
    v.clear();
    expect(v.admit('a', 0, 5, rule)).toBe(true);
  });
});
