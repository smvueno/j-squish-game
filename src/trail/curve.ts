import type { Rng } from '../rng';

/** Where the walker stands: x right of the middle, y up, heading in radians (0 = up, positive = right). */
export interface Pose {
  x: number;
  y: number;
  h: number;
}

/** One piece of path: an arc (turn 0 is a straight line) or a loop that crosses itself. */
export type Prim =
  { kind: 'arc'; len: number; turn: number } | { kind: 'loop'; dir: number; r: number; v: number };

/** A path as points about SAMPLE pixels apart, with the arc length to each and the piece it came from. */
export interface Curve {
  x: number[];
  y: number[];
  h: number[];
  s: number[];
  g: number[];
}

export const SAMPLE = 4;
/** Arc length within which a path may come close to itself (its own bends). */
const NEAR = 170;
/** A loop comes back toward its own entry, so it may be close to the path of the last stretch. */
const LOOP_NEAR = 470;

export const emptyCurve = (): Curve => ({ x: [0], y: [0], h: [0], s: [0], g: [-1] });
export const poseOf = (c: Curve): Pose => {
  const i = c.x.length - 1;
  return { x: c.x[i] as number, y: c.y[i] as number, h: c.h[i] as number };
};

/** The points after `pose` that one piece of path adds. */
export function sample(pose: Pose, prim: Prim): Pose[] {
  const out: Pose[] = [];
  if (prim.kind === 'arc') {
    const n = Math.max(1, Math.ceil(prim.len / SAMPLE));
    const ds = prim.len / n;
    const k = prim.len > 0 ? prim.turn / prim.len : 0;
    let { x, y, h } = pose;
    for (let i = 0; i < n; i++) {
      const mid = h + (k * ds) / 2;
      x += Math.sin(mid) * ds;
      y += Math.cos(mid) * ds;
      h += k * ds;
      out.push({ x, y, h });
    }
    return out;
  }
  // A loop is a trochoid: forward speed v, circling at radius r. It starts and ends heading the same way.
  const { r, v, dir } = prim;
  const local = (t: number) =>
    [dir * (r * Math.sin(t) - r) * -1, v * t - r * Math.cos(t) - (v * Math.PI) / 2] as const;
  const cos = Math.cos(pose.h);
  const sin = Math.sin(pose.h);
  let last: readonly [number, number] = [0, 0];
  let run = 0;
  const T0 = Math.PI / 2;
  for (let t = T0 + 0.02; t <= T0 + Math.PI * 2 + 1e-9; t += 0.02) {
    const p = local(t);
    run += Math.hypot(p[0] - last[0], p[1] - last[1]);
    last = p;
    if (run >= SAMPLE || t + 0.02 > T0 + Math.PI * 2) {
      run = 0;
      out.push({ x: pose.x + p[0] * cos + p[1] * sin, y: pose.y - p[0] * sin + p[1] * cos, h: 0 });
    }
  }
  let px = pose.x;
  let py = pose.y;
  for (const p of out) {
    p.h = Math.atan2(p.x - px, p.y - py);
    px = p.x;
    py = p.y;
  }
  const end = out[out.length - 1];
  if (end) end.h = pose.h;
  return out;
}

export function append(c: Curve, pts: Pose[], group: number) {
  for (const p of pts) {
    const i = c.x.length - 1;
    c.s.push((c.s[i] as number) + Math.hypot(p.x - (c.x[i] as number), p.y - (c.y[i] as number)));
    c.x.push(p.x);
    c.y.push(p.y);
    c.h.push(p.h);
    c.g.push(group);
  }
}

/** Does a piece of path keep inside the column and its air from the path already walked? */
export function fits(
  c: Curve,
  pts: Pose[],
  group: number,
  half: number,
  clear: number,
  near = NEAR,
): boolean {
  let s = c.s[c.s.length - 1] as number;
  let px = c.x[c.x.length - 1] as number;
  let py = c.y[c.y.length - 1] as number;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] as Pose;
    s += Math.hypot(p.x - px, p.y - py);
    px = p.x;
    py = p.y;
    if (Math.abs(p.x) > half || p.y < -1) return false;
    if (i % 2 !== 0) continue;
    for (let j = 0; j < c.x.length; j += 2) {
      if ((c.s[j] as number) > s - near) break;
      if (c.g[j] === group) continue;
      if (Math.hypot((c.x[j] as number) - p.x, (c.y[j] as number) - p.y) < clear) return false;
    }
  }
  return true;
}

