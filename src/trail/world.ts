import { levelSeed } from '../levelgen';
import { createRng, type Rng } from '../rng';
import { at, finish, walk, type Curve, type Pose } from './curve';
import { makeGen } from './styles';
import type { TrailTables } from './tables';
import type { Theme } from './types';

export type NodeKind = 'normal' | 'milestone' | 'boss';

export interface NodeGeo {
  n: number;
  x: number;
  y: number;
  /** Walk direction at the node, radians, 0 = up, positive = to the right. */
  heading: number;
  /** Depth: below 1 the node is far away, above 1 close. */
  scale: number;
  /** Node diameter, never below the tap-target minimum. */
  size: number;
  /** Path width here. */
  road: number;
  kind: NodeKind;
}

/** One world drawn on its own, level 1 at (0, 0). `issues` counts what could not be made clean. */
export interface WorldGeo {
  nodes: NodeGeo[];
  /** segs[i] is the flat x,y list of the path from local node i to i + 1. */
  segs: number[][];
  issues: number;
  /** What was not clean, for tests and tuning. */
  notes: string[];
}

const MARGIN = 8;
const MIN_GAP = 16;
/** The row of stars under a node. */
const STARS_PX = 22;
const SHIFTS = [0, 8, -8, 16, -16, 26, -26, 38, -38, 52, -52, 68, -68];
const ATTEMPTS = 32;
/** Air between a node and the nearest path that is not its own. */
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const lerp = (a: number, b: number, e: number) => a + (b - a) * e;

/** Depth per level: sections of a few levels each, blended smoothly; islands are near, their gaps far. */
function depthProfile(theme: Theme, rng: Rng, W: number, islandOf: number[]): number[] {
  const ds = theme.def.depths;
  const lo = Math.min(...ds);
  const hi = Math.max(...ds);
  const out: number[] = [];
  if (theme.def.pace.kind === 'islands') {
    for (let k = 0; k < W; k++) {
      const edge = islandOf[k] !== islandOf[k - 1] || islandOf[k] !== islandOf[k + 1];
      out.push(edge ? lo : hi);
    }
  } else {
    const centres: [number, number][] = [[0, 1]];
    let prev = 1;
    for (let pos = 3 + rng.int(3); pos < W - 3; pos += 4 + rng.int(5)) {
      const options = ds.filter((d) => d !== prev);
      prev = options[rng.int(options.length)] ?? 1;
      centres.push([pos, prev]);
    }
    centres.push([W - 1, 1]);
    for (let k = 0; k < W; k++) {
      const b = centres.findIndex(([p]) => p > k);
      const [pa, da] = centres[Math.max(0, b - 1)] as [number, number];
      const [pb, db] = centres[Math.max(0, b)] as [number, number];
      out.push(lerp(da, db, smooth(pb > pa ? (k - pa) / (pb - pa) : 0)));
    }
  }
  // The boss is always big and the first level starts at a normal size, so the gates stay clear.
  out[W - 1] = 1;
  out[W - 2] = lerp(out[W - 2] as number, 1, 0.6);
  out[0] = 1;
  return out;
}

function islandsOf(theme: Theme, rng: Rng, W: number): number[] {
  const out: number[] = [];
  if (theme.def.pace.kind !== 'islands') return new Array<number>(W).fill(0);
  const [a, b] = theme.def.pace.island;
  let id = 0;
  while (out.length < W) {
    const size = Math.round(a + rng.next() * (b - a));
    for (let i = 0; i < size && out.length < W; i++) out.push(id);
    id++;
  }
  return out;
}

