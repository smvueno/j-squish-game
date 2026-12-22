import type { LevelRun } from '../level';
import type { PlayableLevel } from '../levelgen';
import type { Current } from './levels-types';

/** A level just opened: not decided, nothing forced, nothing earned yet. */
export function newCurrent(
  n: number,
  playable: PlayableLevel,
  run: LevelRun,
  jumped: boolean,
  daily: number | null = null,
): Current {
  return {
    n,
    playable,
    run,
    forced: null,
    override: {},
    decided: false,
    bonus: 0,
    paid: 0,
    spent: 0,
    earned: null,
    goalSeen: 0,
    jumped,
    daily,
    before: null,
    nextBefore: 0,
  };
}
