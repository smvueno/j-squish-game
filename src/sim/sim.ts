import { createRng } from '../rng';
import { bodyFor, referenceWeight } from './body';
import { createTopClear } from './clear';
import { createContactSet } from './contacts';
import { createFields } from './field';
import { createHasher } from './hash';
import { launchSpot, limitLaunch } from './launch';
import { createPhysics, type Vec } from './physics';
import { createTierPicker } from './pool';
import { pushNeighbours } from './push';
import type { ForceField, Sim, SimEvent, SimSpec, Snapshot, SpawnCause } from './types';

interface Fruit {
  id: number;
  tier: number;
  body: number;
  collider: number;
  radius: number;
  /** Effective weight (see body.ts). */
  weight: number;
  /** Physical mass, for the impulse of a hit. */
  mass: number;
  /** Read back after each physics step for awake fruits; sleeping fruits do not move. */
  x: number;
  y: number;
  angle: number;
  /** Velocity at the end of the last tick = speed going into this tick's contacts. */
  vel: Vec;
  sleeping: boolean;
  landed: boolean;
  /** Hits left on the block round it; 0 = free. */
  trapped: number;
  /** Gravity on it, world units per second squared. */
  gravity: number;
  /** A blast flung it: not counted over the game-over line until this tick. */
  graceUntil: number;
  /** A field makes it a ghost: it passes through other fruits (see ForceField.ghost). */
  ghost: boolean;
}

/** How far above the jar's rim (times its height) a blasted fruit may rise: it stays in view and well inside the walls. */
const CEILING = 1.35;

