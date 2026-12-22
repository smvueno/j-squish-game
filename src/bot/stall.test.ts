import { beforeAll, describe, expect, it } from 'vitest';
import { playableLevel } from '../levelgen';
import { initPhysics } from '../sim';
import { playLevel } from './index';

beforeAll(initPhysics);

const SEEDS = [1, 2];
/** Each kind of goal, from early to late, with and without blocks. */
const LEVELS = [2, 15, 25, 38];

describe('finishing beats stalling', () => {
  it('the same player scores less by using up the budget than by reaching the goal', () => {
    for (const n of LEVELS) {
      const { def } = playableLevel(n);
      const { maxDrops } = def.limits;
      if (maxDrops === null) continue;
      // The best a staller can do: play on to the last drop, with nothing ending the level sooner.
      const stalling = {
        ...def,
        goal: { kind: 'survive' as const, drops: maxDrops },
        limits: { maxDrops: null, maxSeconds: null },
      };
      let finish = 0;
      let stall = 0;
      for (const seed of SEEDS) {
        const a = playLevel(def, seed);
        const b = playLevel(stalling, seed);
        if (!a.won || !b.won) continue;
        finish += a.score;
        stall += b.score;
      }
      expect(finish, `level ${String(n)}`).toBeGreaterThan(0);
      expect(stall, `level ${String(n)}`).toBeLessThan(finish);
    }
  }, 120000);

  it('the drop budget bites: careless play runs out of drops', () => {
    const reasons = [18, 20].flatMap((n) =>
      SEEDS.map((seed) => playLevel(playableLevel(n).def, seed, 'random').reason),
    );
    expect(reasons).toContain('outOfDrops');
  }, 120000);
});
