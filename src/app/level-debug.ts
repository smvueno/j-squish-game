import type { Outcome } from '../goals';
import type { Current, LevelDebug } from './levels-types';

/** The test hook's level part: finish a level without playing it, and look at its state. */
export function createLevelDebug(h: {
  current: () => Current | null;
  outcomeOf: (c: Current) => Outcome;
  arriving: () => unknown;
  /** Opens level `n` as a test run. */
  play: (n: number) => void;
  daily: () => void;
}): LevelDebug {
  return {
    win(score) {
      const c = h.current();
      if (!c) return;
      c.forced = { state: 'won', tick: 0 };
      if (score !== undefined) c.override = { ...c.override, score };
    },
    reads(r) {
      const c = h.current();
      if (c) c.override = { ...c.override, ...r };
    },
    play: h.play,
    daily: h.daily,
    lose(reason = 'overflow') {
      const c = h.current();
      if (c) c.forced = { state: 'lost', reason, tick: 0 };
    },
    state() {
      const c = h.current();
      return (
        c && {
          n: c.n,
          outcome: h.outcomeOf(c).state,
          progress: c.run.progress(),
          drops: c.run.drops(),
          dropsLeft: c.run.dropsLeft(),
          power: c.run.powerProgress(),
          arriving: h.arriving(),
          slots: c.run.slots(),
        }
      );
    },
  };
}
