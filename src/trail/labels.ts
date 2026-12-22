import { genTables } from '../levelgen';
import { nodeAt, type Rect } from './layout';
import { trailTables, type TrailTables } from './tables';

/** What a level label can take around its node: the stars below it, the badge or ribbon above, a new-rule tag beside it. */
const STARS_BELOW = { w: 66, h: 28 };
const ABOVE = { w: 84, h: 30 };
const TAG = { w: 132, h: 30, gap: 8 };
/** Does a circle at (x, y) with radius r touch the box? */
export function circleHitsRect(x: number, y: number, r: number, b: Rect): boolean {
  const dx = Math.max(Math.abs(x - b.x) - b.w / 2, 0);
  const dy = Math.max(Math.abs(y - b.y) - b.h / 2, 0);
  return dx * dx + dy * dy < r * r;
}

/** The boxes around a node that scenery keeps out of: stars below, badge or ribbon above, rule tag beside. */
export function labelBoxes(n: number, t: TrailTables = trailTables): Rect[] {
  const g = nodeAt(n, t);
  const boxes: Rect[] = [
    { x: g.x, y: g.y - g.size / 2 - STARS_BELOW.h / 2 + 2, w: STARS_BELOW.w, h: STARS_BELOW.h },
  ];
  if (g.kind !== 'normal')
    boxes.push({ x: g.x, y: g.y + g.size / 2 + ABOVE.h / 2 - 8, w: ABOVE.w, h: ABOVE.h });
  if (genTables.rules.some((r) => r.from === n)) {
    const dir = g.x > 0 ? -1 : 1;
    boxes.push({ x: g.x + dir * (g.size / 2 + TAG.gap + TAG.w / 2), y: g.y, w: TAG.w, h: TAG.h });
  }
  return boxes;
}
