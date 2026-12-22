import type { LevelRecord } from '../progression';
import { nodeAt, worldOf } from '../trail';
import { arrivePlan } from './arrive-plan';
import { fruitImg } from './dom';
import { LAP_MS } from './walker';

/** A trip on the trail after a level. */
export interface Trip {
  /** The level just finished, and the next one. */
  from: number;
  to: number;
  /** The finished level's record before this result (its stars land from there). */
  before: LevelRecord | null;
  /** The walker moves on: the finished level was the next one to clear. */
  advanced: boolean;
  calm: boolean;
}

/** What the trail shows during a trip instead of the real progress. */
export interface TripLook {
  next?: number;
  record?: (n: number) => LevelRecord | null;
  /** The level whose stars are landing. */
  landing?: number;
}

/** What the trip needs from the trail view. */
export interface TripHost {
  root: HTMLElement;
  scroll: HTMLElement;
  nodesLayer: HTMLElement;
  /** Node n's centre in the trail's own pixels. */
  centre: (n: number) => { x: number; y: number };
  /** Draw with what the trip shows now; null = the real progress. */
  paint: (o: TripLook | null) => void;
  record: (n: number) => LevelRecord | null;
  fruitIcon: (tier: number) => string;
  fruitCount: number;
}

/** Height of a hop above the straight line, in pixels. */
const ARC_PX = 46;
/** The walker circles this far outside a node's rim (trail.css .node-arm). */
const RIM_PX = 8;

/** Where the shared walker clock has the walker on node n's rim `ms` from now. */
function rimSpot(h: TripHost, n: number, ms: number) {
  const c = h.centre(n);
  const r = nodeAt(n).size / 2 + RIM_PX;
  const a = ((-90 + (((performance.now() + ms) % LAP_MS) / LAP_MS) * 360) * Math.PI) / 180;
  return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
}

/**
 * Plays one trip: the finished level's stars land, the walker hops to the next level (a slower walk
 * of several hops, the view following, when a new world opens), then `then` runs. A tap skips to the
 * end. Returns a function that stops it at once (without calling `then`).
 */
export function playTrip(h: TripHost, trip: Trip, then: () => void): () => void {
  const improved = (h.record(trip.from)?.stars ?? 0) > (trip.before?.stars ?? 0);
  const newWorld = worldOf(trip.to) !== worldOf(trip.from);
  const plan = arrivePlan({ advanced: trip.advanced, improved, newWorld, calm: trip.calm });
  const timers: number[] = [];
  const anims: Animation[] = [];
  let hopper: HTMLImageElement | null = null;
  let frame = 0;
  let over = false;
  const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));

  // Both levels in view: the middle between them a little below the centre of the screen.
  const a = h.centre(trip.from);
  const b = h.centre(trip.to);
  const viewH = h.scroll.clientHeight;
  const startTop = (plan.hops > 1 ? a.y : (a.y + b.y) / 2) - viewH * 0.55;
  h.scroll.scrollTop = startTop;
  const record = (n: number) => (n === trip.from ? trip.before : h.record(n));
  h.paint(trip.advanced ? { next: trip.from, record } : { record });

  const stop = () => {
    over = true;
    for (const t of timers) window.clearTimeout(t);
    for (const an of anims) an.cancel();
    cancelAnimationFrame(frame);
    hopper?.remove();
    hopper = null;
    h.root.removeEventListener('pointerdown', skip, true);
    h.root.removeEventListener('click', swallow, true);
  };
  const finish = () => {
    if (over) return;
    stop();
    h.paint(null);
    then();
  };
  // A tap during the trip skips it; the same tap must not open a level card.
  const swallow = (e: Event) => {
    e.stopPropagation();
    e.preventDefault();
    h.root.removeEventListener('click', swallow, true);
  };
  const skip = () => {
    finish();
    h.root.addEventListener('click', swallow, true);
    window.setTimeout(() => {
      h.root.removeEventListener('click', swallow, true);
    }, 400);
  };
  if (plan.doneAt <= 0) {
    finish();
    return stop;
  }
  h.root.addEventListener('pointerdown', skip, true);

  at(plan.starsAt, () => {
    const landing = improved ? { landing: trip.from } : {};
    h.paint(trip.advanced ? { next: trip.from, ...landing } : landing);
  });
  if (plan.hopAt !== null) {
    const hopAt = plan.hopAt;
    at(hopAt, () => {
      h.paint({ next: -1, ...(improved ? { landing: trip.from } : {}) });
      const fruit = (worldOf(trip.from) - 1) % Math.min(6, h.fruitCount);
      const img = fruitImg(h.fruitIcon(fruit), 'trail-hopper');
      hopper = img;
      const from = rimSpot(h, trip.from, 0);
      const to = rimSpot(h, trip.to, plan.hopMs);
      img.style.left = `${String(from.x)}px`;
      img.style.top = `${String(from.y)}px`;
      h.nodesLayer.append(img);
      const keys: Keyframe[] = [];
      const steps = 8 * plan.hops;
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const lift = Math.abs(Math.sin(Math.PI * k * plan.hops)) * ARC_PX;
        const x = (to.x - from.x) * k;
        const y = (to.y - from.y) * k - lift;
        keys.push({ transform: `translate(${String(x)}px, ${String(y)}px)`, offset: k });
      }
      anims.push(
        img.animate(keys, { duration: plan.hopMs, easing: 'ease-in-out', fill: 'forwards' }),
      );
      if (plan.hops > 1) {
        // The view follows the walk.
        const endTop = b.y - viewH * 0.55;
        const t0 = performance.now();
        const follow = (now: number) => {
          const k = Math.min(1, (now - t0) / plan.hopMs);
          h.scroll.scrollTop = startTop + (endTop - startTop) * (k * k * (3 - 2 * k));
          if (k < 1) frame = requestAnimationFrame(follow);
        };
        frame = requestAnimationFrame(follow);
      }
    });
  }
  at(plan.doneAt, finish);
  return stop;
}
