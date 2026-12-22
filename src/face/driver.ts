import type { Situation } from '../art';
import type { FeelTuning, FruitDef, Tuning } from '../content';
import type { SimEvent, Snapshot } from '../sim';
import { createNeighbours, type Body, type Touch } from './neighbours';
import { settled, stepSpring, type Spring } from './spring';
import { squashFor, wobbleFor } from './squish';
import type { FaceDriver, FacePose, Ghost } from './types';

const DOWN = -Math.PI / 2;

interface FruitFace extends FacePose, Body {
  squash: Spring;
  /** Spring settings of the current wobble (see wobbleFor). */
  stiffness: number;
  damping: number;
  /** Slow squash from the weight of the pile. */
  load: number;
  pop: Spring | null;
  /** Seconds until a merged fruit shows up. */
  popDelay: number;
  falling: boolean;
  /** Seconds this fruit has stayed put; it falls asleep after a long one. */
  stillFor: number;
  restX: number;
  restY: number;
  /** 0 to 1, fixed per fruit, so a pile does not fall asleep all at once. */
  sleepShare: number;
  squishedLeft: number;
  /** Velocity from the last frame: the speed going into a hit. */
  vx: number;
  vy: number;
  touch: Touch;
}

interface Pull {
  tier: number;
  from: readonly [number, number, number, number];
  to: readonly [number, number];
  age: number;
}

export interface FaceConfig {
  chain: readonly FruitDef[];
  jar: Tuning['jar'];
  /** Game-over line height, or null when the mode has none. */
  lineY: number | null;
  feel: FeelTuning;
}

/** A fixed number from 0 to 1 for a fruit id, spread evenly (golden ratio steps). */
function shareOf(id: number): number {
  return (id * 0.6180339887) % 1;
}

