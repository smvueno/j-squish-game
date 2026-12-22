import { completeDaily, dailyLevel, dailyView, dayNumber, type DailyView } from '../daily';
import type { StarRule } from '../goals';
import type { LevelDef } from '../levelgen';
import type { DailyCard } from '../screens';
import type { LevelsDeps } from './levels-types';

/** The daily challenge's side of the level screens: today's level, its card and its streak. */
export function createDailyFlow(
  d: Pick<LevelsDeps, 'storage'>,
  h: {
    card: {
      show: (def: LevelDef, record: null, stars: StarRule | null, daily: DailyCard) => void;
    };
    /** Opens the level of `day` (through the wipe). */
    start: (day: number) => void;
  },
) {
  const today = () => dayNumber(new Date());
  const view = (): DailyView => dailyView(d.storage.daily(), today());
  return {
    today,
    view,
    level: dailyLevel,
    /** The card before the daily: the goal as for any level, with the streak under it, in pictures. */
    offer() {
      const day = today();
      const p = dailyLevel(day);
      const now = view();
      h.card.show(p.def, null, p.stars, {
        streak: now.streak,
        done: now.done,
        score: now.score,
        stars: now.stars,
        play: () => {
          // The day of the tap, not of the card: it may have been open over midnight.
          h.start(today());
        },
      });
    },
    /** A daily was won: the streak and today's best move on. */
    won(day: number, score: number, stars: number) {
      d.storage.saveDaily(completeDaily(d.storage.daily(), day, { score, stars }, Date.now()));
    },
  };
}