/** A deterministic run: same spec, seed and drop inputs on the same ticks give the same state. */
export function createSim(spec: SimSpec, seed: number): Sim {
  const { fruits: chain, tuning: t } = spec;
  if (t.dropPool < 1 || t.dropPool > chain.length) {
    throw new Error(
      `dropPool ${String(t.dropPool)} is outside the chain of ${String(chain.length)}`,
    );
  }
  const rng = createRng(seed);
  const scoreMult = spec.scoreMult ?? 1;
  /** Top fruits made, whether this cycle's first was rewarded, and one still to be. */
  let melons = 0;
  let firstDone = false;
  let firstTop: Fruit | null = null;
  const pickers = (spec.spawnByClears ?? [spec.spawnWeights]).map((w) =>
    createTierPicker(rng, t.dropPool, chain.length, w),
  );
  const waitingPick =
    spec.spawnWaiting && createTierPicker(rng, t.dropPool, chain.length, spec.spawnWaiting);
  const pickTier = (): number => {
    if (firstDone && waitingPick) return waitingPick();
    const pick = pickers[Math.min(clear.count(), pickers.length - 1)];
    if (!pick) throw new Error('spawnByClears is empty');
    return pick();
  };
  const physics = createPhysics(t);
  const contacts = createContactSet();
  const fruits = new Map<number, Fruit>(); // insertion order = id order, so loops are deterministic
  const byCollider = new Map<number, Fruit>();
  let fields = createFields();
  const clear = createTopClear();
  /** Points of the board clear that is on, the two top fruits included. */
  let clearPoints = 0;
  let out: SimEvent[] = [];

  let tick = 0;
  let nextId = 1;
  let score = 0;
  let current = pickTier();
  let next = pickTier();
  /** Hits left on the block round the held fruit and the preview; 0 = free. */
  let currentTrap = 0;
  let nextTrap = 0;
  let nextDropTick = 0;
  let lastMergeTick = -Infinity;
  let chainCount = 0;
  let dangerTicks = 0;
  let over = false;

  const radiusOf = (tier: number): number => {
    const def = chain[tier];
    if (!def) throw new Error(`No fruit at tier ${String(tier)}`);
    return def.radius;
  };

  function spawn(tier: number, x: number, y: number, vel: Vec, cause: SpawnCause): Fruit {
    const radius = radiusOf(tier);
    const spec = bodyFor(chain, t, tier);
    const { body, collider } = physics.addBall(x, y, radius, vel, spec);
    const f: Fruit = {
      id: nextId++,
      tier,
      body,
      collider,
      radius,
      weight: spec.weight,
      mass: spec.mass,
      x,
      y,
      angle: 0,
      vel: { ...vel },
      sleeping: false,
      landed: false,
      trapped: 0,
      gravity: t.gravity * spec.gravityScale,
      graceUntil: 0,
      ghost: false,
    };
    fruits.set(f.id, f);
    byCollider.set(collider, f);
    out.push({ type: 'spawn', tick, id: f.id, tier, x, y, cause });
    return f;
  }

  function despawn(f: Fruit) {
    physics.remove(f.body);
    fruits.delete(f.id);
    byCollider.delete(f.collider);
    contacts.forget(f.id);
  }

  /** A fruit's points with the run's multiplier and the clears' on top. */
  const scored = (base: number) => Math.round(base * scoreMult * clear.boost());

  function addScore(points: number, at?: { x: number; y: number }) {
    score += points;
    out.push({ type: 'score', tick, points, total: score, ...(at ? { at } : {}) });
  }

  /** A top fruit was made (rule on): counted, and the cycle's first is rewarded after the merges. */
  function madeTop(f: Fruit) {
    if (!spec.topClear || f.tier !== chain.length - 1) return;
    melons++;
    if (spec.topClear.first && !firstDone) {
      firstDone = true;
      firstTop = f;
    }
  }

  /** The step on the way to the clear: the smallest fruits pop and the new top fruit pays. */
  function rewardFirst() {
    const rule = spec.topClear?.first;
    const made = firstTop;
    firstTop = null;
    if (!rule || !made) return;
    for (const f of [...fruits.values()].sort((a, b) => a.tier - b.tier || a.id - b.id)) {
      if (f.tier < rule.popTiers) takeOut(f.id);
    }
    const points = scored(rule.points);
    out.push({ type: 'firstTop', tick, id: made.id, x: made.x, y: made.y, points });
    addScore(points);
  }

  function trap(f: Fruit, left: number) {
    if (f.trapped === left) return;
    out.push({ type: 'trap', tick, id: f.id, tier: f.tier, x: f.x, y: f.y, was: f.trapped, left });
    f.trapped = left;
  }

  function onContact(c1: number, c2: number, started: boolean) {
    const a = byCollider.get(c1);
    const b = byCollider.get(c2);
    if (!a && !b) return;
    if (!started) {
      if (a && b) contacts.delete(a.id, b.id);
      return;
    }
    if (a && b && a.tier === b.tier) contacts.add(a.id, b.id);
    const speed = a && b ? Math.hypot(a.vel.x - b.vel.x, a.vel.y - b.vel.y) : 0;
    // Heavier hits are felt harder: strength is speed times (mass against the reference) to a small power.
    const ref = referenceWeight(t);
    const pairWeight = a && b ? (2 * a.weight * b.weight) / (a.weight + b.weight) : 0;
    const feel = (f: Fruit, paired: boolean) =>
      ((paired ? pairWeight : f.weight) / ref) ** t.weight.impactExponent;
    for (const [f, other] of [
      [a, b],
      [b, a],
    ] as const) {
      if (!f) continue;
      const raw = other ? speed : Math.hypot(f.vel.x, f.vel.y);
      const strength = raw * feel(f, other !== undefined);
      // Impulse of the hit: reduced mass (or the fruit's own mass against a wall) times closing speed.
      const impulse = (other ? (f.mass * other.mass) / (f.mass + other.mass) : f.mass) * raw;
      if (!f.landed) {
        f.landed = true;
        out.push({ type: 'land', tick, id: f.id, strength, impulse, mass: f.mass });
      } else if (raw >= t.impact.minSpeed && (!other || f.id < other.id)) {
        // A fruit-fruit hit is reported once, on the lower id.
        out.push({
          type: 'impact',
          tick,
          id: f.id,
          otherId: other?.id ?? null,
          strength,
          impulse,
          mass: f.mass,
          otherMass: other?.mass ?? null,
        });
      }
    }
  }

  function resolveMerges() {
    for (const [ia, ib] of contacts.sorted()) {
      const a = fruits.get(ia);
      const b = fruits.get(ib);
      if (!a || !b) continue; // one of them merged earlier this tick
      if (a.trapped > 0 || b.trapped > 0) continue; // the pair stays in the set and merges once free
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      const vel = { x: (a.vel.x + b.vel.x) / 2, y: (a.vel.y + b.vel.y) / 2 };
      despawn(a);
      despawn(b);
      chainCount = tick - lastMergeTick <= t.merge.chainWindowTicks ? chainCount + 1 : 1;
      lastMergeTick = tick;
      const top = a.tier === chain.length - 1;
      const made = top ? null : spawn(a.tier + 1, x, y, vel, 'merge');
      if (made) {
        made.landed = true;
        madeTop(made);
      }
      const combo = Math.min(chainCount, t.merge.comboMax);
      const points = scored((chain[made ? made.tier : a.tier]?.score ?? 0) * combo);
      out.push({
        type: 'merge',
        tick,
        a: a.id,
        b: b.id,
        tier: a.tier,
        id: made?.id ?? null,
        x,
        y,
        chain: chainCount,
        combo,
        points,
      });
      addScore(points);
      if (top && spec.topClear) {
        startClear(x, y, points);
        return;
      }
      pushNeighbours(t, physics, fruits.values(), {
        x,
        y,
        radius: made ? made.radius : a.radius,
        skip: made?.id ?? null,
      });
    }
  }

  /** Two top fruits merged with the rule on: every other fruit pops, one after another. */
  function startClear(x: number, y: number, points: number) {
    fields = createFields(); // a force still acting has nothing left to act on
    if (dangerTicks > 0) {
      dangerTicks = 0;
      out.push({ type: 'danger', tick, on: false });
    }
    clearPoints = points;
    clear.start([...fruits.values()]);
    out.push({ type: 'clearStart', tick, x, y });
  }

  /** A tick of the clear: physics stands still while the fruits pop and pay by the table. */
  function stepClear() {
    const table = spec.topClear?.bonus ?? [];
    const { pops, done } = clear.step();
    // The multiplier doubles with the last step, after every fruit has been paid at the old one.
    for (const { id, index } of pops) {
      const f = fruits.get(id);
      if (!f) continue;
      const points = scored(table[Math.min(f.tier, table.length - 1)] ?? 0);
      trap(f, 0);
      despawn(f);
      clearPoints += points;
      out.push({ type: 'clearPop', tick, id, tier: f.tier, x: f.x, y: f.y, points, index });
      addScore(points);
    }
    if (!done) return;
    firstDone = false;
    // The held fruits were picked before this clear; the mix changes with the next one.
    out.push({ type: 'clearEnd', tick, boost: clear.boost(), points: clearPoints });
  }

  function readBack() {
    for (const f of fruits.values()) {
      const asleep = physics.sleeping(f.body);
      if (asleep !== f.sleeping) {
        f.sleeping = asleep;
        out.push({ type: 'sleep', tick, id: f.id, asleep });
      }
      if (asleep) {
        f.vel = { x: 0, y: 0 };
        continue;
      }
      const p = physics.position(f.body);
      f.x = p.x;
      f.y = p.y;
      f.angle = physics.angle(f.body);
      f.vel = physics.velocity(f.body);
    }
  }

  function checkDanger() {
    const go = t.gameOver;
    if (!go) return;
    let above = false;
    for (const f of fruits.values()) {
      if (f.landed && f.graceUntil <= tick && f.y + f.radius > go.lineY) {
        above = true;
        break;
      }
    }
    if (above) {
      dangerTicks++;
      if (dangerTicks === 1) out.push({ type: 'danger', tick, on: true });
      if (dangerTicks >= go.graceTicks) {
        over = true;
        out.push({ type: 'gameOver', tick, score });
      }
    } else if (dangerTicks > 0) {
      dangerTicks = 0;
      out.push({ type: 'danger', tick, on: false });
    }
  }

  /** Take a fruit out (a power-up): no score. False if it is not in the jar. */
  function takeOut(id: number): boolean {
    const f = fruits.get(id);
    if (!f || clear.active()) return false;
    trap(f, 0);
    despawn(f);
    out.push({ type: 'remove', tick, id, tier: f.tier, x: f.x, y: f.y });
    return true;
  }

  function grow(id: number): boolean {
    const f = fruits.get(id);
    if (!f || f.trapped > 0 || f.tier >= chain.length - 1 || clear.active()) return false;
    takeOut(id);
    const made = spawn(f.tier + 1, f.x, f.y, { x: 0, y: 0 }, 'grow');
    addScore(scored(chain[made.tier]?.score ?? 0), { x: f.x, y: f.y });
    madeTop(made);
    rewardFirst();
    return true;
  }

  function launch(x: number, y: number, vx: number, vy: number): number | null {
    if (over || tick < nextDropTick || clear.active()) return null;
    const r = radiusOf(current);
    const at = launchSpot(t, fruits.values(), r, x, y);
    const f = spawn(current, at.x, at.y, limitLaunch(t.launch, vx, vy), 'drop');
    if (currentTrap > 0) trap(f, currentTrap);
    current = next;
    currentTrap = nextTrap;
    next = pickTier();
    nextTrap = 0;
    nextDropTick = tick + t.dropCooldownTicks;
    return f.id;
  }

  return {
    step() {
      if (over) return;
      tick++;
      if (clear.active()) {
        stepClear();
        return;
      }
      const popped = fields.step(
        physics,
        [...fruits.values()],
        referenceWeight(t),
        tick,
        t.jar.height * CEILING,
        t.jar.width / 2,
      );
      for (const id of popped) takeOut(id);
      physics.step(onContact);
      readBack();
      resolveMerges();
      if (clear.active()) {
        firstTop = null;
        return;
      }
      rewardFirst();
      checkDanger();
    },

    drop: (x) => launch(x, t.dropY, 0, 0),
    launch,

    place: (tier, x, y) => spawn(tier, x, y, { x: 0, y: 0 }, 'place').id,

    remove: takeOut,
    grow,

    setCurrent(tier) {
      radiusOf(tier);
      current = tier;
    },

    setTrapped(id, left) {
      const f = fruits.get(id);
      if (!f) return false;
      trap(f, left);
      return true;
    },

    thud(id) {
      const f = fruits.get(id);
      if (!f || f.trapped === 0) return;
      out.push({ type: 'thud', tick, id, tier: f.tier, x: f.x, y: f.y, left: f.trapped });
    },

    tick: () => tick,

    setNext(tier, left) {
      radiusOf(tier);
      next = tier;
      nextTrap = left;
    },

    award(points, x, y) {
      addScore(points * clear.boost(), { x, y });
    },

    addField(field: ForceField) {
      if (!clear.active()) fields.add(field);
    },

    snapshot(): Snapshot {
      const go = t.gameOver;
      return {
        tick,
        score,
        ...(melons > 0 ? { melons } : {}),
        current,
        next,
        ...(currentTrap > 0 ? { currentTrapped: currentTrap } : {}),
        ...(nextTrap > 0 ? { nextTrapped: nextTrap } : {}),
        danger: go ? Math.min(1, dangerTicks / go.graceTicks) : 0,
        over,
        ...(clear.boost() > 1 ? { boost: clear.boost() } : {}),
        ...(clear.active() ? { clearing: true } : {}),
        fruits: [...fruits.values()].map(({ id, tier, x, y, angle, sleeping, trapped }) =>
          trapped > 0
            ? { id, tier, x, y, angle, sleeping, trapped }
            : { id, tier, x, y, angle, sleeping },
        ),
      };
    },

    events() {
      const e = out;
      out = [];
      return e;
    },

    stateHash() {
      const h = createHasher();
      for (const v of [tick, score, current, next, nextDropTick, dangerTicks, rng.state()])
        h.num(v);
      for (const f of fruits.values()) {
        const p = physics.position(f.body);
        const v = physics.velocity(f.body);
        for (const n of [f.id, f.tier, p.x, p.y, physics.angle(f.body), v.x, v.y]) h.num(n);
        h.num(physics.angularVelocity(f.body));
        // Only trapped fruits add to the hash, so runs without the rule keep their golden hashes.
        if (f.trapped > 0) h.num(-f.trapped);
      }
      if (currentTrap > 0 || nextTrap > 0) for (const v of [currentTrap, nextTrap]) h.num(v);
      // Only runs with a field on add to it, for the same reason.
      for (const v of fields.state()) h.num(v);
      for (const v of clear.state()) h.num(v);
      if (melons > 0) for (const v of [melons, firstDone ? 1 : 0]) h.num(v);
      return h.value();
    },

    count: () => fruits.size,
    clearing: () => clear.active(),

    dispose() {
      physics.free();
      fruits.clear();
      byCollider.clear();
    },
  };
}
