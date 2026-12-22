import { genTables, levelSeed } from '../levelgen';
import { createRng } from '../rng';
import { circleHitsRect, labelBoxes } from './labels';
import { bannerOf, nodeAt } from './layout';
import { trailTables, type TrailTables } from './tables';
import { depthAt, terrainOf, type Terrain } from './terrain';
import { themeFor, worldCount } from './themes';
import type { SceneryItemDef, SceneryKind, Zone } from './types';

export interface SceneryItem {
  /** Stable name, so the screen can keep one element per item. */
  key: string;
  kind: SceneryKind;
  /** Centre, in trail pixels (x right of the middle, y up from level 1). */
  x: number;
  y: number;
  /** Half the size of its picture. */
  r: number;
  flip: boolean;
  world: number;
  /** A small ground mark: drawn flat, never counted as a piece of scenery. */
  mark: boolean;
}

/** The trail is shown in a column this wide (half of it each side of the middle). */
export const VIEW_HALF = 190;
/** A piece stays this far inside the column, so nothing is cut by the screen edge. */
const EDGE = 4;
/** Ground marks: their own size and spacing. */
const MARK_R = 7;

/** Distance from (x, y) to the nearest point of the path (flat x,y list). */
function pathDist(pts: readonly number[], x: number, y: number): number {
  let best = Infinity;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i] as number;
    const ay = pts[i + 1] as number;
    if (Math.abs(ay - y) > 160 && Math.abs((pts[i + 3] as number) - y) > 160) continue;
    const dx = (pts[i + 2] as number) - ax;
    const dy = (pts[i + 3] as number) - ay;
    const len = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len));
    best = Math.min(best, Math.hypot(ax + u * dx - x, ay + u * dy - y));
  }
  return best;
}

/**
 * Which zone a piece of radius r at (x, y) stands in, or null when it straddles two. Its foot (the
 * bottom of its picture) and its middle must agree, so nothing hangs over water or floats on land.
 */
export function zoneAt(tr: Terrain, x: number, y: number, r: number): Exclude<Zone, 'path'> | null {
  const mid = depthAt(tr, x, y);
  const foot = depthAt(tr, x, y - r * 0.8);
  const sides = Math.min(depthAt(tr, x - r * 0.8, y), depthAt(tr, x + r * 0.8, y));
  if (mid > r * 0.75 && foot > 4 && sides > 2) return 'water';
  const dry = Math.max(mid, foot, depthAt(tr, x - r * 0.8, y), depthAt(tr, x + r * 0.8, y));
  if (dry < -r * 0.15 - 2) return dry > -r - 16 ? 'shore' : 'land';
  return null;
}

