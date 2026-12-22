import type { createWipe } from '../screens';
import { createHome, createLevelCard, createTrailView } from '../screens';
import type { LevelsDeps } from './levels-types';

/** What the menu screens ask the level flow to do. */
export interface MenuHooks {
  wipe: ReturnType<typeof createWipe>;
  openTrail: () => void;
  startEndless: () => void;
  openDaily: () => void;
  showHome: () => void;
  showFinale: () => void;
  pick: (n: number) => void;
  startLevel: (n: number) => void;
}

/** The home screen, the trail and the level card: every move away from them goes through the one wipe. */
export function createMenuScreens(d: LevelsDeps, h: MenuHooks) {
  const { wipe } = h;
  const home = createHome({
    host: d.host,
    fruitIcon: d.fruitIcon,
    onDaily: () => {
      h.openDaily();
    },
    onLevels: () => {
      wipe.run({ swap: h.openTrail });
    },
    onTuning: d.openTuning,
    onSettings: d.openSettings,
    onShare: d.share,
    onFeedback: d.openFeedback,
    supportUrl: d.supportUrl,
    version: d.version,
    onSupport: () => {
      d.stats.tap('support');
    },
    installButton: d.installButton,
    onDash: d.onDash,
    onEndless: () => {
      wipe.run({ swap: h.startEndless });
    },
  });

  const trail = createTrailView({
    host: d.host,
    fruitIcon: d.fruitIcon,
    fruitCount: d.chain.length,
    state: () => ({
      next: d.store.next(),
      unlockAll: d.unlockAll(),
      record: (n) => d.store.record(n),
      totalStars: d.store.stars(),
    }),
    onBack: () => {
      wipe.run({ swap: h.showHome });
    },
    onPick: (n) => {
      h.pick(n);
    },
    onEnd: () => {
      h.showFinale();
    },
  });

  const card = createLevelCard({
    host: d.host,
    fruitIcon: d.fruitIcon,
    blockIcon: d.blockIcon,
    chain: d.chain,
    onPlay: (n) => {
      wipe.run({
        swap: () => {
          h.startLevel(n);
        },
      });
    },
  });

  return { home, trail, card };
}
