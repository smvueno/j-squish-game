import { describe, expect, it } from 'vitest';
import { createPerfMeter } from './perf-meter';

describe('perf meter', () => {
  it('reports once per window and remembers the slowest frame for a few seconds', () => {
    const m = createPerfMeter(0.25);
    const run = (dt: number, n: number) =>
      Array.from({ length: n }, () => m.frame(dt)).filter((s) => s !== null);
    m.step(2);
    m.step(4);
    const first = run(1 / 64, 16);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ fps: 64, lowFps: 64, stepMs: 3 });
    expect(run(0.25, 1)[0]?.lowFps).toBe(4);
    expect(run(1 / 64, 16 * 4).at(-1)).toMatchObject({ fps: 64, lowFps: 4, stepMs: null });
    expect(run(1 / 64, 16 * 12).at(-1)?.lowFps).toBe(64);
  });
});