function place(w: number, t: TrailTables): SceneryItem[] {
  const tr = terrainOf(w, t);
  const theme = themeFor(w, t);
  const W = genTables.worldLength;
  const first = (w - 1) * W + 1;
  const rng = createRng(levelSeed(0x5ce, w, 3));
  const near: number[] = [];
  for (let m = Math.max(1, first - 3); m <= Math.min(first + W + 2, worldCount(t) * W); m++)
    near.push(m);
  const boxes = [...near.flatMap((m) => labelBoxes(m, t)), bannerOf(w, t), bannerOf(w + 1, t)];
  const kept: SceneryItem[] = [];

  const free = (x: number, y: number, r: number, gap: number): boolean => {
    if (Math.abs(x) + r > VIEW_HALF - EDGE) return false;
    if (y - r < tr.lo + 10 || y + r > tr.hi - 10) return false;
    if (pathDist(tr.path, x, y) < tr.road / 2 + r + gap) return false;
    for (const m of near) {
      const g = nodeAt(m, t);
      if (Math.hypot(g.x - x, g.y - y) < g.size / 2 + r + gap + 4) return false;
    }
    for (const b of boxes) if (circleHitsRect(x, y, r + gap, b)) return false;
    for (const o of kept) if (Math.hypot(o.x - x, o.y - y) < o.r + r + gap) return false;
    return true;
  };
  const add = (kind: SceneryKind, x: number, y: number, r: number, mark = false) =>
    kept.push({
      key: `${String(w)}.${String(kept.length)}`,
      kind,
      x: Math.round(x),
      y: Math.round(y),
      r,
      flip: rng.next() < 0.5,
      world: w,
      mark,
    });

  // Landmarks first, as near their level as there is room.
  for (const lm of theme.scenery.landmarks) {
    const g = nodeAt(first + lm.at - 1, t);
    let best: { x: number; y: number; d: number } | null = null;
    for (let y = g.y - 700; y <= g.y + 700; y += 8)
      for (let x = -170; x <= 170; x += 8) {
        const d = Math.hypot(x - g.x, y - g.y);
        if (best && d >= best.d) continue;
        if (zoneAt(tr, x, y, lm.r) !== lm.on || !free(x, y, lm.r, t.scenery.gapPx)) continue;
        best = { x, y, d };
      }
    if (best) add(lm.kind, best.x, best.y, lm.r);
  }

  // Then pieces on a loose grid, each spot taking a kind that fits its ground.
  const items = Object.entries(theme.scenery.items) as [SceneryKind, SceneryItemDef][];
  // A slow wave over the world splits it into patches, so pieces grow in groups with open ground between.
  const patchAt = (x: number, y: number) =>
    Math.sin(x / 62 + w * 1.7) * Math.cos(y / 140 + w) + 0.45 * Math.sin((x + y) / 95);
  const S = t.scenery.spacing;
  for (let gy = tr.lo + S / 2; gy < tr.hi; gy += S * 0.86)
    for (let gx = -VIEW_HALF + S / 2; gx < VIEW_HALF; gx += S) {
      const x = Math.round(gx + (rng.next() - 0.5) * S * 0.8);
      const y = Math.round(gy + (rng.next() - 0.5) * S * 0.7);
      const v = patchAt(x, y);
      if (rng.next() > theme.scenery.density * (Math.abs(v) < 0.25 ? 0.1 : 1)) continue;
      // Open water stays mostly open: a boat or a float here and there.
      if (tr.sea && depthAt(tr, x, y) > 0 && rng.next() > 0.3) continue;
      const fits = items.filter(([, d]) => {
        if (d.on === 'path') {
          const p = pathDist(tr.path, x, y) - tr.road / 2 - d.r;
          return (
            p > t.scenery.gapPx && p < t.scenery.gapPx + 22 && zoneAt(tr, x, y, d.r) === 'land'
          );
        }
        const z = zoneAt(tr, x, y, d.r);
        return z === d.on || (d.on === 'land' && z === 'shore' && depthAt(tr, x, y) < -d.r - 6);
      });
      const weight = (d: SceneryItemDef) =>
        d.w * (d.patch === 0 ? 1 : d.patch * v > 0.2 ? 4 : 0.12);
      const total = fits.reduce((s, [, d]) => s + weight(d), 0);
      let at = rng.next() * total;
      const pick = fits.find(([, d]) => (at -= weight(d)) < 0);
      if (!pick) continue;
      const r = Math.round(pick[1].r * (0.9 + rng.next() * 0.2));
      const z = zoneAt(tr, x, y, r);
      const on = pick[1].on;
      const right = on === 'water' || on === 'shore' ? z === on : z === 'land' || z === 'shore';
      if (right && free(x, y, r, t.scenery.gapPx)) add(pick[0], x, y, r);
    }

  // Small ground marks fill some of what is left: grass on land, wave marks on water.
  for (let gy = tr.lo + 20; gy < tr.hi; gy += 34)
    for (let gx = -VIEW_HALF + 20; gx < VIEW_HALF; gx += 38) {
      const x = Math.round(gx + (rng.next() - 0.5) * 24);
      const y = Math.round(gy + (rng.next() - 0.5) * 20);
      if (rng.next() > 0.12) continue;
      const z = zoneAt(tr, x, y, MARK_R + 4);
      const kind = z === 'water' ? 'wave' : z === 'land' ? theme.scenery.mark : null;
      if (kind && free(x, y, MARK_R, 4)) add(kind, x, y, MARK_R, true);
    }
  return kept;
}

const cache = new WeakMap<TrailTables, Map<number, SceneryItem[]>>();

/** Every piece of scenery of a world, placed once by its rules and kept. */
export function sceneryOf(w: number, t: TrailTables = trailTables): SceneryItem[] {
  let map = cache.get(t);
  if (!map) {
    map = new Map();
    cache.set(t, map);
  }
  let list = map.get(w);
  if (!list) {
    list = place(w, t);
    map.set(w, list);
  }
  return list;
}

/** The scenery that can show between fromY and toY (trail pixels up from level 1). */
export function sceneryIn(fromY: number, toY: number, t: TrailTables = trailTables): SceneryItem[] {
  const out: SceneryItem[] = [];
  for (let w = 1; w <= worldCount(t); w++) {
    const tr = terrainOf(w, t);
    if (tr.hi < fromY || tr.lo > toY) continue;
    for (const s of sceneryOf(w, t)) if (s.y + s.r >= fromY && s.y - s.r <= toY) out.push(s);
  }
  return out;
}
