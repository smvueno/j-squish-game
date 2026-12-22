import type { FruitDef, Tuning } from '../content';

/** Everything that decides a run, besides the seed and the inputs. */
export interface SimSpec {
  /** Fruit chain, smallest first. Index = tier. */
  fruits: readonly FruitDef[];
  tuning: Tuning;
  /**
   * Optional chance of each tier for the held fruit, smallest first (levels use it). Without it the
   * held fruit is any of the first tuning.dropPool tiers, evenly.
   */
  spawnWeights?: readonly number[];
  /** Every merge scores this many times its fruit's score, rounded (levels use it; default 1). */
  scoreMult?: number;
  /**
   * Two fruits of the last tier clear the board: every other fruit pops one after another, each
   * paying `bonus` by its tier, then everything scored counts double (and double again next time).
   * Without it (levels) they only pop.
   */
  topClear?: {
    bonus: readonly number[];
    /**
     * The step on the way: the first top fruit made since the start or the last clear pays `points`
     * and pops every fruit of the first `popTiers` tiers, to make room for its partner.
     */
    first?: { points: number; popTiers: number };
  };
  /** The held fruit's chances after 0, 1, 2... board clears (the last one stays); replaces spawnWeights. */
  spawnByClears?: readonly (readonly number[])[];
  /** The chances from a cycle's first top fruit to its board clear; replaces the list above meanwhile. */
  spawnWaiting?: readonly number[];
}

/** Per-fruit state for the renderer. Positions are world units, y up, angle in radians. */
export interface FruitState {
  id: number;
  tier: number;
  x: number;
  y: number;
  angle: number;
  sleeping: boolean;
  /** Set only while the fruit is trapped in a block (a level rule): the hits left to free it. It cannot merge. */
  trapped?: number;
}

export interface Snapshot {
  tick: number;
  score: number;
  /** Top fruits made so far (SimSpec.topClear); unset until the first. */
  melons?: number;
  /** Tier of the fruit the next drop() releases. */
  current: number;
  /** Tier after that (the preview). */
  next: number;
  /** Set only when the held fruit, or the preview, comes trapped in a block: its hits left. */
  currentTrapped?: number;
  nextTrapped?: number;
  /** 0 = safe, 1 = game over. How long the jar has been over the line, as a share of the grace time. */
  danger: number;
  over: boolean;
  /** Set only after a board clear: the multiplier on everything scored (2, 4, 8...). */
  boost?: number;
  /** Set only while the board clears: no throw or power-up is taken. */
  clearing?: true;
  fruits: FruitState[];
}

/**
 * How a fruit came to be. 'merge' and 'grow' make a fruit (goals count it); 'drop' is a throw and
 * 'place' is a setup: the fruit already was that kind.
 */
export type SpawnCause = 'drop' | 'merge' | 'grow' | 'place';

/**
 * Everything renderers, effects, audio and scoring react to. Emitted in a fixed order inside step(),
 * so the stream itself is part of the deterministic result.
 */
export type SimEvent =
  | {
      type: 'spawn';
      tick: number;
      id: number;
      tier: number;
      x: number;
      y: number;
      cause: SpawnCause;
    }
  /**
   * First contact of a fruit after it appeared. Strength = speed in world units per second (felt,
   * with a weight factor). impulse = reduced mass times closing speed (the fruit's own mass against
   * a wall); mass = this fruit's own mass. A hit lands on the fruit as impulse / mass.
   */
  | { type: 'land'; tick: number; id: number; strength: number; impulse: number; mass: number }
  /**
   * Later contacts above tuning.impact.minSpeed. otherId is null for a wall or the floor (then
   * otherMass is null). impulse and mass as for 'land'.
   */
  | {
      type: 'impact';
      tick: number;
      id: number;
      otherId: number | null;
      strength: number;
      impulse: number;
      mass: number;
      otherMass: number | null;
    }
  /**
   * Two fruits of `tier` merged at (x, y). `id` is the new fruit, or null when the last fruit of
   * the chain merged and both pop. `chain` counts merges that followed each other closely;
   * `combo` is what that multiplied the points by (the chain, up to merge.comboMax), and `points`
   * exactly what was paid.
   */
  | {
      type: 'merge';
      tick: number;
      a: number;
      b: number;
      tier: number;
      id: number | null;
      x: number;
      y: number;
      chain: number;
      combo: number;
      points: number;
    }
  /** `at` is set for points no merge event carries (a level rule's award, a grown fruit), where they were earned. */
  | {
      type: 'score';
      tick: number;
      points: number;
      total: number;
      at?: { x: number; y: number };
    }
  /** on = the jar went over the game-over line; off = it came back under in time. */
  | { type: 'danger'; tick: number; on: boolean }
  | { type: 'sleep'; tick: number; id: number; asleep: boolean }
  | { type: 'gameOver'; tick: number; score: number }
  /** Two top fruits merged at (x, y) and the board clears (SimSpec.topClear). */
  | { type: 'clearStart'; tick: number; x: number; y: number }
  /** The first top fruit of a cycle was made (SimSpec.topClear.first); `points` is its burst. */
  | { type: 'firstTop'; tick: number; id: number; x: number; y: number; points: number }
  /** A fruit pops in the clear and pays `points`; `index` is its place in the order, from 0. */
  | {
      type: 'clearPop';
      tick: number;
      id: number;
      tier: number;
      x: number;
      y: number;
      points: number;
      index: number;
    }
  /** The board is clear: `boost` is the new multiplier, `points` what the whole clear paid. */
  | { type: 'clearEnd'; tick: number; boost: number; points: number }
  /** A fruit was taken out by remove() (power-ups), not by a merge. */
  | { type: 'remove'; tick: number; id: number; tier: number; x: number; y: number }
  /** A block was hit too softly to crack: it wobbles. Changes nothing in the world. */
  | { type: 'thud'; tick: number; id: number; tier: number; x: number; y: number; left: number }
  /**
   * The block round a fruit changed: `left` hits remain of the `was` before. was 0 = the block appeared;
   * left 0 = it broke (also when the trapped fruit itself is taken out).
   */
  | {
      type: 'trap';
      tick: number;
      id: number;
      tier: number;
      x: number;
      y: number;
      was: number;
      left: number;
    };

