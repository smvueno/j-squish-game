import { endlessRules, fruitChain, type EndlessRules, type Tuning } from '../content';
import { goalsTuning } from '../goals';
import { createKit, type PowerKit, type PowerSettings } from '../powerups';
import { createSim, type Sim, type SimEvent } from '../sim';

/** An endless run: the sim with endless mode's rules and the power-ups that arrive with merges. */
export interface EndlessRun {
  /** The tuning it plays on: the one given, with endless mode's jar. */
  tuning: Tuning;
  sim: Sim;
  kit: PowerKit;
  /** One fixed tick. Returns the events since the last call. */
  step: () => SimEvent[];
  /** Events from throws made between ticks. */
  drain: () => SimEvent[];
}

/**
 * The one place endless mode is put together, for the app and the bot alike. `tuning` is the
 * canonical one, or the developer panel's.
 */
export function createEndlessRun(
  tuning: Tuning,
  seed: number,
  settings?: () => PowerSettings,
  rules: EndlessRules = endlessRules,
): EndlessRun {
  const own = { ...tuning, jar: { ...tuning.jar, width: rules.jarWidth } };
  const sim = createSim(
    {
      fruits: fruitChain,
      tuning: own,
      // Two watermelons clear the board; the first of each pair is a step with its own reward.
      topClear: { bonus: goalsTuning.bonus, first: rules.first },
      spawnByClears: rules.spawn,
      spawnWaiting: rules.waiting,
    },
    seed,
  );
  const kit = createKit(seed, sim, fruitChain.length - 1, settings);
  const merges = (events: SimEvent[]) => {
    for (const e of events) if (e.type === 'merge') kit.onMerge({ x: e.x, y: e.y });
    return events;
  };
  return {
    tuning: own,
    sim,
    kit,
    step: () => {
      sim.step();
      return merges(sim.events());
    },
    drain: () => merges(sim.events()),
  };
}
