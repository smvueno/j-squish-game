import { toScreenY } from './layout';
import { SIZE, STICKER } from './tokens';
import type { Layout } from './types';

/**
 * Where the combo counter goes: the middle of the gap between the jar's opening and the dashed
 * line, and no bigger than leaves even air above and below, also at the top of its pulse.
 * `wanted` is the scale it would like; returns the resting scale.
 */
export function comboPlace(l: Layout, jarHeight: number, lineY: number | null, wanted: number) {
  const top = toScreenY(l, jarHeight);
  const line = lineY ?? jarHeight - 1.4;
  const bottom = toScreenY(l, line) - (SIZE.lineWidth * l.ppu) / 2;
  const room = ((bottom - top) * STICKER.comboFill) / (STICKER.fontPx * STICKER.comboInk);
  return { y: (top + bottom) / 2, scale: Math.min(wanted, room / (1 + STICKER.comboPulse)) };
}
