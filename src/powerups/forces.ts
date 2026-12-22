import { fruitChain } from '../content';
import { TICK_SECONDS, type FieldBody, type ForceField, type FruitState } from '../sim';
import { tuneOf as tune, type PowerSettings } from './data';

/** Angle between neighbours of a sunflower spiral. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** How much a fruit of this heft reacts: (reference / weight) to the power, so light fruits move more. */
const reaction = (f: FieldBody, exponent: number) => f.heft ** -exponent;

/** Velocity change that steers f toward (x, y) at up to `speed`, closing `steer` of the gap per tick. */
function steer(f: FieldBody, x: number, y: number, speed: number, share: number, k: number) {
  const dx = x - f.x;
  const dy = y - f.y;
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return null;
  // Slow down near the point so fruits gather instead of shooting through it.
  const want = Math.min(speed * k, d / (TICK_SECONDS * 8));
  return { x: ((dx / d) * want - f.vx) * share, y: ((dy / d) * want - f.vy) * share };
}

/**
 * Radish, the bomb: one hard kick outward from (x, y), strongest at the middle and easing off with
 * distance (`falloff` is the curve), a little upward. Light fruit is flung far, heavy fruit shoved.
 * Kicked fruit is left out of the game-over check for `graceSeconds` while it flies.
 */
export function blast(x: number, y: number, settings?: PowerSettings): ForceField {
  const tuneOf = (key: string) => tune('radish', key, settings);
  const radius = tuneOf('radius');
  const impulse = tuneOf('impulse');
  const lift = tuneOf('lift');
  const exp = tuneOf('weightExponent');
  const max = tuneOf('maxSpeed');
  const falloff = tuneOf('falloff');
  return {
    ticks: 1,
    grace: Math.round(tuneOf('graceSeconds') / TICK_SECONDS),
    kick(f) {
      const dx = f.x - x;
      const dy = f.y - y;
      const d = Math.hypot(dx, dy);
      const gap = Math.max(0, d - f.radius);
      if (gap >= radius) return null;
      const s = impulse * (1 - gap / radius) ** falloff * reaction(f, exp);
      const ux = d > 1e-6 ? dx / d : 0;
      const uy = d > 1e-6 ? dy / d : 1;
      // The speed cap keeps the fastest fruit inside the jar's walls and from tunnelling through them.
      const vx = ux * s;
      const vy = (uy + lift) * s;
      const v = Math.hypot(vx, vy);
      const k = v > max ? max / v : 1;
      // Never thrown up past the ceiling (a little above the rim), whatever gravity is set to.
      const rise = Math.sqrt(2 * f.gravity * Math.max(0, f.ceiling - f.y - f.radius));
      return { x: vx * k, y: Math.min(vy * k, Math.max(0, rise - f.vy)) };
    },
  };
}

/** Closer than this to its aim point (world units) a gathered fruit counts as arrived. */
const ARRIVED = 0.04;

/**
 * Purple cabbage, the gathering: every fruit of one kind (`members`, the tapped fruit `anchor` among
 * them) becomes a ghost and flies fast to the anchor's spot, through everything, the anchor itself
 * staying put. Each member aims at its own point of a spiral round the anchor (never the same
 * point twice, kept inside the jar). When all have arrived, or after `seconds`, they stop being
 * ghosts at once: touching ones merge by the normal rules, the physics pushes the rest apart. For
 * `settleSeconds` after, no fruit may go faster than `releaseSpeed`, so the burst is wild but never
 * tunnels or flies out. Everything the field touches is left out of the game-over check for
 * `graceSeconds`, like the radish.
 */
export function gather(
  anchor: { id: number; x: number; y: number },
  others: readonly number[],
  settings?: PowerSettings,
): ForceField {
  const tuneOf = (key: string) => tune('cabbage', key, settings);
  const speed = tuneOf('speed');
  const clump = tuneOf('clump');
  const cap = tuneOf('releaseSpeed');
  const maxTicks = Math.max(1, Math.round(tuneOf('seconds') / TICK_SECONDS));
  const settle = Math.round(tuneOf('settleSeconds') / TICK_SECONDS);
  const rank = new Map(others.map((id, i) => [id, i + 1] as const));
  rank.set(anchor.id, 0);
  /** The tick the fruits were let go (null while they are still flying). */
  let released: number | null = null;

  const aimOf = (f: FieldBody) => {
    const k = rank.get(f.id) ?? 0;
    if (k === 0) return { x: anchor.x, y: anchor.y };
    // A sunflower spiral: even spacing, deterministic, no two on one point.
    const a = k * GOLDEN_ANGLE;
    const d = clump * f.radius * Math.sqrt(k);
    const inner = f.halfWidth - f.radius;
    let x = anchor.x + Math.cos(a) * d;
    // Past a wall it is folded back in, not squashed onto it (that would stack fruits on one point).
    if (x > inner) x = 2 * inner - x;
    if (x < -inner) x = -2 * inner - x;
    let y = anchor.y + Math.sin(a) * d;
    if (y < f.radius) y = 2 * f.radius - y;
    return { x: Math.min(inner, Math.max(-inner, x)), y };
  };
  const arrived = (all: readonly FieldBody[]) =>
    all.every((b) => {
      if (!rank.has(b.id)) return true;
      const p = aimOf(b);
      return Math.hypot(p.x - b.x, p.y - b.y) < ARRIVED;
    });
  /** When they were let go, decided once from the state every fruit of this tick sees. */
  const phase = (all: readonly FieldBody[], age: number) => {
    if (released === null && (age >= maxTicks || arrived(all))) released = age;
    return released;
  };
  return {
    ticks: maxTicks + settle + 2,
    grace: Math.round(tuneOf('graceSeconds') / TICK_SECONDS),
    ghost: (f, all, age) => rank.has(f.id) && phase(all, age) === null,
    kick(f, all, age) {
      const at = phase(all, age);
      if (at === null) {
        if (!rank.has(f.id)) return null;
        const p = aimOf(f);
        const dx = p.x - f.x;
        const dy = p.y - f.y;
        const d = Math.hypot(dx, dy);
        // Never further than the gap in one tick: it lands on its point instead of overshooting.
        const want = d < 1e-9 ? 0 : Math.min(speed, d / TICK_SECONDS) / d;
        return { x: dx * want - f.vx, y: dy * want - f.vy };
      }
      if (age - at > settle) return null;
      const v = Math.hypot(f.vx, f.vy);
      const k = v > cap ? cap / v : 1;
      return { x: f.vx * (k - 1), y: f.vy * (k - 1) };
    },
  };
}

