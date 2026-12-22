import { genTables, levelSeed } from '../levelgen';
import { createRng } from '../rng';
import { bannerOf, nodeAt, segmentPoints, TAIL_PX, type NodeGeo, type Rect } from './layout';
import { trailTables, type TrailTables } from './tables';
import { labelBoxes } from './labels';
import { lastLevel, themeFor, worldCount } from './themes';

/** A stream or inlet: a band of water around a line (flat x,y list). An inlet's line ends in the sea. */
export interface Band {
  pts: number[];
  half: number;
  inlet: boolean;
}
export interface Pond {
  x: number;
  y: number;
  rx: number;
  ry: number;
}
/** The sea: x of the coast every `step` pixels from `y0` up; the water lies on `side` of it. */
export interface Sea {
  side: 1 | -1;
  y0: number;
  step: number;
  xs: number[];
}

export interface Terrain {
  world: number;
  /** The world's ground, bottom and top, in trail pixels. */
  lo: number;
  hi: number;
  sea: Sea | null;
  bands: Band[];
  pond: Pond | null;
  /** Every point of the world's path (flat x,y), and the road width. */
  path: number[];
  road: number;
}

/** Ground below level 1 and above the end of the path that is still drawn. */
export const EDGE_PX = 420;
/** Where water may go: the column, and a little past it so shores run off the screen. */
const SPAN = 240;
const POND_RATIO = 0.62;

const distToLine = (pts: readonly number[], x: number, y: number): number => {
  let best = Infinity;
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const ax = pts[i] as number;
    const ay = pts[i + 1] as number;
    const dx = (pts[i + 2] as number) - ax;
    const dy = (pts[i + 3] as number) - ay;
    const len = dx * dx + dy * dy || 1;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len));
    best = Math.min(best, Math.hypot(ax + u * dx - x, ay + u * dy - y));
  }
  return best;
};

export const coastAt = (s: Sea, y: number): number => {
  const f = Math.max(0, Math.min(s.xs.length - 1, (y - s.y0) / s.step));
  const i = Math.floor(f);
  const a = s.xs[i] as number;
  const b = s.xs[Math.min(i + 1, s.xs.length - 1)] as number;
  return a + (b - a) * (f - i);
};

/** How deep into water a point is: positive inside water (pixels to the shore), negative on land (pixels to the water). */
export function depthAt(tr: Terrain, x: number, y: number): number {
  let d = -Infinity;
  if (tr.sea) {
    const s = tr.sea;
    const inside = s.side * (x - coastAt(s, y)) > 0;
    let near = Infinity;
    const from = Math.max(0, Math.floor((y - s.y0 - 120) / s.step));
    const to = Math.min(s.xs.length - 1, Math.ceil((y - s.y0 + 120) / s.step));
    for (let i = from; i <= to; i++)
      near = Math.min(near, Math.hypot((s.xs[i] as number) - x, s.y0 + i * s.step - y));
    d = inside ? near : -near;
  }
  for (const b of tr.bands) d = Math.max(d, b.half - distToLine(b.pts, x, y));
  const p = tr.pond;
  if (p) {
    const e = Math.hypot((x - p.x) / p.rx, (y - p.y) / p.ry);
    d = Math.max(d, (1 - e) * p.ry);
  }
  return d;
}

/** The world's bottom and top on the trail. */
function bandOf(w: number, t: TrailTables): { lo: number; hi: number } {
  const lo = w === 1 ? nodeAt(1, t).y - EDGE_PX : bannerOf(w, t).y;
  const hi =
    w === worldCount(t) ? nodeAt(lastLevel(t), t).y + TAIL_PX + EDGE_PX : bannerOf(w + 1, t).y;
  return { lo, hi };
}

