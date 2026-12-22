import { lastLevel } from '../progression';
import { createResultSheets, type Wipe } from '../screens';
import type { createNav } from './level-nav';
import type { FlowState } from './level-state';
import type { LevelsDeps } from './levels-types';
import type { Resume } from './update';

/** The result screens and where each of their buttons leads. */
export function createResultFlow(
  d: LevelsDeps,
  state: FlowState,
  h: {
    wipe: Pick<Wipe, 'run'>;
    nav: ReturnType<typeof createNav>;
    spot: (n: number) => { x: number; y: number } | null;
    nextLevel: () => void;
    restart: () => void;
    startEndless: () => void;
    greet: (n: number, then: () => void) => void;
    skip: () => void;
    sync: () => void;
  },
) {
  /** The end of the release: after the last level's win screen, or from the trail's end sign. */
  function showFinale() {
    state.resultOpen = true;
    results.finale({ stars: d.store.stars(), max: lastLevel * 3 });
    d.stage.celebrate();
    h.sync();
  }

  const results = createResultSheets(d.host, {
    next: () => {
      const n = (state.current?.n ?? 0) + 1;
      d.leave({ to: 'next', n }, h.nextLevel);
    },
    again: () => {
      const c = state.current;
      if (!c) return;
      const to: Resume =
        c.daily === null ? { to: 'level', n: c.n, jumped: c.jumped } : { to: 'daily' };
      d.leave(to, h.restart);
    },
    home: () => {
      d.leave({ to: 'home' }, () => {
        h.wipe.run({ swap: h.nav.showHome });
      });
    },
    trail: () => {
      const c = state.current;
      d.leave({ to: 'trail' }, () => {
        h.wipe.run({
          swap: () => {
            const trip = c?.decided ? h.nav.tripOf(c) : undefined;
            h.nav.toTrail(trip, () => {
              if (trip?.advanced) h.greet(trip.to, () => undefined);
            });
          },
          // Out from the node of the level just played.
          from: () => h.spot(c?.n ?? d.store.next()),
        });
      });
    },
    finale: () => {
      showFinale();
    },
    endless: () => {
      d.leave({ to: 'endless' }, h.startEndless);
    },
    fruitIcon: d.fruitIcon,
    share: d.share,
    feedbackOffer: () => {
      if (d.storage.seen('feedback-offered')) return null;
      d.storage.markSeen('feedback-offered');
      return d.openFeedback;
    },
    supportUrl: d.supportUrl,
    support: () => {
      d.stats.tap('support');
    },
    tap: h.skip,
  });

  return { results, showFinale };
}
