import type { SimEvent } from '../sim';
import { placeInRows } from './floor';
import { HIT_FALLOFF, carried } from './hit';
import { blend, param } from './params';
import type { RulePlugin } from './types';

/** Ticks after a block first lands, and after a hit, in which further hits on it do not count. */
const SETTLE_TICKS = 20;
/** A hit at least this fast, but not fast enough to crack, makes a block thud. */
const THUD_SPEED = 4;
/** Room between a merge and a block, in world units, that still counts as right beside it. */
const BESIDE = 0.25;
/** Most blocks ever in the jar: the body cap that holds the frame rate and leaves room to play. */
export const MOST_BLOCKS = 24;
/** Block art has this many stages. */
const MOST_LAYERS = 3;

/** Closing speed of a hit between two fruits, whatever they weigh (strength and impulse grow with weight). */
const closingSpeed = (e: Extract<SimEvent, { type: 'impact' }>): number =>
  e.otherMass === null ? 0 : (e.impulse * (e.mass + e.otherMass)) / (e.mass * e.otherMass);

/**
 * Fruit trapped in blocks (crates, sand: the world decides the look). A trapped fruit cannot merge.
 * A hard throw cracks its block one stage (also through the fruit resting on it), and so does a merge right beside it; the last stage frees
 * the fruit and pays points. A weak hit only makes it thud. Some wait in the jar at the start; every few throws (sooner when none
 * are left, and much sooner when breaking them is the goal) the next fruit in the preview comes trapped, so the player sees it coming and chooses where it goes. No more come while
 * `cap` are in the jar. How much of everything there is grows with the level's place in the release;
 * `goal` is how many a break goal asks for.
 */
export const trapped: RulePlugin = {
  id: 'trapped',
  // No rng here: the generator reads these numbers before it sizes a break goal.
  resolve: (data, { progress, breaking, rush = 0 }) => {
    const value = (key: string) => blend(data, key, progress) + rush * (data.rush?.[key] ?? 0);
    const whole = (key: string) => Math.max(1, Math.round(value(key)));
    const fine = (key: string) => Math.round(value(key) * 100) / 100;
    const cap = Math.min(MOST_BLOCKS, whole('cap'));
    return {
      start: Math.min(cap, whole('start')),
      every: whole(breaking ? 'breakEvery' : 'every'),
      refill: whole(breaking ? 'breakRefill' : 'refill'),
      minTier: whole('minTier'),
      layers: Math.min(MOST_LAYERS, fine('layers')),
      tier: fine('tier'),
      cap,
      hitSpeed: fine('hitSpeed'),
      goal: whole('goal'),
      points: whole('points'),
    };
  },
  start({ sim, rng, chain, tuning, scoreMult }, use) {
    const every = param(use, 'every');
    const cap = param(use, 'cap');
    const hitSpeed = param(use, 'hitSpeed');
    const points = param(use, 'points');
    const refill = param(use, 'refill');
    const minTier = param(use, 'minTier');
    /** A number between two whole ones: that share of the blocks gets the higher one. */
    const between = (v: number) => Math.floor(v) + (rng.next() < v % 1 ? 1 : 0);
    const layers = () => between(param(use, 'layers'));
    // Never so small that the fruit inside cannot be told apart.
    const tier = () => Math.max(minTier, between(param(use, 'tier')) - rng.int(2));

    interface Block {
      full: number;
      left: number;
      /** Hits count from this tick on; null until it has landed. */
      from: number | null;
    }
    const blocks = new Map<number, Block>();
    let drops = 0;
    let lastAt = 0;
    let nextAt = every;

    const first = Array.from({ length: param(use, 'start') }, tier);
    for (const id of placeInRows({ sim, rng, chain, tuning }, first)) sim.setTrapped(id, layers());

    const crack = (id: number, b: Block) => {
      // Two cracks in one tick count as two; a block that just broke takes no more.
      if (b.left > 0) sim.setTrapped(id, --b.left);
    };

    /** The fruit thrown last, until it has made a block thud or crack. */
    let thrown: number | null = null;

    /** A hit between two fruits: it cracks or thuds every block it reaches. */
    const hit = (ids: readonly number[], speed: number) => {
      const fresh = thrown !== null && ids.includes(thrown);
      if (speed < (fresh ? THUD_SPEED : hitSpeed) || blocks.size === 0) return;
      const { fruits } = sim.snapshot();
      const got = carried(fruits, chain, ids, speed, Math.min(speed, hitSpeed));
      let cracked = false;
      for (const [id, arrived] of got) {
        const b = blocks.get(id);
        if (arrived < hitSpeed || !b || b.from === null || sim.tick() < b.from) continue;
        b.from = sim.tick() + SETTLE_TICKS;
        crack(id, b);
        cracked = true;
      }
      if (cracked) thrown = null;
      if (!fresh || cracked) return;
      // Not enough: the block it touched, or the one right under what it touched, says so.
      for (const id of carried(fruits, chain, ids, speed, speed * HIT_FALLOFF).keys()) {
        const b = blocks.get(id);
        if (!b || b.from === null || sim.tick() < b.from) continue;
        sim.thud(id);
        thrown = null;
        return;
      }
    };

    return {
      onBlast(x, y, radius) {
        for (const f of sim.snapshot().fruits) {
          const b = blocks.get(f.id);
          if (!b || Math.hypot(f.x - x, f.y - y) - (chain[f.tier]?.radius ?? 0) >= radius) continue;
          // The same blast's tumbling does not crack it a second time at once.
          b.from = sim.tick() + SETTLE_TICKS;
          crack(f.id, b);
        }
      },
      onEvent(e) {
        switch (e.type) {
          case 'trap': {
            if (e.was === 0) blocks.set(e.id, { full: e.left, left: e.left, from: null });
            const b = blocks.get(e.id);
            if (!b) break;
            b.left = e.left;
            if (e.left > 0) break;
            blocks.delete(e.id);
            sim.award(Math.round(points * b.full * scoreMult), e.x, e.y);
            break;
          }
          case 'land': {
            const b = blocks.get(e.id);
            if (b) b.from = e.tick + SETTLE_TICKS;
            break;
          }
          case 'impact':
            hit(e.otherId === null ? [e.id] : [e.id, e.otherId], closingSpeed(e));
            break;
          case 'merge': {
            const reach = (chain[Math.min(chain.length - 1, e.tier + 1)]?.radius ?? 0) + BESIDE;
            for (const f of sim.snapshot().fruits) {
              const b = blocks.get(f.id);
              const gap = Math.hypot(f.x - e.x, f.y - e.y) - (chain[f.tier]?.radius ?? 0);
              if (b && gap <= reach) crack(f.id, b);
            }
            break;
          }
          case 'spawn':
            if (e.cause !== 'drop') break;
            thrown = e.id;
            drops++;
            // A jar without blocks is dull: then the next one comes sooner.
            if (drops < (blocks.size > 0 ? nextAt : Math.min(nextAt, lastAt + refill))) break;
            if (blocks.size >= cap) break;
            if (sim.snapshot().currentTrapped) break; // one is in the hand already
            lastAt = drops;
            nextAt = drops + every;
            sim.setNext(tier(), layers());
            break;
          default:
            break;
        }
      },
    };
  },
};
