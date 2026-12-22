import { describe, expect, it } from 'vitest';
import { fitFor, STAGE_MAX_W } from './fit';

describe('fitFor', () => {
  it('keeps full size from the design box up', () => {
    for (const [w, h] of [
      [360, 640],
      [390, 844],
      [430, 932],
    ] as const)
      expect(fitFor(w, h)).toMatchObject({ width: w, zoom: 1, turn: false });
  });
  it('zooms the UI out on small and short screens', () => {
    expect(fitFor(320, 568).zoom).toBeCloseTo(0.8875);
    expect(fitFor(360, 500).zoom).toBeCloseTo(0.78125);
  });
  it('centres a phone-width stage on tablets and desktops without zooming', () => {
    for (const [w, h] of [
      [768, 1024],
      [1366, 768],
      [1920, 1080],
    ] as const)
      expect(fitFor(w, h)).toMatchObject({ width: STAGE_MAX_W, height: h, zoom: 1, turn: false });
  });
  it('asks a phone on its side to turn', () => {
    expect(fitFor(844, 390).turn).toBe(true);
    expect(fitFor(640, 360).turn).toBe(true);
  });
});