/** Turns sim snapshots and events into squash, pop, ghosts and the face to show for each fruit. */
export function createFaceDriver(cfg: FaceConfig): FaceDriver {
  const { chain, feel } = cfg;
  const sq = feel.squish;
  const fruits = new Map<number, FruitFace>();
  const poses: FacePose[] = [];
  const ghosts: Ghost[] = [];
  const pulls: Pull[] = [];
  const grid = createNeighbours();
  const bodies: FruitFace[] = [];
  const touches: Touch[] = [];
  let frame = 0;

  const radiusOf = (tier: number) => chain[tier]?.radius ?? 1;

  function add(id: number, tier: number, x: number, y: number): FruitFace {
    const touch: Touch = { above: 0, mergeNear: false };
    const f: FruitFace = {
      id,
      tier,
      situation: 'idle',
      axis: DOWN,
      along: 1,
      across: 1,
      visible: true,
      x,
      y,
      radius: radiusOf(tier),
      squash: { value: 0, velocity: 0 },
      stiffness: sq.stiffness,
      damping: sq.damping,
      load: 0,
      pop: null,
      popDelay: 0,
      falling: false,
      stillFor: 0,
      restX: x,
      restY: y,
      sleepShare: shareOf(id),
      squishedLeft: 0,
      vx: 0,
      vy: 0,
      touch,
    };
    fruits.set(id, f);
    return f;
  }

  /** Direction from the fruit toward what it hit: the other fruit, or the way it was moving, or the nearest wall. */
  function hitAxis(f: FruitFace, otherId: number | null): number {
    const other = otherId === null ? undefined : fruits.get(otherId);
    if (other) return Math.atan2(other.y - f.y, other.x - f.x);
    if (Math.hypot(f.vx, f.vy) > 1) return Math.atan2(f.vy, f.vx);
    const half = cfg.jar.width / 2;
    const toLeft = f.x + half - f.radius;
    const toRight = half - f.x - f.radius;
    const toFloor = f.y - f.radius;
    if (toFloor <= toLeft && toFloor <= toRight) return DOWN;
    return toLeft < toRight ? Math.PI : 0;
  }

  /** `ratio` = impulse / the fruit's own mass; `mass` is its own mass. */
  function hit(f: FruitFace, ratio: number, mass: number, otherId: number | null) {
    const amount = squashFor(ratio, sq);
    if (amount <= 0) return;
    f.axis = hitAxis(f, otherId);
    if (amount >= f.squash.value) {
      const w = wobbleFor(mass, amount, sq);
      f.stiffness = w.stiffness;
      f.damping = w.damping;
    }
    f.squash.value = Math.max(f.squash.value, amount);
    f.squash.velocity = 0;
    if (amount >= sq.squishedAt) f.squishedLeft = sq.squishedSeconds;
    f.stillFor = 0;
  }

  function onEvent(e: SimEvent) {
    switch (e.type) {
      case 'spawn': {
        const f = add(e.id, e.tier, e.x, e.y);
        f.falling = e.cause === 'drop';
        if (e.cause === 'merge') {
          f.popDelay = feel.merge.pullSeconds;
          f.visible = false;
        }
        break;
      }
      case 'land': {
        const f = fruits.get(e.id);
        if (!f) break;
        f.falling = false;
        hit(f, e.impulse / e.mass, e.mass, null);
        break;
      }
      case 'impact': {
        const f = fruits.get(e.id);
        if (f) hit(f, e.impulse / e.mass, e.mass, e.otherId);
        // Both bodies react, each by its own ratio: the other one gets the same impulse over its own mass.
        const other = e.otherId === null ? undefined : fruits.get(e.otherId);
        if (other && e.otherMass !== null) hit(other, e.impulse / e.otherMass, e.otherMass, e.id);
        break;
      }
      case 'merge': {
        const a = fruits.get(e.a);
        const b = fruits.get(e.b);
        if (a && b) {
          pulls.push({ tier: e.tier, from: [a.x, a.y, b.x, b.y], to: [e.x, e.y], age: 0 });
        }
        fruits.delete(e.a);
        fruits.delete(e.b);
        break;
      }
      default:
        break;
    }
  }

  function syncWithSnapshot(snap: Snapshot, dt: number) {
    const live = new Set<number>();
    bodies.length = 0;
    for (const s of snap.fruits) {
      live.add(s.id);
      const f = fruits.get(s.id) ?? add(s.id, s.tier, s.x, s.y);
      if (dt > 0) {
        f.vx = (s.x - f.x) / dt;
        f.vy = (s.y - f.y) / dt;
      }
      f.x = s.x;
      f.y = s.y;
      if (Math.hypot(s.x - f.restX, s.y - f.restY) > feel.sleep.moveEps) {
        f.restX = s.x;
        f.restY = s.y;
        f.stillFor = 0;
      } else f.stillFor += dt;
      bodies.push(f);
    }
    for (const id of fruits.keys()) if (!live.has(id)) fruits.delete(id);
  }

  function findTouches(dt: number) {
    // Neighbour search runs every second frame; load is smoothed so nobody sees it.
    if (frame++ % 2 === 0) {
      touches.length = 0;
      for (const f of bodies) touches.push(f.touch);
      grid.find(bodies, sq.mergeGap, touches);
    }
    const k = Math.min(1, sq.loadSmoothing * dt);
    for (const f of fruits.values()) {
      const target = Math.min(sq.maxLoad, f.touch.above * sq.loadPerNeighbour);
      f.load += (target - f.load) * k;
    }
  }

  function situationOf(f: FruitFace): Situation {
    if (f.squishedLeft > 0) return 'squished';
    if (f.touch.mergeNear) return 'merge';
    const near = cfg.lineY !== null && f.y + f.radius > cfg.lineY - sq.dangerMargin;
    if (near && !f.falling) return 'danger';
    if (f.falling) return 'falling';
    const sl = feel.sleep;
    return f.stillFor >= sl.afterSeconds + sl.staggerSeconds * f.sleepShare ? 'sleep' : 'idle';
  }

  function pose(f: FruitFace, dt: number) {
    stepSpring(f.squash, 0, f.stiffness, f.damping, dt);
    f.squishedLeft = Math.max(0, f.squishedLeft - dt);
    const amount = Math.max(-sq.maxSquash, Math.min(sq.maxSquash, f.squash.value + f.load));
    if (Math.abs(f.squash.value) < f.load) f.axis = DOWN;
    let pop = 1;
    if (f.popDelay > 0) {
      f.popDelay -= dt;
      if (f.popDelay <= 0) {
        f.visible = true;
        f.pop = { value: feel.merge.popFrom, velocity: 0 };
      }
    } else if (f.pop) {
      stepSpring(f.pop, 1, feel.merge.popStiffness, feel.merge.popDamping, dt);
      pop = f.pop.value;
      if (settled(f.pop, 1)) f.pop = null;
    }
    f.along = (1 - amount) * pop;
    f.across = (1 + amount * sq.bulge) * pop;
    f.situation = f.popDelay > 0 || f.pop ? 'merge' : situationOf(f);
  }

  function updateGhosts(dt: number) {
    ghosts.length = 0;
    for (let i = pulls.length - 1; i >= 0; i--) {
      const p = pulls[i];
      if (!p) continue;
      p.age += dt;
      if (p.age >= feel.merge.pullSeconds) {
        pulls.splice(i, 1);
        continue;
      }
      const t = p.age / feel.merge.pullSeconds;
      const ease = t * t;
      for (const [x, y] of [
        [p.from[0], p.from[1]],
        [p.from[2], p.from[3]],
      ] as const) {
        ghosts.push({
          tier: p.tier,
          x: x + (p.to[0] - x) * ease,
          y: y + (p.to[1] - y) * ease,
          scale: 1 + 0.12 * t,
        });
      }
    }
  }

  return {
    poses,
    ghosts,
    update(dt, snapshot, events) {
      for (const e of events) onEvent(e);
      syncWithSnapshot(snapshot, dt);
      findTouches(dt);
      poses.length = 0;
      for (const f of fruits.values()) {
        pose(f, dt);
        poses.push(f);
      }
      updateGhosts(dt);
    },
  };
}
