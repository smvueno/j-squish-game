import type { FruitDef } from '../content';
import { chainStrip, createPauseSheet } from '../screens';
import { t } from '../text';

export interface PauseMenuDeps {
  host: HTMLElement;
  chain: readonly FruitDef[];
  fruitIcon: (tier: number) => string;
  openTuning: () => void;
  openSettings: () => void;
}

/**
 * The pause menus: a level's (Restart the level, Quit to trail), the daily's (Home) and endless mode's (Restart starts
 * a new game, Home). Both show the fruit chain and, when the build has it, Settings and (in developer mode) Developer tuning.
 */
export function createPauseMenus(
  d: PauseMenuDeps,
  on: {
    resume: () => void;
    restartLevel: () => void;
    toTrail: () => void;
    restartEndless: () => void;
    home: () => void;
  },
) {
  const strip = () => chainStrip(d.chain, d.fruitIcon);
  const levelSheet = (quit: () => void, label: string) =>
    createPauseSheet(
      d.host,
      {
        resume: on.resume,
        restart: on.restartLevel,
        quit,
        tuning: d.openTuning,
        settings: d.openSettings,
      },
      label,
      strip(),
    );
  return {
    level: levelSheet(on.toTrail, t('pause.quit')),
    /** The daily leaves to where it was opened from. */
    daily: levelSheet(on.home, t('pause.home')),
    endless: createPauseSheet(
      d.host,
      {
        resume: on.resume,
        restart: on.restartEndless,
        quit: on.home,
        tuning: d.openTuning,
        settings: d.openSettings,
      },
      t('pause.home'),
      strip(),
    ),
  };
}