function build(world: number, theme: Theme, t: TrailTables, W: number, attempt: number): WorldGeo {
  const rng = createRng(levelSeed(0x7a11, world, attempt + 1));
  const pathHalf = theme.half;
  const { clearPx } = t.column;
  // The column a node must stay in, less the room the world's lean takes on one side.
  const half = 186 - Math.abs(theme.shift);
  const island = islandsOf(theme, rng, W);
  const depth = depthProfile(theme, rng, W, island);
  const pace = theme.def.pace;
  const gaps: number[] = [];
  for (let k = 0; k < W - 1; k++) {
    const mult =
      pace.kind === 'islands'
        ? island[k] === island[k + 1]
          ? pace.tight
          : pace.jump
        : 0.93 + rng.next() * 0.14;
    gaps.push(t.stepPx * (((depth[k] as number) + (depth[k + 1] as number)) / 2) * mult);
  }
  const total = gaps.reduce((s, g) => s + g, 0);
  const curve: Curve = walk(
    makeGen(theme.def, rng, pathHalf),
    rng,
    Math.max(420, total - 420),
    pathHalf,
    clearPx,
  );
  finish(curve);
  const T = curve.s[curve.s.length - 1] as number;
  const f = T / total;
  const notes: string[] = [];
  let issues = 0;
  const flag = (why: string, cost = 1) => {
    issues += cost;
    notes.push(why);
  };
  if (f < 0.84 || f > 1.2) flag(`pace ${f.toFixed(2)}`, 3);
  const endY = curve.y[curve.y.length - 1] as number;
  if (curve.y.some((y) => y > endY + 6)) flag('above the boss');
  const wide = curve.x.findIndex((x) => Math.abs(x) > pathHalf + 14);
  if (wide >= 0)
    flag(
      `wide at s=${(curve.s[wide] as number).toFixed(0)} of ${T.toFixed(0)} x=${(curve.x[wide] as number).toFixed(0)}`,
      2,
    );
  const cross = crossings(curve, clearPx);
  if (cross > 0) flag(`path lanes close x${String(cross)}`, cross);

  const kindOf = (n: number) =>
    n % W === 0 ? 'boss' : n % t.milestone.every === 0 ? 'milestone' : 'normal';
  const sizeOf = (k: number) => {
    const kind = kindOf((world - 1) * W + k + 1);
    const sc = depth[k] as number;
    const mult = kind === 'boss' ? t.boss.scale : kind === 'milestone' ? t.milestone.scale : 1;
    return Math.max(
      t.minNodePx,
      Math.round(t.nodePx * (kind === 'boss' ? Math.max(sc, 1) : sc) * mult),
    );
  };
  const roadOf = (k: number) => t.roadPx * theme.look.width * (depth[k] as number);
  const roadHere = t.roadPx * theme.look.width * 1.3;
  const plan: number[] = [0];
  for (const g of gaps) plan.push((plan[plan.length - 1] as number) + g * f);

  const sAt: number[] = new Array<number>(W).fill(0);
  const placed: number[] = [];
  const posOf = (s: number): Pose => at(curve, s);
  /** How much room a node at arc length s has, and what limits it (column, other path, other node). */
  const okAt = (k: number, s: number): { slack: number; why: string } => {
    const size = sizeOf(k);
    const p = posOf(s);
    let slack = half - 6 - (Math.abs(p.x) + size / 2);
    let why = 'column';
    const E = Math.max(1.4 * size, 70);
    const need = size / 2 + roadHere / 2 + MARGIN;
    for (let j = 0; j < curve.x.length; j++) {
      if (Math.abs((curve.s[j] as number) - s) <= E) continue;
      const v = Math.hypot((curve.x[j] as number) - p.x, (curve.y[j] as number) - p.y) - need;
      if (v < slack) {
        slack = v;
        why = 'path';
      }
    }
    for (const m of placed) {
      const q = posOf(sAt[m] as number);
      const reach = (size + sizeOf(m)) / 2;
      // A node right above another needs room for the lower one's stars... and the upper one's.
      const stacked = STARS_PX * Math.max(0, 1 - Math.abs(q.x - p.x) / reach);
      const v = Math.hypot(q.x - p.x, q.y - p.y) - reach - MIN_GAP - stacked;
      if (v < slack) {
        slack = v;
        why = 'node';
      }
    }
    return { slack, why };
  };
  // The boss goes first (it is fixed at the end), then each level near its planned place.
  sAt[W - 1] = T;
  placed.push(W - 1);
  placed.length = 0;
  if (okAt(W - 1, T).slack < 0) flag('boss spot');
  placed.push(W - 1);
  sAt[0] = 0;
  if (okAt(0, 0).slack < 0) flag('first spot');
  placed.push(0);
  // Depth-first: each level takes the spot nearest its plan that is clear; when a level has none, the one before moves.
  let budget = 2000;
  const search = (k: number): boolean => {
    if (k === W - 1) return true;
    for (const d of SHIFTS) {
      const s = (plan[k] as number) + d;
      if (s <= (sAt[k - 1] as number) + 30 || s >= T - 30 || budget-- <= 0) continue;
      if (okAt(k, s).slack < 0) continue;
      sAt[k] = s;
      placed.push(k);
      if (search(k + 1)) return true;
      placed.pop();
    }
    return false;
  };
  if (!search(1)) {
    // No clean answer: keep the roomiest spot for each level and count what is left.
    placed.length = 2;
    for (let k = 1; k < W - 1; k++) {
      let best = { s: plan[k] as number, slack: -Infinity, why: '' };
      for (const d of SHIFTS) {
        const s = (plan[k] as number) + d;
        if (s <= (sAt[k - 1] as number) + 30 || s >= T - 30) continue;
        const r = okAt(k, s);
        if (r.slack > best.slack) best = { s, ...r };
        if (r.slack >= 0) break;
      }
      if (best.slack < 0) flag(`level ${String(k + 1)} ${best.why} ${best.slack.toFixed(0)}`);
      sAt[k] = best.s;
      placed.push(k);
    }
  }

  const nodes: NodeGeo[] = [];
  for (let k = 0; k < W; k++) {
    const p = posOf(sAt[k] as number);
    nodes.push({
      n: (world - 1) * W + k + 1,
      x: p.x,
      y: p.y,
      heading: p.h,
      scale: depth[k] as number,
      size: sizeOf(k),
      road: roadOf(k),
      kind: kindOf((world - 1) * W + k + 1),
    });
  }
  const segs: number[][] = [];
  for (let k = 0; k < W - 1; k++) {
    const a = sAt[k] as number;
    const b = sAt[k + 1] as number;
    const pa = nodes[k] as NodeGeo;
    const pts = [pa.x, pa.y];
    for (let j = 0; j < curve.s.length; j++) {
      const s = curve.s[j] as number;
      if (s > a + 3 && s < b - 3 && j % 3 === 0)
        pts.push(curve.x[j] as number, curve.y[j] as number);
    }
    const pb = nodes[k + 1] as NodeGeo;
    pts.push(pb.x, pb.y);
    segs.push(pts);
  }
  return { nodes, segs, issues, notes };
}