/** A line across the world through (cx, cy), leaning and waving a little, from x0 to x1. */
function line(cx: number, cy: number, lean: number, wave: number, x0: number, x1: number) {
  const pts: number[] = [];
  for (let x = x0; x <= x1 + 0.1; x += 10)
    pts.push(x, cy + lean * (x - cx) + wave * Math.sin((x - cx) / 55));
  return pts;
}

function build(w: number, t: TrailTables): Terrain {
  const theme = themeFor(w, t);
  const plan = theme.water;
  const W = genTables.worldLength;
  const first = (w - 1) * W + 1;
  const { lo, hi } = bandOf(w, t);
  const path: number[] = [];
  for (let n = Math.max(1, first - 1); n <= first + W - 1; n++) path.push(...segmentPoints(n, t));
  const nodes = Array.from({ length: W }, (_, i) => nodeAt(first + i, t));
  const road = Math.max(...nodes.map((g) => g.road));
  const gates: Rect[] = [bannerOf(w, t), bannerOf(w + 1, t)];
  const rng = createRng(levelSeed(0x7e44, w, 1));
  const tr: Terrain = { world: w, lo, hi, sea: null, bands: [], pond: null, path, road };

  if (plan.sea) {
    const side = plan.sea === 'right' ? 1 : -1;
    const step = 12;
    const raw: number[] = [];
    for (let y = lo; y <= hi; y += step) {
      let reach = -SPAN;
      for (let i = 0; i < path.length; i += 2)
        if (Math.abs((path[i + 1] as number) - y) < 60)
          reach = Math.max(reach, side * (path[i] as number) + road);
      for (const g of nodes)
        if (Math.abs(g.y - y) < g.size)
          reach = Math.max(reach, side * g.x + g.size / 2 + 24 - Math.abs(g.y - y) * 0.3);
      raw.push(reach + 26 + 9 * Math.sin(y / 97));
    }
    // Widen, then soften, so the coast swings in gentle bays instead of copying every bend.
    const wide = raw.map((_, i) => Math.max(...raw.slice(Math.max(0, i - 4), i + 5)));
    const soft = wide.map((_, i) => {
      const part = wide.slice(Math.max(0, i - 5), i + 6);
      return part.reduce((s, v) => s + v, 0) / part.length;
    });
    tr.sea = {
      side,
      y0: lo,
      step,
      xs: soft.map((v) => side * Math.min(SPAN + 20, Math.max(-60, v))),
    };
  }

  /** Is this water clear of the nodes and gates, and crossed by the path only briefly? */
  const clean = (b: Band): boolean => {
    for (const g of [...nodes, nodeAt(Math.max(1, first - 1), t)])
      if (distToLine(b.pts, g.x, g.y) < g.size / 2 + b.half + 8) return false;
    for (const g of nodes)
      for (const box of labelBoxes(g.n, t))
        if (distToLine(b.pts, box.x, box.y) < box.h / 2 + b.half - 14) return false;
    for (const box of gates)
      if (distToLine(b.pts, box.x, box.y) < box.h / 2 + b.half - 14) return false;
    let run = 0;
    for (let i = 0; i < path.length; i += 2) {
      const wet = distToLine(b.pts, path[i] as number, path[i + 1] as number) < b.half + road;
      run = wet ? run + 1 : 0;
      // Path points are about 12 pixels apart: a long wet run means the path walks along the water.
      if (run * 12 > b.half * 2 + 70) return false;
    }
    return true;
  };

  const kinds = [
    ...Array.from({ length: plan.streams }, () => false),
    ...Array.from({ length: plan.inlets }, () => true),
  ];
  kinds.forEach((inlet, i) => {
    const k = Math.round((plan.at[i] as number) * W);
    const order = Array.from({ length: W - 5 }, (_, j) => first + 2 + j).sort(
      (p, q) => Math.abs(p - first - k) - Math.abs(q - first - k),
    );
    for (const n of order) {
      // Cross where the path is farthest from both its levels.
      const seg = segmentPoints(n, t);
      const a = nodeAt(n, t);
      const z = nodeAt(n + 1, t);
      let mid = 0;
      let room = -1;
      for (let j = 0; j < seg.length; j += 2) {
        const x = seg[j] as number;
        const y = seg[j + 1] as number;
        const r = Math.min(Math.hypot(x - a.x, y - a.y), Math.hypot(x - z.x, y - z.y));
        if (r > room) [room, mid] = [r, j];
      }
      const cx = seg[mid] as number;
      const cy = seg[mid + 1] as number;
      // The water runs across the path: its lean follows the path's own direction there.
      const dx =
        (seg[Math.min(mid + 2, seg.length - 2)] as number) - (seg[Math.max(mid - 2, 0)] as number);
      const dy =
        (seg[Math.min(mid + 3, seg.length - 1)] as number) - (seg[Math.max(mid - 1, 1)] as number);
      const across = Math.abs(dy) > 1e-6 ? Math.max(-0.7, Math.min(0.7, -dx / dy)) : 0;
      for (let at = 0; at < 8; at++) {
        const lean = across + (rng.next() - 0.5) * 0.3;
        const wave = 4 + rng.next() * 8;
        let pts: number[];
        if (inlet && tr.sea) {
          const s = tr.sea;
          const tip = cx - s.side * (60 + rng.next() * 50);
          const end = coastAt(s, cy) + s.side * 30;
          pts = line(cx, cy, lean, wave, Math.min(tip, end), Math.max(tip, end));
        } else pts = line(cx, cy, lean, wave, -SPAN, SPAN);
        const b: Band = { pts, half: plan.half, inlet };
        if (!clean(b) || tr.bands.some((o) => distToLine(o.pts, cx, cy) < 160)) continue;
        tr.bands.push(b);
        return;
      }
    }
  });

  if (plan.pond) {
    const labels = nodes.flatMap((g) => labelBoxes(g.n, t));
    let best: Pond | null = null;
    for (let y = (nodes[2] as NodeGeo).y; y < (nodes[W - 3] as NodeGeo).y; y += 16)
      for (let x = -150; x <= 150; x += 12) {
        let free = 76;
        for (let i = 0; i < path.length && free > 30; i += 2)
          free = Math.min(
            free,
            Math.hypot((path[i] as number) - x, ((path[i + 1] as number) - y) / POND_RATIO) -
              road -
              14,
          );
        for (const g of nodes)
          free = Math.min(free, Math.hypot(g.x - x, (g.y - y) / POND_RATIO) - g.size / 2 - 40);
        for (const b of tr.bands) free = Math.min(free, distToLine(b.pts, x, y) - b.half - 60);
        for (const box of labels) {
          const dx = Math.max(Math.abs(x - box.x) - box.w / 2, 0);
          const dy = Math.max(Math.abs(y - box.y) - box.h / 2, 0) / POND_RATIO;
          free = Math.min(free, Math.hypot(dx, dy) - 10);
        }
        for (const box of gates)
          free = Math.min(free, Math.hypot(box.x - x, (box.y - y) / POND_RATIO) - box.w / 2 - 20);
        // A pond near the middle of the screen reads better than one cut by its edge.
        const score = free - Math.abs(x) * 0.08;
        if (free >= 38 && (!best || score > best.rx - Math.abs(best.x) * 0.08))
          best = { x, y, rx: free, ry: free * POND_RATIO };
      }
    tr.pond = best;
  }
  return tr;
}

const cache = new WeakMap<TrailTables, Map<number, Terrain>>();
/** A world's ground and water, worked out once from its path. */
export function terrainOf(w: number, t: TrailTables = trailTables): Terrain {
  let m = cache.get(t);
  if (!m) {
    m = new Map();
    cache.set(t, m);
  }
  let tr = m.get(w);
  if (!tr) {
    tr = build(w, t);
    m.set(w, tr);
  }
  return tr;
}