/** What a force field sees of one fruit, at the start of the tick. */
export interface FieldBody {
  id: number;
  tier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** Effective weight over the reference weight: 1 = the fruit the plain merge push is tuned for. */
  heft: number;
  trapped: boolean;
  /** Gravity on this fruit, world units per second squared (downwards, positive). */
  gravity: number;
  /** The highest a fruit thrown up by a force should reach (world y); the jar's walls reach far above it. */
  ceiling: number;
  /** Half the width of the jar's inside: a fruit's centre stays within this less its radius. */
  halfWidth: number;
  /** The fruit is a ghost right now (see ForceField.ghost). */
  ghost: boolean;
}

/**
 * The extension point for forces (power-ups): applied inside the fixed step, before physics, for
 * `ticks` ticks. kick returns a velocity change for one fruit (world units per second) or null.
 * Every fruit of one tick sees the same state, so the order of fruits does not matter.
 */
export interface ForceField {
  ticks: number;
  /**
   * Ticks a fruit this field kicked is left out of the game-over line check (a blast flings fruit
   * above the line; it must not end the game before it lands). Default 0.
   */
  grace?: number;
  kick(f: FieldBody, all: readonly FieldBody[], age: number): { x: number; y: number } | null;
  /**
   * Fruits this field makes ghosts for this tick: a ghost passes through every other fruit (and
   * through other ghosts) but still meets the walls and floor. Asked at the start of each tick; a
   * fruit that stops being a ghost collides again at once, in that same tick's physics step.
   */
  ghost?(f: FieldBody, all: readonly FieldBody[], age: number): boolean;
  /**
   * Fruits this field pops this tick: taken out of the jar for no score (a 'remove' event each).
   * Asked at the start of each tick, before the kicks.
   */
  pop?(f: FieldBody, age: number): boolean;
}

export interface Sim {
  /** Advance exactly one fixed tick (1/60 s). Does nothing after game over. */
  step(): void;
  /** Release the current fruit at x without a throw. Same as launch(x, dropY, 0, 0). */
  drop(x: number): number | null;
  /**
   * Throw the current fruit from (x, y) with a velocity in world units per second. The spot is
   * clamped into the jar, into the reach around the drop height and out of the pile (launchSpot);
   * the velocity is limited by tuning.launch. A zero velocity is a
   * plain drop. Returns its id, or null if not allowed now.
   */
  launch(x: number, y: number, vx: number, vy: number): number | null;
  /** Put a fruit of `tier` at (x, y). For level setups, power-ups and tests. Returns its id. */
  place(tier: number, x: number, y: number): number;
  /**
   * Turn a fruit into the next one of the chain where it stands (a power-up). Scores like the merge
   * that would have made it. False if there is no such fruit, it is trapped or it is the last one.
   */
  grow(id: number): boolean;
  /** Take a fruit out of the jar. False if there is no such fruit. */
  remove(id: number): boolean;
  /** Replace the held fruit with one of `tier` (power-ups). The preview stays. */
  setCurrent(tier: number): void;
  /** A trapped fruit (hits left above 0) collides but never merges; at 0 it is free and merges with any same fruit it touches. */
  setTrapped(id: number, left: number): boolean;
  /** Says that a trapped fruit's block was hit too softly (a 'thud' event). */
  thud(id: number): void;
  /** The number of the last tick stepped, as events carry it. */
  tick(): number;
  /** Replace the preview: a fruit of `tier`, trapped in a block of `left` hits (0 = free). */
  setNext(tier: number, left: number): void;
  /** Pay points a level rule earned at (x, y). */
  award(points: number, x: number, y: number): void;
  /** Start a force field; it acts from the next step on. */
  addField(field: ForceField): void;
  snapshot(): Snapshot;
  /** Events since the last call, oldest first. Clears the list. */
  events(): SimEvent[];
  /** Hash of the full physical and game state, for replay and cross-device checks. */
  stateHash(): number;
  /** The board is clearing: throws, remove and grow are refused. */
  clearing(): boolean;
  /** Number of fruits in the jar. */
  count(): number;
  dispose(): void;
}
