import { fruitChain } from '../content';
import type { LoseReason } from '../goals';
import { createLevelRun } from '../level';
import { genTables, type LevelDef } from '../levelgen';
import type { PowerupId } from '../powerups';
import { createRng } from '../rng';
import { TICK_SECONDS } from '../sim';
import { chooseThrow, playerThrow } from './aim';
import { ARRIVING_WITHIN, chooseUse } from './power';
import { botTuning } from './tuning';

export interface BotRun {
  won: boolean;
  /** Why it was lost; 'stuck' = still playing at the bot's time cap. */
  reason: LoseReason | 'stuck' | null;
  /** Blocks round trapped fruits it broke. */
  blocks: number;
  seconds: number;
  drops: number;
  /** Final score: the merges plus the end-of-level bonus. */
  score: number;
  /** The end-of-level bonus inside the score (0 on a loss). */
  bonus: number;
  /** Power-ups that arrived into a slot, were lost to a full bar, and were used. */
  arrived: number;
  lost: number;
  used: number;
  /** How many times each power-up was used. */
  usedBy: Partial<Record<PowerupId, number>>;
  /** Highest the pile got, as a share of the game-over line (1 = at the line). */
  peakFill: number;
}

/**
 * Play one level through the real level run with a player's inputs: a throw (spot and velocity)
 * every paceSeconds, and a held power-up used just before a throw when it helps (power-ups arrive by
 * themselves; with every slot full and another close, it uses one to make room). botSeed varies only the bot's
 * aim error, so several runs of one level estimate how hard it is.
 *
 * 'random' is the difficulty yardstick: every fruit is let go at a random spot and no power-up is
 * used, so a level it wins asks for no aim and no plan.
 */
export function playLevel(def: LevelDef, botSeed: number, style: 'aim' | 'random' = 'aim'): BotRun {
  const run = createLevelRun(def);
  const rng = createRng(botSeed);
  const breaking = def.goal.kind === 'break';
  const targetTiers = def.goal.kind === 'clear' ? def.goal.tiers : [];
  const pace = Math.round(genTables.paceSeconds / TICK_SECONDS);
  const maxTicks = Math.round(botTuning.maxSeconds / TICK_SECONDS);
  let arrived = 0;
  let lost = 0;
  let used = 0;
  const usedBy: Partial<Record<PowerupId, number>> = {};
  let tick = 0;
  let peak = 0;
  const line = run.tuning.gameOver?.lineY ?? run.tuning.jar.height;
  for (; tick < maxTicks && run.outcome().state === 'playing'; tick++) {
    if (tick % pace === 0 && style === 'random') {
      const half = run.tuning.jar.width / 2 - (fruitChain[run.snapshot().current]?.radius ?? 0);
      run.launch((rng.next() * 2 - 1) * half, run.tuning.dropY, 0, 0);
    } else if (tick % pace === 0) {
      const pw = run.powerProgress();
      const arriving = pw.every - pw.merges <= ARRIVING_WITHIN;
      const u = chooseUse(run.slots(), run.snapshot(), run.tuning, fruitChain, arriving);
      const id = u ? run.slots()[u.slot] : null;
      if (u && id && run.use(u.slot, u.target)) {
        used++;
        usedBy[id] = (usedBy[id] ?? 0) + 1;
      }
      const t = playerThrow(
        chooseThrow(run.snapshot(), run.tuning, fruitChain, botTuning, rng, targetTiers, breaking),
        run.tuning,
      );
      run.launch(t.x, t.y, t.vx, t.vy);
    }
    run.step();
    for (const a of run.takeAwards()) {
      if (a.slot === null) lost++;
      else arrived++;
    }
    // Measured just before each throw, when the last thrown fruit has landed.
    if (tick % pace === pace - 1) {
      for (const f of run.snapshot().fruits) {
        peak = Math.max(peak, (f.y + (fruitChain[f.tier]?.radius ?? 0)) / line);
      }
    }
  }
  const out = run.outcome();
  const result: BotRun = {
    won: out.state === 'won',
    reason: out.state === 'lost' ? out.reason : out.state === 'playing' ? 'stuck' : null,
    seconds: Math.round((out.state === 'playing' ? tick : out.tick) * TICK_SECONDS * 10) / 10,
    blocks: run.blocksBroken(),
    drops: run.drops(),
    score: run.finalScore(),
    bonus: run.bonus(),
    arrived,
    lost,
    used,
    usedBy,
    peakFill: Math.round(peak * 100) / 100,
  };
  run.dispose();
  return result;
}
