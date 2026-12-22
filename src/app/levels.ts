import { playableLevel } from '../levelgen';
import type { PowerupId } from '../powerups';
import { createGoalHud, createWipe } from '../screens';
import { createDailyFlow } from './daily-flow';
import { createLevelDebug } from './level-debug';
import { createLevelEnd } from './level-end';
import { createLevelFrame } from './level-frame';
import { createMenuScreens } from './level-menus';
import { createNav } from './level-nav';
import { nextLevelFlow } from './level-next';
import { createOpen } from './level-open';
import { createResultFlow } from './level-results';
import { leaveLevel, newFlowState, testRun } from './level-state';
import type { LevelsDeps } from './levels-types';
import { createPauseMenus } from './pause-menus';
import { createPowerFlow } from './power-flow';
import { resumeAt } from './resume';
import { inPlayFlow, type Resume } from './update';
import { createWorldGreet } from './world-greet';

export type { LevelDebug, LevelsDeps, Stage } from './levels-types';

/**
 * The level screens and the flow between them: home, trail, level card, playing, power-ups,
 * pause and result. It decides when the game loop runs; the loop calls frame() each frame while a
 * level is on. This file puts the parts together (level-*.ts).
 */
export function createLevels(d: LevelsDeps) {
  const state = newFlowState();

  /** The one screen transition: every move between screens goes through it. */
  const wipe = createWipe(
    d.host,
    () => d.stage.calm(),
    () => d.stage.transitionSpeed(),
  );
  const sync = () => {
    d.stage.setPaused(
      state.pauseOpen || state.resultOpen || offers.active() || (!state.current && !state.endless),
    );
  };

  const screens = createMenuScreens(d, {
    wipe,
    openTrail: () => {
      nav.openTrail();
    },
    startEndless: () => {
      game.startEndless();
    },
    showHome: () => {
      nav.showHome();
    },
    showFinale: () => {
      showFinale();
    },
    pick: (n) => {
      pick(n);
    },
    startLevel: (n) => {
      game.startLevel(n);
    },
    openDaily: () => {
      daily.offer();
    },
  });
  const { trail, card } = screens;
  const daily = createDailyFlow(d, {
    card,
    start: (day) => {
      wipe.run({
        swap: () => {
          game.startDaily(day);
        },
      });
    },
  });

  const leave = () => {
    leaveLevel(state.current, d.stats, () => daily.view().streak);
  };
  const hideSheets = () => {
    end.finish.stop();
    state.pauseOpen = false;
    state.resultOpen = false;
    pauses.level.hide();
    pauses.daily.hide();
    pauses.endless.hide();
    offers.close();
    results.hide();
    card.hide();
    worldGreet.hide();
  };
  const shared = { screens, leave, hideSheets, sync };
  const nav = createNav(d, state, { ...shared, dailyView: daily.view });

  /** Opens the pause menu (the game waits), for the pause button. */
  const pause = () => {
    const c = state.current;
    if (c) {
      if (c.decided || state.resultOpen) return;
      offers.cancel(); // an armed power-up goes back to its slot untouched
      state.pauseOpen = true;
      (c.daily === null ? pauses.level : pauses.daily).show();
    } else if (state.endless && !d.stage.latest().over && !state.pauseOpen) {
      offers.cancel();
      state.pauseOpen = true;
      pauses.endless.show();
    } else return;
    sync();
  };
  const goalHud = createGoalHud({
    hud: d.hud,
    fruitIcon: d.fruitIcon,
    blockIcon: d.blockIcon,
    chain: d.chain,
    onPause: pause,
    onStar: () => {
      d.stage.cue('starGain');
    },
    // The developer bar on the play screen: a short drawer over the strip under the jar; the game runs on.
    onTuning: d.toggleTuningDrawer,
  });

  const game = createOpen(d, state, {
    ...shared,
    goalHud,
    dailyLevel: daily.level,
    today: daily.today,
  });

  const pauses = createPauseMenus(d, {
    resume: () => {
      state.pauseOpen = false;
      sync();
    },
    restartLevel: game.restart,
    toTrail: () => {
      wipe.run({
        swap: () => {
          nav.toTrail();
        },
      });
    },
    restartEndless: () => {
      state.pauseOpen = false;
      d.stage.startEndless();
    },
    home: () => {
      wipe.run({ swap: nav.showHome });
    },
  });

  // Endless mode and levels share the power-ups: offers, slots and firing.
  const offers = createPowerFlow({
    ...d.stage,
    host: d.host,
    chain: d.chain,
    powers: () => (state.current?.decided || state.resultOpen ? null : d.stage.powers()),
    changed: () => {
      sync();
    },
    storage: d.storage,
  });

  const worldGreet = createWorldGreet(d);
  const greet = (n: number, then: () => void) => {
    worldGreet.before(n, then);
  };

  /** The level card, as the trail shows it: goal, rules, limits, stars, Play. A new world comes first. */
  function pick(n: number) {
    greet(n, () => {
      const p = playableLevel(n);
      card.show(p.def, d.store.record(n), p.stars);
    });
  }

  const end = createLevelEnd(d, {
    current: () => state.current,
    results: () => results,
    closeOffers: () => {
      offers.close();
    },
    testRun,
    dailyWon: (day, score, stars) => {
      daily.won(day, score, stars);
    },
    dailyStreak: () => daily.view().streak,
    resultOpened: () => {
      state.resultOpen = true;
      sync();
    },
  });

  /** Next level: a short trip on the trail, then straight into play (see level-next.ts). */
  const nextLevel = nextLevelFlow({
    current: () => state.current,
    wipe,
    spot: (n) => trail.spot(n),
    toTrail: (trip, then) => {
      state.onTheWay = true;
      nav.toTrail(trip, then);
    },
    tripOf: nav.tripOf,
    greet,
    pick,
    startLevel: game.startLevel,
  });

  const { results, showFinale } = createResultFlow(d, state, {
    wipe,
    nav,
    spot: (n) => trail.spot(n),
    nextLevel,
    restart: game.restart,
    startEndless: game.startEndless,
    greet,
    skip: () => {
      end.finish.skip();
    },
    sync,
  });

  const level = createLevelFrame(d, state, {
    goalHud,
    end,
    offersFrame: () => {
      offers.frame();
    },
  });

  return {
    ...level,
    showHome: nav.showHome,
    /** Where the player is, for feedback. */
    place(): string {
      const c = state.current;
      if (c) return c.daily === null ? `level ${String(c.n)}` : 'daily';
      if (state.endless) return 'endless';
      // With no level or run on, an open result screen is the finish screen.
      return state.resultOpen ? 'finale' : state.where;
    },
    /** The trail shows the new progress (a changed switch, a reset). */
    refresh: () => {
      trail.refresh();
    },
    resetProgress() {
      d.store.reset();
      trail.refresh();
      if (state.where === 'home') nav.showHome();
    },
    /** Effects and arrivals stop (an endless run ended). */
    closeOffers: () => {
      offers.close();
    },
    /** Called every frame in endless mode: the power-up tray and offers. `score` is what the HUD shows. */
    endlessFrame(score: number, boost: number) {
      if (!state.endless) return;
      goalHud.updateEndless(score, boost);
      if (!state.pauseOpen) offers.frame();
    },
    /** A new run starts: power-up sheets and effects of the last one go. */
    newRun() {
      offers.close();
      if (state.endless) goalHud.beginEndless(d.storage.best());
    },
    /** Developer tuning: put a vegetable in a free slot now. A level run becomes a test run. */
    give(id: PowerupId) {
      const c = state.current;
      if (c ? c.decided || state.resultOpen : !state.endless || d.stage.latest().over) return;
      const p = d.stage.powers();
      if (!p) return;
      p.give(id);
      offers.refresh();
    },
    trayHeight: () => offers.trayHeight(),
    /** The developer menu: open a level straight away as a test run. */
    jump: (n: number) => {
      game.startLevel(n, true);
    },
    /** A game, its finish or its result is on screen (an update must not reload now). */
    busy: () =>
      inPlayFlow({ screen: state.where, resultOpen: state.resultOpen, onTheWay: state.onTheWay }),
    /** The menu screen an update would interrupt. */
    here: (): Resume => ({ to: state.where === 'trail' ? 'trail' : 'home' }),
    /** After an update reload, from the home screen. */
    resume: (to: Resume) => {
      resumeAt(to, {
        openTrail: nav.openTrail,
        startEndless: game.startEndless,
        startLevel: game.startLevel,
        startDaily: () => {
          game.startDaily();
        },
        pick,
        greet,
      });
    },
    /** The level on screen is the daily challenge. */
    isDaily: () => state.current !== null && state.current.daily !== null,
    debug: createLevelDebug({
      current: () => state.current,
      outcomeOf: end.outcomeOf,
      arriving: () => offers.arriving(),
      play: (n) => {
        game.startLevel(n, true);
      },
      daily: () => {
        game.startDaily();
      },
    }),
  };
}
