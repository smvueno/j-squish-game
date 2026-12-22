import { fruitChain } from '../content';
import type { Feel } from '../feel';
import type { PowerupId } from '../powerups';
import type { LevelDebug } from './levels';
import type { Play } from './play';

/** Only dev and test builds get the hook; Vite drops this branch from production builds. */
export const DEBUG = import.meta.env.DEV || import.meta.env.MODE === 'test';

export interface DebugHook {
  /** Puts a fruit of `tier` at (x, y) in the jar, for checking merges and effects by hand or script. */
  place(tier: number, x: number, y: number): number;
  /** Live particles, effect quality, and the feel update's CPU time per frame in ms (smoothed and worst). */
  stats(): { particles: number; quality: number; feelMs: number; feelMaxMs: number };
  /** Ends the running level as won, and reads its state (progress, drops, power-up progress, slots). */
  level: LevelDebug;
  /** The fruits in the jar with their centre and radius in page pixels and the hits left on their block, for scripted taps. */
  fruits(): { id: number; tier: number; x: number; y: number; r: number; trapped: number }[];
  /** Puts a vegetable in a free slot (as Developer tuning does). */
  give(id: PowerupId): void;
  /** The jar's inside on the page (CSS pixels): walls, floor and the drop height. */
  jar(): { left: number; right: number; top: number; bottom: number };
}

declare global {
  interface Window {
    __jsquish?: DebugHook;
  }
}

/** Installs window.__jsquish. Returns a timer the frame loop calls with each feel update's cost. */
export function installDebugHook(
  play: () => Play,
  feel: () => Feel,
  level: LevelDebug,
  onPage: (x: number, y: number, r: number) => { x: number; y: number; r: number },
  jar: () => { left: number; right: number; top: number; bottom: number },
  give: (id: PowerupId) => void,
) {
  let avg = 0;
  let worst = 0;
  window.__jsquish = {
    place: (tier, x, y) => play().place(tier, x, y),
    level,
    jar,
    give,
    fruits: () =>
      play()
        .snapshot()
        .fruits.map((f) => ({
          id: f.id,
          tier: f.tier,
          trapped: f.trapped ?? 0,
          ...onPage(f.x, f.y, fruitChain[f.tier]?.radius ?? 0),
        })),
    stats: () => ({
      particles: feel().stats.particles,
      quality: feel().stats.quality,
      feelMs: avg,
      feelMaxMs: worst,
    }),
  };
  return (ms: number) => {
    avg += (ms - avg) * 0.05;
    worst = Math.max(worst, ms);
  };
}