/** How many times the path comes closer than `clear` to a far-away part of itself (loops cross by design). */
function crossings(c: Curve, clear: number): number {
  let count = 0;
  for (let i = 0; i < c.x.length; i += 3)
    for (let j = i + 1; j < c.x.length; j += 3) {
      if ((c.s[j] as number) - (c.s[i] as number) < 200) continue;
      if (c.g[i] === c.g[j] && (c.g[i] as number) > 0) continue;
      if (
        Math.hypot(
          (c.x[i] as number) - (c.x[j] as number),
          (c.y[i] as number) - (c.y[j] as number),
        ) <
        clear * 0.72
      )
        count++;
    }
  return Math.min(count, 6);
}

/** The cleanest world the attempts give: the first with no issues, else the one with the fewest. */
function buildWorld(world: number, theme: Theme, t: TrailTables, W: number): WorldGeo {
  let best: WorldGeo | null = null;
  for (let a = 0; a < ATTEMPTS; a++) {
    const g = build(world, theme, t, W, a);
    if (!best || g.issues < best.issues) best = g;
    if (g.issues === 0) break;
  }
  return best as WorldGeo;
}

const built = new WeakMap<TrailTables, Map<number, WorldGeo>>();
/** A world's geometry, built once per table set. */
export function worldGeo(world: number, theme: Theme, t: TrailTables, W: number): WorldGeo {
  let m = built.get(t);
  if (!m) {
    m = new Map();
    built.set(t, m);
  }
  let g = m.get(world);
  if (!g) {
    g = buildWorld(world, theme, t, W);
    m.set(world, g);
  }
  return g;
}
