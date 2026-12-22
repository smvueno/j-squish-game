import { canonicalThrow, type FruitDef, type Tuning } from '../content';
import type { Rng } from '../rng';
import { limitLaunch, type FruitState } from '../sim';
import type { BotTuning } from './tuning';

export interface Throw {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Landing {
  y: number;
  hit: FruitState | null;
}

/**
 * The bot throws what a player can: the velocity is limited by the sim exactly like a flick, and a
 * throw slower than the game's minimum flick speed (at the canonical throw strength) is a plain drop.
 * Any speed up to the limit is reachable with a finger at that strength, so nothing else is capped.
 */
export function playerThrow(t: Throw, tuning: Tuning): Throw {
  const v = limitLaunch(tuning.launch, t.vx, t.vy);
  return Math.hypot(v.x, v.y) < canonicalThrow.minSpeed
    ? { ...t, vx: 0, vy: 0 }
    : { ...t, vx: v.x, vy: v.y };
}

const radiusOf = (chain: readonly FruitDef[], tier: number) => chain[tier]?.radius ?? 0;

/** Where a fruit of radius r dropped straight down at x first touches the pile (or the floor). */
export function landing(
  chain: readonly FruitDef[],
  fruits: readonly FruitState[],
  r: number,
  x: number,
): Landing {
  let best: Landing = { y: r, hit: null };
  for (const f of fruits) {
    const reach = r + radiusOf(chain, f.tier);
    const dx = Math.abs(x - f.x);
    if (dx >= reach) continue;
    const y = f.y + Math.sqrt(reach * reach - dx * dx);
    if (y > best.y) best = { y, hit: f };
  }
  return best;
}

/** Bonus for a merge that makes tier `made` at `at`, next to a target: more as it nears the target's tier. */
function targetPull(
  chain: readonly FruitDef[],
  fruits: readonly FruitState[],
  at: FruitState,
  made: number,
  targetTier: number,
  weight: number,
): number {
  if (made > targetTier) return 0;
  const reach = radiusOf(chain, made) + radiusOf(chain, targetTier) + 2 * radiusOf(chain, 0);
  const near = fruits.some(
    (f) => f.tier === targetTier && f.id !== at.id && Math.hypot(f.x - at.x, f.y - at.y) < reach,
  );
  return near ? weight * 2 ** (made - targetTier) : 0;
}

/** How many blocks a merge that makes tier `made` at `at` would crack. */
function blocksBeside(
  chain: readonly FruitDef[],
  fruits: readonly FruitState[],
  at: FruitState,
  made: number,
): number {
  const r = radiusOf(chain, Math.min(made, chain.length - 1));
  return fruits.filter(
    (f) => f.trapped && Math.hypot(f.x - at.x, f.y - at.y) < r + radiusOf(chain, f.tier),
  ).length;
}

/**
 * The bot's throw: score evenly spaced spots across the jar by what the held fruit would land on
 * (same fruit = merge, smaller fruit buried = bad), its neighbours there, and the height of the
 * pile, then aim at the best one with a little human error. Blocks round trapped
 * fruits get a hard throw, and a merge right beside one is worth more.
 */
export function chooseThrow(
  snap: { current: number; currentTrapped?: number; fruits: readonly FruitState[] },
  tuning: Tuning,
  chain: readonly FruitDef[],
  bot: BotTuning,
  rng: Rng,
  /** Tiers of a clear goal's targets: merges that grow fruits next to them score extra. */
  targetTiers: readonly number[] = [],
  /** The goal is to break blocks: hitting them comes before ordinary merges. */
  breaking = false,
): Throw {
  const w = bot.weights;
  const tier = snap.current;
  const r = radiusOf(chain, tier);
  const half = tuning.jar.width / 2 - r;
  const line = tuning.gameOver?.lineY ?? tuning.jar.height;
  let best = { score: -Infinity, x: 0, smash: false };
  for (let i = 0; i < bot.candidates; i++) {
    const x = -half + (2 * half * i) / (bot.candidates - 1);
    const land = landing(chain, snap.fruits, r, x);
    const hit = land.hit;
    let score = rng.next() * w.noise - w.height * (land.y + r);
    if (land.y + r > line - w.dangerMargin) score -= w.danger;
    const smash = (hit?.trapped ?? 0) > 0;
    // A held block cannot merge: it only wants a low spot, or another block to hit.
    if (hit && hit.tier === tier && !smash && !snap.currentTrapped) {
      score += w.merge + w.mergeTier * tier;
      for (const target of targetTiers) {
        score += targetPull(chain, snap.fruits, hit, tier + 1, target, w.target);
      }
      score += w.besideBlock * blocksBeside(chain, snap.fruits, hit, tier + 1);
    } else if (smash) score += breaking ? w.smashGoal : w.smash;
    else if (hit && hit.tier < tier) score -= w.coverSmaller * (tier - hit.tier);
    else if (hit) score -= w.onBigger * (hit.tier - tier);
    for (const f of snap.fruits) {
      if (f === hit || f.tier !== tier || f.trapped || snap.currentTrapped) continue;
      const gap = Math.hypot(f.x - x, f.y - land.y) - r - radiusOf(chain, f.tier);
      if (gap < r) score += w.neighbourMerge;
    }
    if (score > best.score) best = { score, x, smash };
  }
  const jitter = (rng.next() * 2 - 1) * bot.aimJitter;
  return {
    x: Math.min(half, Math.max(-half, best.x + jitter)),
    y: tuning.dropY,
    vx: 0,
    vy: -(best.smash ? bot.smashSpeed : bot.throwDown),
  };
}
