import { veg, vegSvg } from '../art';
import { POWERUP_IDS, type PowerupId } from '../powerups';
import type { Settings } from '../settings';
import { t } from '../text';
import { devJump } from '../screens';
import { createTunePanel } from '../ui';

/** Developer tuning with the game's own buttons: reset level progress, back to the home screen. */
export function devPanel(
  host: HTMLElement,
  settings: Settings,
  newEndless: () => void,
  levels: {
    resetProgress: () => void;
    showHome: () => void;
    give: (id: PowerupId) => void;
    jump: (n: number) => void;
  },
  resetEverything: () => void,
) {
  const jump = (n: number) => {
    panel.close();
    levels.jump(n);
  };
  // Levels worth a quick look: the first, where each twist begins, and the big levels at the end of a world.
  const quick = [1, 5, 11, 21, 30, 60].map((n) => ({ n, boss: n % 30 === 0 }));
  const panel = createTunePanel(
    host,
    settings,
    newEndless,
    [
      // "Give me a ...": a vegetable straight into a free slot, in endless or in a level (a test run).
      ...POWERUP_IDS.map((id) => ({
        section: 'powerups',
        row: t('tune.giveTitle'),
        label: t('tune.giveOne', { name: t(`powerup.${id}.name`) }),
        icon: vegSvg(veg, id, 'idle'),
        run: () => {
          levels.give(id);
        },
      })),
      {
        section: 'levels',
        label: t('tune.jumpTitle'),
        node: devJump(jump, quick),
        run: () => undefined,
      },
      {
        section: 'levels',
        label: t('tune.resetEverything'),
        confirm: t('tune.resetEverythingSure'),
        run: resetEverything,
      },
      {
        section: 'levels',
        label: t('tune.resetProgress'),
        confirm: t('tune.resetProgressSure'),
        run: () => {
          levels.resetProgress();
        },
      },
      {
        section: 'game',
        label: t('tune.home'),
        run: () => {
          levels.showHome();
        },
      },
    ],
    t('tune.lockedNote'),
  );
  return panel;
}
