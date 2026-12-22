import { genTables } from '../levelgen';
import { lastLevel, themeFor, worldCount } from './themes';
import { trailTables, type TrailTables } from './tables';
import { worldGeo, type NodeGeo, type NodeKind } from './world';

export type { NodeGeo, NodeKind };

/** A box by its centre, in trail pixels (x right of the middle, y up from level 1). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How far the trail's height reaches past the last boss (the path itself ends at the end sign). */
export const TAIL_PX = 460;

/** How far below the end sign's centre its post stands; the path ends there. */
const SIGN_FOOT_PX = 70;

export interface Layout {
  nodes: NodeGeo[];
  /** segs[n] is the flat x,y list of the path from node n to node n + 1 (n counted from 1). */
  segs: number[][];
  /** runMax[i] is the highest y among nodes 1 to i + 1. */
  runMax: number[];
  /** The gate each world is entered through. */
  gates: Map<number, Rect>;
  worlds: number;
  grow: (n: number) => void;
}

/** Every world is drawn on its own from level 1 at the middle and stacked above the one before, joined by a straight path through a gate. */
function createLayout(t: TrailTables): Layout {
  const W = genTables.worldLength;
  const nodes: NodeGeo[] = [];
  const segs: number[][] = [];
  const runMax: number[] = [];
  const gates = new Map<number, Rect>();
  const layout: Layout = { nodes, segs, runMax, gates, worlds: 0, grow: () => undefined };
  const { gapPx, width, height } = t.gate;

  function addWorld() {
    const w = layout.worlds + 1;
    const theme = themeFor(w, t);
    const geo = worldGeo(w, theme, t, W);
    // A world may lean its path to one side (the beach leaves room for the sea); the lean fades in
    // and out at its ends, so the path still meets the gates in the middle.
    const endY = (geo.nodes[geo.nodes.length - 1] as NodeGeo).y;
    const ease = (y: number) => {
      const e = Math.min(1, Math.max(0, Math.min(y, endY - y) / 220));
      return e * e * (3 - 2 * e);
    };
    const lean = (x: number, y: number) => x + theme.shift * ease(y);
    const base = nodes.length === 0 ? 0 : (nodes[nodes.length - 1] as NodeGeo).y + gapPx;
    if (nodes.length > 0) {
      const boss = nodes[nodes.length - 1] as NodeGeo;
      segs[boss.n] = [0, boss.y, 0, boss.y + gapPx * 0.5, 0, base];
      gates.set(w, { x: 0, y: boss.y + gapPx / 2, w: width, h: height });
    } else {
      gates.set(1, { x: 0, y: -112, w: width, h: height });
    }
    for (const g of geo.nodes) {
      nodes.push({ ...g, x: lean(g.x, g.y), y: g.y + base });
      runMax.push(Math.max(runMax.at(-1) ?? -Infinity, g.y + base));
    }
    geo.segs.forEach((pts, i) => {
      segs[(w - 1) * W + i + 1] = pts.map((v, k) =>
        k % 2 === 1 ? v + base : lean(v, pts[k + 1] as number),
      );
    });
    layout.worlds = w;
  }
  function addEnd() {
    // After the last boss the path runs a short way into the "coming soon" fog and ends at the foot
    // of the end sign: nothing walkable goes on beyond it.
    const boss = nodes[nodes.length - 1] as NodeGeo;
    const signY = boss.y + gapPx * 0.75;
    const top = signY - SIGN_FOOT_PX;
    const pts: number[] = [];
    for (let y = boss.y; y < top; y += 20) pts.push(0, y);
    pts.push(0, top);
    segs[boss.n] = pts;
    gates.set(layout.worlds + 1, { x: 0, y: signY, w: width, h: height });
  }
  layout.grow = () => {
    // The trail is short and ends, so it is built whole the first time anything is asked.
    if (layout.worlds > 0) return;
    while (layout.worlds < worldCount(t)) addWorld();
    addEnd();
  };
  return layout;
}

const layouts = new WeakMap<TrailTables, Layout>();
/** The layout for a table set; built world by world as far as asked, then kept. */
export function layoutFor(t: TrailTables = trailTables): Layout {
  let l = layouts.get(t);
  if (!l) {
    l = createLayout(t);
    layouts.set(t, l);
  }
  return l;
}

/** Where level n sits and how it looks (depth, size, kind). Only levels on the trail have a place. */
export function nodeAt(n: number, t: TrailTables = trailTables): NodeGeo {
  const l = layoutFor(t);
  l.grow(n);
  const g = l.nodes[n - 1];
  if (!g) throw new Error(`level ${String(n)} is not on the trail (1 to ${String(lastLevel(t))})`);
  return g;
}

/** The path from level n to level n + 1 as flat x,y pairs, close enough together to draw as lines. */
export function segmentPoints(n: number, t: TrailTables = trailTables): readonly number[] {
  const l = layoutFor(t);
  l.grow(n + 1);
  const s = l.segs[n];
  if (!s) throw new Error(`no path after level ${String(n)}`);
  return s;
}

/**
 * The gate a world is entered through (world 1's sits under level 1, the others between the world
 * before and it). The one after the last world is the "coming soon" sign at the end of the path.
 */
export function bannerOf(world: number, t: TrailTables = trailTables): Rect {
  const l = layoutFor(t);
  l.grow(1);
  const g = l.gates.get(Math.min(Math.max(world, 1), worldCount(t) + 1));
  if (!g) throw new Error(`no gate for world ${String(world)}`);
  return g;
}

/** How high the whole trail reaches: the last boss and the path running on past it. */
export function trailHeight(t: TrailTables = trailTables): number {
  return nodeAt(lastLevel(t), t).y + TAIL_PX;
}

/**
 * The levels that can touch the band `fromY` to `toY` (pixels up from level 1), with `pad` levels
 * extra each side for bends that double back.
 */
export function levelsInBand(
  fromY: number,
  toY: number,
  pad = 6,
  t: TrailTables = trailTables,
): { first: number; last: number } {
  const l = layoutFor(t);
  l.grow(1);
  const firstAbove = (y: number) => {
    let lo = 0;
    let hi = l.runMax.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if ((l.runMax[mid] as number) >= y) hi = mid;
      else lo = mid + 1;
    }
    return lo + 1;
  };
  const first = Math.max(1, firstAbove(fromY) - pad);
  const last = Math.min(l.nodes.length, firstAbove(toY) + pad);
  return { first: Math.min(first, last), last };
}
