import type { Rng } from '../rng';
import { sample, type Gen, type Pose, type Prim } from './curve';
import type { Range, StyleDef } from './types';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const HALF_PI = Math.PI / 2;
const straight = (len: number): Prim => ({ kind: 'arc', len, turn: 0 });
const arc = (turn: number, r: number): Prim => ({
  kind: 'arc',
  len: Math.max(8, Math.abs(turn) * r),
  turn,
});

/** Piece generators, one per path kind. Each call draws a fresh piece (or a few) from the style's ranges. */
export function makeGen(def: StyleDef, rng: Rng, half: number): Gen {
  const draw = (r: Range) => r[0] + (r[1] - r[0]) * rng.next();
  const P = (k: string): Range => def.params[k] ?? [1, 1];
  const side = (pose: Pose, bias = 40) =>
    Math.abs(pose.x) < bias ? (rng.next() < 0.5 ? 1 : -1) : -Math.sign(pose.x);
  if (def.kind === 'waves')
    return (pose) => {
      // Draw several waves and keep the one that fits the column, reaches nearly to its edge and ends near the middle.
      let best: { prim: Prim; score: number } | null = null;
      for (let i = 0; i < 14; i++) {
        // Now and then a bend overhangs: the path doubles back for a moment.
        const dip = rng.next() < (def.params.dip?.[0] ?? 0);
        const amp = dip ? 1.62 + rng.next() * 0.22 : clamp(draw(P('amp')), 0.3, 1.85);
        const R = draw(P('radius')) * (0.15 + 0.85 * rng.next());
        const sign = Math.abs(pose.h) > 0.25 ? -Math.sign(pose.h) : side(pose);
        const prim = arc(sign * amp - pose.h, R);
        const pts = sample(pose, prim);
        const xs = pts.map((q) => q.x);
        const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
        if (lo < -half || hi > half) continue;
        const end = pts[pts.length - 1] ?? pose;
        const score =
          Math.abs(Math.max(-lo, hi) - 0.92 * half) + 2 * Math.max(0, Math.abs(end.x) - 0.5 * half);
        if (!best || score < best.score) best = { prim, score };
      }
      return [best?.prim ?? arc(-pose.h * 0.7, 80)];
    };
  if (def.kind === 'lanes')
    return (pose) => {
      const ledge = rng.next() < draw(P('ledge'));
      const H = ledge ? HALF_PI + 0.12 : clamp(draw(P('lean')), 0.4, 1.5);
      const dir = Math.abs(pose.h) > 0.05 ? -Math.sign(pose.h) : side(pose);
      const turn = arc(dir * H - pose.h, draw(P('radius')));
      const end = sample(pose, turn).pop() ?? pose;
      // The lane stops short of the wall by the bulge of the next hairpin.
      const bulge = P('radius')[1] * (1 - Math.cos(Math.min(H, HALF_PI))) + 3;
      const wall = (half - bulge) * (0.8 + rng.next() * 0.2);
      const lane = P('lane');
      const L = clamp(
        (wall - dir * end.x) / Math.max(0.3, Math.sin(Math.min(H, HALF_PI))),
        lane[0] * 0.5,
        lane[1],
      );
      return [turn, straight(L)];
    };
  if (def.kind === 'pipes')
    return (pose) => {
      const c = draw(P('corner'));
      const dir = side(pose, 60);
      const room = Math.max(0, half - 4 - dir * pose.x);
      const run = Math.min(draw(P('run')), room - 2 * c);
      const out: Prim[] = [straight(draw(P('rise')))];
      if (run >= 24) out.push(arc(dir * HALF_PI, c), straight(run), arc(-dir * HALF_PI, c));
      return out;
    };
  // curls: gentle sway, then a loop that crosses itself toward the middle
  return (pose) => {
    const dir = side(pose, 50);
    const r = draw(P('loopR'));
    const loop: Prim = { kind: 'loop', dir, r, v: Math.min(draw(P('loopV')), 0.6 * r) };
    const sway = draw(P('sway')) * (rng.next() < 0.5 ? 1 : -1);
    const R = draw(P('radius'));
    const out: Prim[] = [];
    if (rng.next() < 0.5) out.push(straight(draw(P('run'))));
    out.push(arc(sway, R), arc(-sway, R), loop);
    // Sometimes a second loop right after, the other way round.
    if (rng.next() < 0.2) out.push(straight(24), { ...loop, dir: -dir });
    return out;
  };
}