/**
 * Onion, tidy: a ripple runs outward from (x, y) at `speed`; every small fruit (tier below
 * `smallKinds`) it reaches pops, for no score.
 */
export function ripple(x: number, y: number, reach: number, settings?: PowerSettings): ForceField {
  const speed = tune('onion', 'rippleSpeed', settings);
  const small = tune('onion', 'smallKinds', settings);
  return {
    ticks: Math.ceil(reach / (speed * TICK_SECONDS)) + 2,
    kick: () => null,
    pop: (f, age) =>
      f.tier < small && Math.hypot(f.x - x, f.y - y) - f.radius <= age * speed * TICK_SECONDS,
  };
}

/** The nearest fruit of the same kind within range, that can merge (not trapped), or null. */
export function nearestTwin(f: FieldBody, all: readonly FieldBody[], range: number) {
  let best: FieldBody | null = null;
  let bestGap = range;
  for (const g of all) {
    if (g.id === f.id || g.tier !== f.tier || g.trapped) continue;
    const gap = Math.hypot(g.x - f.x, g.y - f.y) - f.radius - g.radius;
    if (gap < bestGap) {
      best = g;
      bestGap = gap;
    }
  }
  return best;
}

/** Tomato, the magnet: for a while, fruits inside the area round (x, y) are pulled toward the nearest twin inside it. */
export function magnet(x: number, y: number, settings?: PowerSettings): ForceField {
  const tuneOf = (key: string) => tune('tomato', key, settings);
  const radius = tuneOf('radius');
  const range = tuneOf('range');
  const speed = tuneOf('speed');
  const share = tuneOf('steer');
  const exp = tuneOf('weightExponent');
  const inside = (f: FieldBody) => Math.hypot(f.x - x, f.y - y) <= radius;
  return {
    ticks: Math.round(tuneOf('seconds') / TICK_SECONDS),
    kick(f, all) {
      if (f.trapped || !inside(f)) return null;
      const twin = nearestTwin(f, all.filter(inside), range);
      return twin && steer(f, twin.x, twin.y, speed, share, reaction(f, exp));
    },
  };
}

/**
 * The pairs of same-kind fruits the tomato would pull together when tapped at `spot`: both fruits
 * inside its area, each with its nearest twin within range, every pair once. Empty means the
 * tomato would do nothing there.
 */
export function magnetPairs(
  fruits: readonly FruitState[],
  spot: { x: number; y: number },
  settings?: PowerSettings,
): [FruitState, FruitState][] {
  const radius = tune('tomato', 'radius', settings);
  const range = tune('tomato', 'range', settings);
  const bodies: FieldBody[] = fruits
    .filter((f) => Math.hypot(f.x - spot.x, f.y - spot.y) <= radius)
    .map((f) => ({
      id: f.id,
      tier: f.tier,
      x: f.x,
      y: f.y,
      vx: 0,
      vy: 0,
      radius: fruitChain[f.tier]?.radius ?? 0,
      heft: 1,
      trapped: (f.trapped ?? 0) > 0,
      gravity: 0,
      ceiling: 0,
      halfWidth: 0,
      ghost: false,
    }));
  const seen = new Set<string>();
  const pairs: [FruitState, FruitState][] = [];
  for (const b of bodies) {
    if (b.trapped) continue;
    const twin = nearestTwin(b, bodies, range);
    if (!twin) continue;
    const key =
      b.id < twin.id ? `${String(b.id)}:${String(twin.id)}` : `${String(twin.id)}:${String(b.id)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const a = fruits.find((f) => f.id === b.id);
    const c = fruits.find((f) => f.id === twin.id);
    if (a && c) pairs.push([a, c]);
  }
  return pairs;
}
