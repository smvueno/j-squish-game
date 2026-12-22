import { describe, expect, it } from 'vitest';
import { endlessTuning } from '../content';
import { computeLayout, SIDE_ROOM, toScreenX, toScreenY, toWorldX } from './layout';
import { SIZE } from './tokens';

const jar = { ...endlessTuning.jar, dropY: endlessTuning.dropY };
const HUD = 84;

const phones: [number, number][] = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 915],
  [768, 1024],
  [1024, 600],
];

describe('layout', () => {
  it.each(phones)('keeps the whole jar and the drop area on a %i x %i screen', (w, h) => {
    const l = computeLayout(w, h, HUD, jar);
    // The drawn jar (its wall's outer edge) and the held fruit's highest spot are on screen.
    const half = jar.width / 2 + SIZE.wallDrawn / 2;
    expect(toScreenX(l, -half)).toBeGreaterThanOrEqual(0);
    expect(toScreenX(l, half)).toBeLessThanOrEqual(w);
    expect(toScreenY(l, jar.dropY + 1.0)).toBeGreaterThanOrEqual(HUD);
    expect(toScreenY(l, -SIZE.wallDrawn / 2)).toBeLessThanOrEqual(h);
  });

  it.each(phones)('leaves the foot bar free on a %i x %i screen', (w, h) => {
    const l = computeLayout(w, h, HUD, jar, 96);
    expect(toScreenY(l, -SIZE.wallDrawn / 2)).toBeLessThanOrEqual(h - 96);
    expect(toScreenY(l, jar.dropY + 1.0)).toBeGreaterThanOrEqual(HUD);
  });

  it('uses nearly the full width when the height allows it', () => {
    const l = computeLayout(393, 851, 120, jar, 150);
    const used = (jar.width + 2 * SIDE_ROOM) * l.ppu;
    expect(used).toBeCloseTo(393, 3);
  });

  it('puts the jar centre on the screen centre line', () => {
    const l = computeLayout(390, 844, HUD, jar);
    expect(toScreenX(l, 0)).toBe(195);
  });

  it('converts a screen x back to the same world x', () => {
    const l = computeLayout(412, 915, HUD, jar);
    expect(toWorldX(l, toScreenX(l, 1.7))).toBeCloseTo(1.7, 9);
  });

  it('zooms with the screen but never changes the jar size in world units', () => {
    const small = computeLayout(320, 568, HUD, jar);
    const large = computeLayout(768, 1024, HUD, jar);
    expect(large.ppu).toBeGreaterThan(small.ppu);
    expect((toScreenX(small, 3.2) - toScreenX(small, -3.2)) / small.ppu).toBeCloseTo(6.4, 9);
    expect((toScreenX(large, 3.2) - toScreenX(large, -3.2)) / large.ppu).toBeCloseTo(6.4, 9);
  });
});
