import type { DailyView } from '../daily';
import type { createMenuScreens } from './level-menus';
import { showScreen, testRun, tint, type FlowState } from './level-state';
import type { Current, LevelsDeps } from './levels-types';

/** Moves to the menu screens: home, the trail, and the trip on it after a level. */
export function createNav(
  d: LevelsDeps,
  state: FlowState,
  h: {
    screens: Pick<ReturnType<typeof createMenuScreens>, 'home' | 'trail'>;
    dailyView: () => DailyView;
    leave: () => void;
    hideSheets: () => void;
    sync: () => void;
  },
) {
  const { home, trail } = h.screens;

  const showHomeScreen = () => {
    home.show(d.store.next(), d.storage.best(), h.dailyView());
  };
  // The game may sit open over midnight: the daily button is read again when it comes back.
  document.addEventListener('visibilitychange', () => {
    if (state.where === 'home' && !document.hidden) showHomeScreen();
  });

  /** Ends whatever is being played and shows the screen's colours. */
  const leaveFor = (screen: 'home' | 'trail') => {
    h.leave();
    state.current = null;
    state.endless = false;
    h.hideSheets();
    tint(d.stage, d.store.next());
    showScreen(d.stage, state, screen);
  };

  return {
    showHome: () => {
      state.onTheWay = false;
      trail.close();
      leaveFor('home');
      showHomeScreen();
      h.sync();
    },
    openTrail: () => {
      home.hide();
      tint(d.stage, d.store.next());
      showScreen(d.stage, state, 'trail');
      trail.open();
    },
    /** The trip on the trail after a finished level: its stars land, the walker moves on if it may. */
    tripOf: (c: Current) => ({
      from: c.n,
      to: c.n + 1,
      before: c.before,
      advanced: !testRun(c) && c.nextBefore === c.n && d.store.next() > c.n,
      calm: d.stage.calm(),
    }),
    /** To the trail; after a level, with its trip (`then` runs when the trip is over). */
    toTrail: (trip?: Parameters<typeof trail.arrive>[0], then: () => void = () => undefined) => {
      leaveFor('trail');
      if (trip) trail.arrive(trip, then);
      else trail.open();
      h.sync();
    },
  };
}
