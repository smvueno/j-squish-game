import type { Graphics } from 'pixi.js';
import { WAITING } from './tokens';

/**
 * The gold halo round a fruit that waits for its partner: a breathing ring with sparkles circling
 * it. (x, y) and r are on screen, t is in seconds.
 */
export function drawWaiting(g: Graphics, x: number, y: number, r: number, t: number) {
  const beat = 0.5 + 0.5 * Math.sin(t * WAITING.rate);
  g.circle(x, y, r * (1.02 + 0.08 * beat)).stroke({
    width: r * 0.14,
    color: WAITING.color,
    alpha: 0.25 + 0.3 * beat,
  });
  g.circle(x, y, r * 1.02).stroke({ width: r * 0.05, color: WAITING.color, alpha: 0.95 });
  for (let i = 0; i < WAITING.sparks; i++) {
    const a = t * WAITING.turn + (i * 2 * Math.PI) / WAITING.sparks;
    const size = r * (0.07 + 0.05 * Math.sin(t * WAITING.rate + i));
    const sx = x + Math.cos(a) * r * 1.14;
    const sy = y + Math.sin(a) * r * 1.14;
    // A four-pointed twinkle.
    g.poly([
      sx,
      sy - size * 2,
      sx + size * 0.5,
      sy - size * 0.5,
      sx + size * 2,
      sy,
      sx + size * 0.5,
      sy + size * 0.5,
      sx,
      sy + size * 2,
      sx - size * 0.5,
      sy + size * 0.5,
      sx - size * 2,
      sy,
      sx - size * 0.5,
      sy - size * 0.5,
    ]).fill({ color: WAITING.spark });
  }
}
