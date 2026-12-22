import { createBonusFly } from '../screens';
import { createFinishFlow, type FinishDeps, type ShowCard } from './finish-flow';
import type { Stage } from './levels-types';

export interface StageShowDeps {
  host: HTMLElement;
  stage: Stage;
  /** Bonus points reached the score. */
  paid: (points: number) => void;
  /** Unused drops leave their readout (a level with a drop budget). */
  spent?: (count: number) => void;
  /** World colours for the confetti. */
  colors: () => number[];
  /** Which feel recipe an event plays; null plays none. Default: the event's own. */
  recipe?: (event: Parameters<FinishDeps['fx']>[0]) => Parameters<FinishDeps['fx']>[0] | null;
  card: () => ShowCard | null;
  onLock?: FinishDeps['onLock'];
}

/** Many drops are paid at once, all the same: their numbers stay small. */
const DROP_NUMBER_PX = 28;

/** Where the nth unused drop turns into points: across the upper jar, never beside the one before. */
const paySpot = (n: number, width: number, height: number) => ({
  x: (((n * 0.382 + 0.2) % 1) - 0.5) * width * 0.7,
  y: height * (0.74 - 0.11 * (n % 3)),
});

/** The finish show on the game's stage, the same for levels and endless: pops, numbers, total, card. */
export function createStageShow(d: StageShowDeps) {
  /** The bonus numbers fly from the fruits to the score at the top of the screen. */
  const flies = createBonusFly(d.stage.scoreSpot, d.stage.finishTiming.win);
  let nth = 0;
  return createFinishFlow({
    host: d.host,
    timing: d.stage.finishTiming,
    calm: d.stage.calm,
    leftovers: d.stage.leftovers,
    fx: (event, k) => {
      const recipe = d.recipe ? d.recipe(event) : event;
      if (recipe) d.stage.finishFx(recipe, k, d.colors());
    },
    spend: (count, points, pitch, fast) => {
      d.spent?.(count);
      if (fast) {
        d.paid(points);
        return;
      }
      const { width, height } = d.stage.tuning().jar;
      const at = paySpot(nth++, width, height);
      d.stage.payFx(at, pitch);
      const land = () => {
        d.paid(points);
      };
      flies.fly(d.stage.toPage(at.x, at.y), points, land, DROP_NUMBER_PX);
    },
    pop: d.stage.popFruits,
    pay: (points, at) => {
      if (at === null) d.paid(points);
      else
        flies.fly(d.stage.toPage(at.x, at.y), points, () => {
          d.paid(points);
        });
    },
    total: (points, seconds) => {
      const jar = d.stage.tuning().jar;
      flies.total(d.stage.toPage(0, jar.height * 0.5), points, seconds);
    },
    landAll: () => {
      flies.land();
    },
    dropAll: () => {
      flies.clear();
    },
    card: d.card,
    ...(d.onLock ? { onLock: d.onLock } : {}),
  });
}
