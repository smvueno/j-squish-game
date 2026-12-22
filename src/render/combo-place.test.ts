import { describe, expect, it } from 'vitest';
import { comboPlace } from './combo-place';
import { computeLayout, toScreenY } from './layout';
import { STICKER } from './tokens';

describe('combo counter place', () => {
  const sizes: [number, number][] = [
    [390, 844],
    [360, 780],
    [360, 640],
  ];
  it.each(sizes)('stays between the jar opening and the line at %ix%i', (w, h) => {
    for (const width of [6.4, 5.2]) {
      const l = computeLayout(w, h, 130, { width, wallThickness: 0.5, dropY: 8.4 }, 90);
      const p = comboPlace(l, 9, 7.6, 1);
      const top = toScreenY(l, 9);
      const line = toScreenY(l, 7.6);
      // Its tallest moment: the peak of the pulse.
      const half = (STICKER.fontPx * STICKER.comboInk * p.scale * (1 + STICKER.comboPulse)) / 2;
      expect(p.y - half).toBeGreaterThan(top + 4);
      expect(p.y + half).toBeLessThan(line - 4);
      expect(Math.abs(p.y - (top + line) / 2)).toBeLessThan(2);
    }
  });
});
