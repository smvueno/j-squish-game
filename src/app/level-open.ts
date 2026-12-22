import type { dailyLevel } from '../daily';
import { createLevelRun } from '../level';
import { playableLevel, type PlayableLevel } from '../levelgen';
import type { createGoalHud } from '../screens';
import { t } from '../text';
import { newCurrent } from './level-current';
import type { createMenuScreens } from './level-menus';
import { showScreen, tint, type FlowState } from './level-state';
import type { LevelsDeps } from './levels-types';

/** Puts a game on screen: a level of the trail, the daily challenge or endless mode. */
export function createOpen(
  d: LevelsDeps,
  state: FlowState,
  h: {
    screens: Pick<ReturnType<typeof createMenuScreens>, 'home' | 'trail'>;
    goalHud: ReturnType<typeof createGoalHud>;
    dailyLevel: typeof dailyLevel;
    today: () => number;
    leave: () => void;
    hideSheets: () => void;
    sync: () => void;
  },
) {
  const clear = () => {
    h.leave();
    h.hideSheets();
    h.screens.home.hide();
    h.screens.trail.close();
  };

  /** A level of the trail, or (with `day`) the daily challenge, on screen. */
  function open(n: number, playable: PlayableLevel, jumped: boolean, day: number | null) {
    state.onTheWay = false;
    clear();
    state.endless = false;
    const run = createLevelRun(playable.def);
    state.current = newCurrent(n, playable, run, jumped, day);
    // The daily is no place on the trail: it keeps the colours of where the player is.
    tint(d.stage, day === null ? n : d.store.next());
    showScreen(d.stage, state, 'play');
    d.stage.startLevel(run);
    d.stats.levelStarted();
    const title = day === null ? undefined : t('home.daily');
    h.goalHud.begin(playable.def, playable.stars, title);
    d.stage.announce(title ?? t('hud.level', { n }));
    h.sync();
  }

  const startLevel = (n: number, jumped = false) => {
    open(n, playableLevel(n), jumped, null);
  };
  const startDaily = (day = h.today()) => {
    const playable = h.dailyLevel(day);
    open(playable.def.number, playable, false, day);
  };

  return {
    startLevel,
    startDaily,
    startEndless: () => {
      clear();
      state.current = null;
      state.endless = true;
      tint(d.stage, d.store.next());
      showScreen(d.stage, state, 'play');
      d.stage.startEndless();
      h.sync();
    },
    /** The level on screen once more (a daily: the one of today). */
    restart: () => {
      const c = state.current;
      if (!c) return;
      if (c.daily === null) startLevel(c.n, c.jumped);
      else startDaily();
    },
  };
}
