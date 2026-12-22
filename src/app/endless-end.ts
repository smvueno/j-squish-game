import { endlessResult, fruitBonus } from '../goals';
import { boostText } from '../screens';
import type { GameStorage } from '../storage';
import type { Hud } from '../ui';
import { endlessCard } from './endless-card';
import { createStageShow } from './finish-show';
import type { Stage } from './levels-types';

export interface EndlessEndDeps {
  host: HTMLElement;
  stage: Stage;
  hud: Hud;
  storage: Pick<GameStorage, 'best' | 'saveBest'>;
  playAgain: () => void;
  /** The run is over: its final score (end bonus included), highest multiplier and watermelons made (statistics). */
  ended: (score: number, mult: number, melons: number) => void;
}

/**
 * The end of an endless run: the level's finish show (leftover fruits pop and pay, the bonus total),
 * then the game-over dialog counting the final score up to it, with the best. The score and best are
 * final and saved before the show starts.
 */
export function createEndlessEnd(d: EndlessEndDeps) {
  let shown = false;
  let paid = 0;
  let bonus = 0;
  let total = 0;
  let oldBest = 0;
  let mult = 1;
  const pay = (points: number) => {
    paid += points;
    d.stage.setPaid(paid);
  };
  const cheer = () => {
    d.hud.celebrateBest();
    d.stage.celebrate();
  };
  const finish = createStageShow({
    host: d.host,
    stage: d.stage,
    paid: pay,
    colors: () => [],
    // The jar overflowed, so the gentle stop; the only fireworks are for a new best.
    recipe: (event) => (event === 'win' ? 'lose' : event === 'confetti' ? null : event),
    card: () => {
      if (paid !== bonus) pay(bonus - paid);
      d.hud.setBest(d.storage.best());
      d.hud.showGameOver(oldBest, d.playAgain, boostText(mult));
      return endlessCard(
        total,
        oldBest,
        (n) => {
          d.hud.setOverScore(n);
        },
        cheer,
      );
    },
    onLock: (locked) => {
      d.hud.lockGameOver(locked);
    },
  });
  return {
    /** A new run, or the play screen is left: the show ends. */
    reset() {
      shown = false;
      paid = 0;
      finish.stop();
    },
    /** The bonus points that have reached the score so far. */
    paid: () => paid,
    /** Every frame of an endless run. */
    frame(dt: number, over: boolean) {
      if (!over) return;
      if (shown) {
        finish.frame(dt);
        return;
      }
      shown = true;
      mult = d.stage.latest().boost ?? 1;
      const result = endlessResult(
        d.stage.latest().score,
        d.stage.leftovers().map((f) => f.tier),
        mult,
      );
      ({ bonus, score: total } = result);
      oldBest = d.storage.best();
      d.storage.saveBest(total);
      d.ended(total, mult, d.stage.latest().melons ?? 0);
      finish.start({
        won: true,
        stars: 0,
        drops: { left: 0, pay: 0 },
        bonus: (tier) => fruitBonus(tier, mult),
      });
    },
  };
}
