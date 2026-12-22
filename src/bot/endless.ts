import { canonicalPower, canonicalTuning, endlessRules, fruitChain } from '../content';
import type { EndlessRules } from '../content';
import { createEndlessRun } from '../endless';
import { genTables } from '../levelgen';
import { createRng } from '../rng';
import { TICK_SECONDS } from '../sim';
import { chooseThrow, playerThrow } from './aim';
import { ARRIVING_WITHIN, chooseUse } from './power';
import { botTuning } from './tuning';

export interface BotEndless {
  /** Watermelons made, and board clears (two of them met). */
  melons: number;
  clears: number;
  score: number;
  drops: number;
}

/**
 * Play one endless game like a player: a throw every paceSeconds, power-ups when they help, and
 * with a watermelon in the jar, merges that grow fruit beside it. maxDrops ends a game that would
 * not end. Same seed, same game.
 */
export function playEndless(
  seed: number,
  rules: EndlessRules = endlessRules,
  maxDrops = 3000,
): BotEndless {
  const run = createEndlessRun(canonicalTuning, seed, () => canonicalPower, rules);
  const { sim, kit, tuning } = run;
  const rng = createRng(seed ^ 0x5eed);
  const pace = Math.round(genTables.paceSeconds / TICK_SECONDS);
  const top = fruitChain.length - 1;
  let drops = 0;
  let snap = sim.snapshot();
  while (!snap.over && drops < maxDrops) {
    if (!sim.clearing()) {
      const p = kit.progress();
      const u = chooseUse(
        kit.slots(),
        snap,
        tuning,
        fruitChain,
        p.every - p.merges <= ARRIVING_WITHIN,
      );
      if (u) kit.use(u.slot, u.target);
      const targets = snap.fruits.some((f) => f.tier === top) ? [top] : [];
      const t = playerThrow(
        chooseThrow(sim.snapshot(), tuning, fruitChain, botTuning, rng, targets),
        tuning,
      );
      if (sim.launch(t.x, t.y, t.vx, t.vy) !== null) drops++;
    }
    for (let i = 0; i < pace; i++) run.step();
    kit.takeAwards();
    snap = sim.snapshot();
  }
  const out = {
    melons: snap.melons ?? 0,
    clears: Math.log2(snap.boost ?? 1),
    score: snap.score,
    drops,
  };
  sim.dispose();
  return out;
}
