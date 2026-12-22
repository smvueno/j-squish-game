import { Graphics } from 'pixi.js';
import { guideDots } from './guide-dots';
import { toScreenX, toScreenY } from './layout';
import { ALPHA, COLOR, SIZE } from './tokens';
import type { Layout } from './types';

/** Opacity of the last guide dot against the first. */
const GUIDE_END_FADE = 0.25;

export interface JarSpec {
  width: number;
  height: number;
  wallThickness: number;
}

/** The jar and the game-over line: static shapes, redrawn only when the layout changes. */
export function drawJar(g: Graphics, l: Layout, jar: JarSpec, inside: number = COLOR.jarInside) {
  const left = toScreenX(l, -jar.width / 2);
  const right = toScreenX(l, jar.width / 2);
  const top = toScreenY(l, jar.height);
  const floor = toScreenY(l, 0);
  const wall = SIZE.wallDrawn * l.ppu;
  g.clear();
  g.roundRect(left, top, right - left, floor - top, SIZE.jarCorner * l.ppu).fill(inside);
  g.moveTo(left, top)
    .lineTo(left, floor - SIZE.jarCorner * l.ppu)
    .quadraticCurveTo(left, floor, left + SIZE.jarCorner * l.ppu, floor)
    .lineTo(right - SIZE.jarCorner * l.ppu, floor)
    .quadraticCurveTo(right, floor, right, floor - SIZE.jarCorner * l.ppu)
    .lineTo(right, top)
    .stroke({ width: wall, color: COLOR.jarWall, join: 'round', cap: 'round' });
}

export function drawLine(g: Graphics, l: Layout, jar: JarSpec, lineY: number) {
  const y = toScreenY(l, lineY);
  const dash = SIZE.dash * l.ppu;
  const left = toScreenX(l, -jar.width / 2);
  const right = toScreenX(l, jar.width / 2);
  g.clear();
  for (let x = left; x < right; x += dash * 2) {
    g.moveTo(x, y).lineTo(Math.min(x + dash, right), y);
  }
  g.stroke({ width: SIZE.lineWidth * l.ppu, color: COLOR.dangerLine, cap: 'round' });
}

/** Longest guide, in dots. */
const MAX_DOTS = 90;

/**
 * Dots along the path the held fruit will fly, at equal distances along the curve. `path` is the
 * sim's own prediction, one point per tick, so the dots sit exactly where the fruit will be. The
 * dots fade gently toward the end.
 */
export function drawGuide(
  g: Graphics,
  l: Layout,
  from: { x: number; y: number },
  path: readonly { x: number; y: number }[],
) {
  g.clear();
  for (const d of guideDots(from, path, SIZE.guideStep, MAX_DOTS, GUIDE_END_FADE)) {
    g.circle(toScreenX(l, d.x), toScreenY(l, d.y), SIZE.guideDot * l.ppu).fill({
      color: COLOR.guide,
      alpha: ALPHA.guide * d.fade,
    });
  }
}
