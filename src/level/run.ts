import { canonicalPower, canonicalTuning, fruitChain, type Tuning } from '../content';
import { createGoalTracker, endBonus, type Outcome, type Progress } from '../goals';
import type { LevelDef } from '../levelgen';
import {
  createKit,
  tuneOf,
  type Award,
  type PowerupId,
  type PowerProgress,
  type Target,
} from '../powerups';
import { createRng } from '../rng';
import { placeOnFloor, ruleTuning, startRules } from '../rules';
import { createSim, type SimEvent, type Snapshot } from '../sim';
import type { RunInput } from './inputs';

export interface LevelRun {
  readonly def: LevelDef;
  /** The level's tuning after its rules (jar size, gravity). */
  readonly tuning: Tuning;
  /** One fixed tick. Returns this tick's sim events (and any from power-ups since the last step). */
  step(): SimEvent[];
  /** Throw the held fruit, as the sim's launch. Null if refused (cooldown, no drops left, level over). */
  launch(x: number, y: number, vx: number, vy: number): number | null;
  /** A throw could be taken now: the level is still on and drops are left. False is final for the run. */
  canThrow(): boolean;
  snapshot(): Snapshot;
  /** Merges toward the next power-up and which one comes next. */
  powerProgress(): PowerProgress;
  /** Power-ups that arrived since the last call (into a slot, or lost because every slot was full). */
  takeAwards(): Award[];
  /** The power-ups the player holds, one per slot, null = empty. */
  slots(): readonly (PowerupId | null)[];
  /** Use the power-up in `slot` on a spot or fruit (the tomato needs none). False changes nothing. */
  use(slot: number, target: Target | null): boolean;
  /**
   * Put a power-up straight into a free slot (the oldest when full), for testing. Makes this a
   * test run: it must not save stars or progress. Returns the slot.
   */
  give(id: PowerupId): number;
  /** A power-up was given with give(): this run is a test run. */
  testRun(): boolean;
  /** Every accepted input with the tick it came on: the replay of this run (see replayLevel). */
  inputs(): readonly RunInput[];
  progress(): Progress;
  /**
   * The end-of-level bonus: on a win, what every unused drop and every fruit left in the jar pays (level multiplier in);
   * 0 while playing and on a loss. Final once the level is decided.
   */
  bonus(): number;
  /** The run's score as stars see it: the sim's score plus the bonus. */
  finalScore(): number;
  outcome(): Outcome;
  drops(): number;
  /** Blocks round trapped fruits broken so far. */
  blocksBroken(): number;
  dropsLeft(): number | null;
  secondsLeft(): number | null;
  stateHash(): number;
  dispose(): void;
}

/** Salt for the rules' rng so rule placements do not repeat the sim's fruit sequence. */
const RULE_SALT = 0x0a11_c0de;

/**
 * One level being played: the sim with the level's fruit mix and tuning, its rules, its goal and the
 * power-ups. Headless; the app and the bot drive it with the same calls.
 */
export function createLevelRun(def: LevelDef): LevelRun {
  // Levels are shared and bot-verified: the physics is always the canonical tuning, never a setting.
  const tuning = ruleTuning(canonicalTuning, def.rules);
  const sim = createSim(
    { fruits: fruitChain, tuning, spawnWeights: def.spawnWeights, scoreMult: def.scoreMult },
    def.seed,
  );
  const rng = createRng((def.seed ^ RULE_SALT) >>> 0);
  const ctx = { sim, rng, chain: fruitChain, tuning, scoreMult: def.scoreMult };
  if (def.targets) placeOnFloor(ctx, def.targets.tiers, def.targets.gap);
  const rules = startRules(def.rules, ctx);
  const goals = createGoalTracker(def.goal, def.limits);
  // Levels use the canonical power-up numbers, never the panel's.
  const kit = createKit(def.seed, sim, fruitChain.length - 1, () => canonicalPower, def.powerups);
  const log: RunInput[] = [];
  let tick = 0;
  // Setup events (targets, trapped fruits) reach the goal before any throw; the first step returns them too.
  let setup = sim.events();
  for (const e of setup) {
    rules.onEvent(e);
    goals.onEvent(e);
  }

  const playing = () => goals.outcome().state === 'playing';
  /** Logs an input that was taken. */
  const took = (ok: boolean, input: RunInput) => {
    if (ok) log.push(input);
    return ok;
  };

  const bonus = () =>
    endBonus(
      goals.outcome().state === 'won',
      { tiers: sim.snapshot().fruits.map((f) => f.tier), dropsLeft: goals.dropsLeft() },
      def.scoreMult,
    );

  return {
    def,
    tuning,
    step() {
      if (playing()) {
        sim.step();
        tick++;
      }
      const fresh: SimEvent[] = [];
      // A rule may act on an event (crack a block, pay for it); what that causes belongs to this tick too.
      for (let batch = sim.events(); batch.length > 0; batch = sim.events()) {
        for (const e of batch) {
          rules.onEvent(e);
          goals.onEvent(e);
          if (e.type === 'merge') kit.onMerge({ x: e.x, y: e.y });
        }
        fresh.push(...batch);
      }
      goals.onTick(tick);
      const events = setup.length > 0 ? [...setup, ...fresh] : fresh;
      setup = [];
      return events;
    },
    launch(x, y, vx, vy) {
      if (!playing() || goals.dropsLeft() === 0) return null;
      const id = sim.launch(x, y, vx, vy);
      if (id !== null) {
        goals.onDrop();
        log.push({ tick, kind: 'launch', x, y, vx, vy });
      }
      return id;
    },
    canThrow: () => playing() && goals.dropsLeft() !== 0,
    snapshot: () => sim.snapshot(),
    powerProgress: () => kit.progress(),
    takeAwards: () => kit.takeAwards(),
    slots: () => kit.slots(),
    use(slot, target) {
      const id = kit.slots()[slot];
      const used = took(playing() && kit.use(slot, target), { tick, kind: 'use', slot, target });
      // The bomb also cracks the blocks in the circle the screen draws for it.
      if (used && id === 'radish' && target?.kind === 'spot')
        rules.onBlast(target.x, target.y, tuneOf('radish', 'radius', canonicalPower));
      return used;
    },
    give(id) {
      const slot = kit.give(id);
      log.push({ tick, kind: 'give', id });
      return slot;
    },
    testRun: () => kit.tested(),
    inputs: () => log,
    progress: () => goals.progress(),
    bonus,
    finalScore: () => sim.snapshot().score + bonus(),
    outcome: () => goals.outcome(),
    drops: () => goals.drops(),
    blocksBroken: () => goals.broken(),
    dropsLeft: () => goals.dropsLeft(),
    secondsLeft: () => goals.secondsLeft(tick),
    stateHash: () => sim.stateHash(),
    dispose: () => {
      sim.dispose();
    },
  };
}
