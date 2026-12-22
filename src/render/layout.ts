import { SIZE } from './tokens';
import type { Layout } from './types';

/**
 * Space kept around the drawn jar, in world units. The physics wall is thicker than the drawn
 * one, but only the drawn wall needs to be on screen, so the jar can use nearly the full width.
 */
const AIR = 0.17;
export const SIDE_ROOM = SIZE.wallDrawn / 2 + AIR;
const BOTTOM_ROOM = SIZE.wallDrawn / 2 + 0.1;
/** Room above the drop height: the held fruit raised to its highest spot, with its squash. */
const TOP_MARGIN = 1.05;
const BOTTOM_PAD_PX = 4;

export interface JarShape {
  width: number;
  wallThickness: number;
  dropY: number;
}

/**
 * Fit the jar into the room actually left between the top bar and the bar at the foot (the power-up tray), as large as it goes. The jar is always the same size in world units, so every
 * phone plays the same level; only the zoom changes.
 */
export function computeLayout(
  width: number,
  height: number,
  hudHeight: number,
  jar: JarShape,
  footHeight = 0,
): Layout {
  const worldW = jar.width + 2 * SIDE_ROOM;
  const worldH = jar.dropY + TOP_MARGIN + BOTTOM_ROOM;
  const freeH = Math.max(1, height - hudHeight - footHeight - BOTTOM_PAD_PX);
  const ppu = Math.min(width / worldW, freeH / worldH);
  const top = hudHeight + (freeH - worldH * ppu) / 2;
  return {
    ppu,
    originX: width / 2,
    originY: top + (jar.dropY + TOP_MARGIN) * ppu,
    width,
    height,
  };
}

export const toScreenX = (l: Layout, x: number) => l.originX + x * l.ppu;
export const toScreenY = (l: Layout, y: number) => l.originY - y * l.ppu;
export const toWorldX = (l: Layout, sx: number) => (sx - l.originX) / l.ppu;
export const toWorldY = (l: Layout, sy: number) => (l.originY - sy) / l.ppu;
