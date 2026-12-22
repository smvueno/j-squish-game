import {
  depthAt,
  lastLevel,
  nodeAt,
  sceneryIn,
  segmentPoints,
  terrainOf,
  themeFor,
  worldOf,
  type LookDef,
  type Palette,
} from '../trail';
import { sceneryElement } from './scenery-art';

/**
 * Trail pictures share one origin: level 1's centre. The groups they live in are moved to it, and
 * y is turned to point down.
 */
export interface Frame {
  /** Horizontal stretch, below 1 on very narrow screens. */
  sx: number;
}

/** A steady 0 to 1 from a piece's name, so each one starts its motion at its own moment. */
function phaseOf(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 997;
  return h / 997;
}

function colorOf(key: string, p: Palette, done: boolean): string {
  switch (key) {
    case 'ink':
      return p.ink;
    case 'body':
      return done ? p.done : p.todo;
    case 'wood':
      return p.wood;
    default:
      return key;
  }
}

function strokes(look: LookDef, d: string, road: number, p: Palette, done: boolean): string {
  let out = '';
  for (const l of look.layers) {
    const dash = l.dash ? ` stroke-dasharray="${String(l.dash[0])} ${String(l.dash[1])}"` : '';
    const o = l.o === undefined ? '' : ` stroke-opacity="${String(l.o)}"`;
    out += `<path d="${d}" stroke="${colorOf(l.color, p, done)}" stroke-width="${(road * l.w).toFixed(1)}" stroke-linecap="${l.cap ?? 'round'}"${dash}${o}/>`;
  }
  return out;
}

const dOf = (pts: readonly number[], sx: number) => {
  let d = '';
  for (let i = 0; i < pts.length; i += 2)
    d += `${i === 0 ? 'M' : 'L'}${((pts[i] as number) * sx).toFixed(1)} ${(-(pts[i + 1] as number)).toFixed(1)}`;
  return d;
};

/** Four posts at the corners of a bridge, where it meets the banks. */
function posts(run: readonly number[], road: number, sx: number, p: Palette): string {
  let out = '';
  const k = run.length;
  for (const [i, j] of [
    [0, 2],
    [k - 2, k - 4],
  ] as const) {
    const x = (run[i] as number) * sx;
    const y = -(run[i + 1] as number);
    const dx = (run[j] as number) * sx - x;
    const dy = -(run[j + 1] as number) - y;
    const len = Math.hypot(dx, dy) || 1;
    for (const side of [-1, 1]) {
      const px = x + (-dy / len) * side * road * 1.05;
      const py = y + (dx / len) * side * road * 1.05;
      out += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(road * 0.3).toFixed(1)}" fill="${p.wood}" stroke="${p.ink}" stroke-width="2.5"/>`;
    }
  }
  return out;
}

/** The stretches of a piece of path that cross water, a point of dry land added at each end. */
function wetRuns(pts: readonly number[], world: number): number[][] {
  const tr = terrainOf(world);
  const runs: number[][] = [];
  let run: number[] | null = null;
  const k = pts.length / 2;
  const wet = Array.from(
    { length: k },
    (_, i) => depthAt(tr, pts[i * 2] as number, pts[i * 2 + 1] as number) > -3,
  );
  for (let i = 0; i < k; i++) {
    const on = wet[i] === true || wet[i - 1] === true || wet[i + 1] === true;
    if (on) {
      run ??= [];
      run.push(pts[i * 2] as number, pts[i * 2 + 1] as number);
    } else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs.filter((r) => r.length >= 4);
}

/**
 * The path between levels first and last, one piece per pair of levels, in the look of its world;
 * where it crosses water it becomes a bridge or a pier. Past the last level it runs on into the fog.
 */
export function pathMarkup(first: number, last: number, next: number, f: Frame): string {
  let out = '';
  const end = last >= lastLevel() ? lastLevel() : last - 1;
  for (let n = first; n <= end; n++) {
    const pts = segmentPoints(n);
    const d = dOf(pts, f.sx);
    // The straight stretch through a gate already belongs to the world it leads into.
    const world = Math.min(worldOf(n + 1), worldOf(lastLevel()));
    const theme = themeFor(world);
    const done = n < next;
    const road = nodeAt(n).road;
    out += `<g class="piece"><path class="road-shadow" d="${d}" stroke-width="${(road * 1.5 + 4).toFixed(1)}"/>`;
    out += strokes(theme.look, d, road, theme.palette, done);
    for (const run of wetRuns(pts, world)) {
      const rd = dOf(run, f.sx);
      out += `<path class="bridge-shadow" d="${rd}" stroke-width="${(road * 2.3).toFixed(1)}"/>`;
      out += strokes(theme.bridge, rd, road, theme.palette, done);
      out += posts(run, road, f.sx, theme.palette);
    }
    out += '</g>';
  }
  return out;
}

/**
 * Scenery elements kept in a pool by key: one is made when it comes near the screen, and dropped
 * when it is far away again.
 */
export function createSceneryLayer(layer: SVGGElement) {
  const live = new Map<string, SVGGElement>();
  return {
    clear() {
      live.clear();
      layer.replaceChildren();
    },
    update(fromY: number, toY: number, f: Frame) {
      const keep = new Set<string>();
      for (const s of sceneryIn(fromY, toY)) {
        keep.add(s.key);
        if (live.has(s.key)) continue;
        const g = sceneryElement(
          s.kind,
          themeFor(s.world).palette.ink,
          s.x * f.sx,
          -s.y,
          s.r,
          s.flip,
          phaseOf(s.key),
        );
        live.set(s.key, g);
        layer.append(g);
      }
      for (const [key, g] of live)
        if (!keep.has(key)) {
          g.remove();
          live.delete(key);
        }
    },
  };
}
