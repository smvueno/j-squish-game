import { lastLevel } from '../progression';
import type { TrailView, Wipe } from '../screens';
import { newRuleAt } from '../trail';
import type { Current } from './levels-types';

type Trip = Parameters<TrailView['arrive']>[0];

/** What Next level needs from the level screens. */
export interface NextHooks {
  current: () => Current | null;
  wipe: Pick<Wipe, 'run'>;
  /** Where the trail's walker stands at level `n`, for the wipe to start at. */
  spot: (n: number) => { x: number; y: number } | null;
  toTrail: (trip: Trip, then: () => void) => void;
  tripOf: (c: Current) => Trip;
  /** A new world shows itself before its first level. */
  greet: (n: number, then: () => void) => void;
  pick: (n: number) => void;
  startLevel: (n: number) => void;
}

/**
 * Next level: a short trip on the trail, then straight into play. Only a level that brings a new
 * rule shows its card first, so the rule is explained before play.
 */
export function nextLevelFlow(h: NextHooks) {
  return () => {
    const c = h.current();
    if (!c) return;
    const n = c.n + 1;
    if (n > lastLevel) {
      h.startLevel(n);
      return;
    }
    h.wipe.run({
      swap: () => {
        h.toTrail(h.tripOf(c), () => {
          h.greet(n, () => {
            if (newRuleAt(n)) h.pick(n);
            else
              h.wipe.run({
                from: h.spot(n),
                swap: () => {
                  h.startLevel(n);
                },
              });
          });
        });
      },
      from: () => h.spot(c.n),
    });
  };
}