export type Gen = (pose: Pose) => Prim[];

/** Walks pieces from `gen` until the path is `length` long. A piece that does not fit is redrawn; after a while a plain bend toward the middle is used. */
export function walk(gen: Gen, rng: Rng, length: number, half: number, clear: number): Curve {
  const c = emptyCurve();
  append(c, sample(poseOf(c), { kind: 'arc', len: 70, turn: 0 }), 0);
  let group = 1;
  while ((c.s[c.s.length - 1] as number) < length) {
    const pose = poseOf(c);
    let chosen: Prim[] | null = null;
    for (let tries = 0; tries < 16 && !chosen; tries++) {
      const move = tries < 12 ? gen(pose) : fallback(pose, rng.next());
      if (tryMove(c, move, group, half, clear)) chosen = move;
    }
    const move = chosen ?? fallback(pose, 0.5);
    let p = pose;
    for (const prim of move) {
      const pts = sample(p, prim);
      append(c, pts, prim.kind === 'loop' ? group++ : 0);
      p = poseOf(c);
    }
  }
  return c;
}

/** A plain bend that brings the path back to heading up and toward the middle. */
function fallback(pose: Pose, r: number): Prim[] {
  const aim = -Math.sign(pose.x) * (0.2 + r * 0.5);
  const turn = aim - pose.h;
  return [{ kind: 'arc', len: Math.max(40, Math.abs(turn) * (80 + r * 60)), turn }];
}

function tryMove(c: Curve, move: Prim[], group: number, half: number, clear: number): boolean {
  const probe: Curve = { x: [...c.x], y: [...c.y], h: [...c.h], s: [...c.s], g: [...c.g] };
  let p = poseOf(probe);
  let g = group;
  for (const prim of move) {
    const pts = sample(p, prim);
    const gi = prim.kind === 'loop' ? g++ : 0;
    if (!fits(probe, pts, gi, half, clear, prim.kind === 'loop' ? LOOP_NEAR : NEAR)) return false;
    append(probe, pts, gi);
    p = poseOf(probe);
  }
  return true;
}

/** Brings the path home to the middle, heading up, over a smooth S. The world's boss sits at the end. */
export function finish(c: Curve) {
  const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  let pose = poseOf(c);
  const h = wrap(pose.h);
  if (Math.abs(h) > 0.1) {
    append(c, sample(pose, { kind: 'arc', len: Math.abs(h) * 70, turn: -h }), 0);
    pose = poseOf(c);
  }
  const L = Math.max(300, Math.abs(pose.x) * 1.6 + 170);
  const x0 = pose.x;
  const y0 = pose.y;
  const pts: Pose[] = [];
  let ax = x0;
  let ay = y0;
  let run = 0;
  for (let t = 0.004; t <= 1 + 1e-9; t += 0.004) {
    const u = 1 - t;
    // Cubic Bezier from (x0, y0) up to (0, y0 + L), both ends heading straight up.
    const bx = u * u * u * x0 + 3 * u * u * t * x0 + 3 * u * t * t * 0 + t * t * t * 0;
    const by =
      u * u * u * y0 +
      3 * u * u * t * (y0 + 0.45 * L) +
      3 * u * t * t * (y0 + 0.55 * L) +
      t * t * t * (y0 + L);
    run += Math.hypot(bx - ax, by - ay);
    if (run >= SAMPLE || t >= 1 - 1e-9) {
      pts.push({ x: bx, y: by, h: Math.atan2(bx - ax, by - ay) });
      run = 0;
    }
    ax = bx;
    ay = by;
  }
  const last = pts[pts.length - 1];
  if (last) last.h = 0;
  append(c, pts, 0);
}

/** The point at arc length s along the curve, and its heading. */
export function at(c: Curve, s: number): Pose {
  let lo = 0;
  let hi = c.s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((c.s[mid] as number) >= s) hi = mid;
    else lo = mid + 1;
  }
  const j = Math.max(1, lo);
  const s0 = c.s[j - 1] as number;
  const f = Math.min(1, Math.max(0, (s - s0) / Math.max(1e-6, (c.s[j] as number) - s0)));
  const lerp = (a: number[]) =>
    (a[j - 1] as number) + ((a[j] as number) - (a[j - 1] as number)) * f;
  return { x: lerp(c.x), y: lerp(c.y), h: lerp(c.h) };
}
