import type { Tuning } from '../content';
import { createEndlessRun } from '../endless';
import type { LevelRun } from '../level';
import type { PowerKit, PowerSettings } from '../powerups';
import type { SimEvent, Snapshot } from '../sim';

/** The player's power-ups in a run: the three slots, what arrives, using one. */
export type PowerHost = Pick<PowerKit, 'progress' | 'takeAwards' | 'slots' | 'use' | 'give'>;

/** What the game loop needs from whatever is being played: endless mode or one level. */
export interface Play {
  /** The tuning in use, with the level's rules applied. */
  readonly tuning: Tuning;
  /** One fixed tick. Returns the events since the last call. */
  step(): SimEvent[];
  /** Events from throws made between ticks. */
  drain(): SimEvent[];
  launch(x: number, y: number, vx: number, vy: number): number | null;
  snapshot(): Snapshot;
  /** The level run, null in endless mode. */
  readonly run: LevelRun | null;
  /** Power-ups: endless mode has the same slots and arrivals as a level. */
  readonly powers: PowerHost;
  /** Puts a fruit in the jar (debug hook only). */
  place(tier: number, x: number, y: number): number;
  dispose(): void;
}

/** Endless mode. `settings` gives the panel's Power-ups values, read at each use and each merge. */
export function endlessPlay(base: Tuning, seed: number, settings?: () => PowerSettings): Play {
  const { tuning, sim, kit, step, drain } = createEndlessRun(base, seed, settings);
  return {
    tuning,
    run: null,
    powers: kit,
    step,
    drain,
    launch: (x, y, vx, vy) => sim.launch(x, y, vx, vy),
    snapshot: () => sim.snapshot(),
    place: (tier, x, y) => sim.place(tier, x, y),
    dispose: () => {
      sim.dispose();
    },
  };
}

/** A level run as a Play. Its own events come out with the next tick; the level decides when play stops. */
export function levelPlay(run: LevelRun): Play {
  return {
    tuning: run.tuning,
    run,
    powers: {
      progress: () => run.powerProgress(),
      takeAwards: () => run.takeAwards(),
      slots: () => run.slots(),
      use: (slot, target) => run.use(slot, target),
      give: (id) => run.give(id),
    },
    step: () => run.step(),
    drain: () => [],
    launch: (x, y, vx, vy) => run.launch(x, y, vx, vy),
    snapshot: () => run.snapshot(),
    place: () => -1,
    dispose: () => {
      run.dispose();
    },
  };
}
