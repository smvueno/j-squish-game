import type { FinishTiming } from '../content';
import type { WinCard } from '../screens';
import { createFinish, type FinishCue } from './finish';

/** A fruit left in the jar when the level ends. */
export interface Leftover {
  id: number;
  tier: number;
  x: number;
  y: number;
}

/** What the finish show needs from the game. */
export interface FinishDeps {
  host: HTMLElement;
  timing: FinishTiming;
  /** Reduced motion (the phone's or the player's setting). */
  calm: () => boolean;
  /** Fruits in the jar now. */
  leftovers: () => Leftover[];
  /** The stop beat, confetti (with the card) or a star landing: the feel recipes of the finish. */
  fx: (event: 'win' | 'lose' | 'confetti' | 'winStar', k: number) => void;
  /** `count` unused drops are paid: they leave the drops readout and their number flies to the score. */
  spend: (count: number, points: number, pitch: number, fast: boolean) => void;
  /** These fruits pop away (drawn only; the sim is untouched). `fast`: they just go, without effects. */
  pop: (ids: number[], pitch: number, fast: boolean) => void;
  /**
   * Bonus points that leave the fruits at world point `at` (a number flies to the score). Null `at`:
   * no flight, the points are paid at once (a skip).
   */
  pay: (points: number, at: { x: number; y: number } | null) => void;
  /** The whole bonus, once, over the empty jar, until the card comes. */
  total: (points: number, seconds: number) => void;
  /** Every bonus number still flying lands now (the card is about to open). */
  landAll: () => void;
  /** Every bonus number goes away unpaid (the level is left). */
  dropAll: () => void;
  /** Opens the result card; a win gives its handle. */
  card: () => ShowCard | null;
  /** Taps started or stopped being ignored, for a card that the tap-catching layer cannot cover. */
  onLock?: (locked: boolean) => void;
}

/** What the show drives on the result card. */
export type ShowCard = Pick<WinCard, 'progress' | 'star' | 'settle'>;

/** Where a group of fruits is: their middle, in world units. */
const centre = (group: Leftover[]) => ({
  x: group.reduce((s, f) => s + f.x, 0) / group.length,
  y: group.reduce((s, f) => s + f.y, 0) / group.length,
});

/** Smallest fruits first, then bottom to top, so the biggest pops last. */
const popOrder = (a: Leftover, b: Leftover) => a.tier - b.tier || a.y - b.y;

/**
 * The end of a level on screen, one thing at a time: the stop, the unused drops paid one by one, the
 * jar's leftover fruits popping in a chain, the bonus total over the empty jar, then the card with its count and stars. A tap anywhere
 * skips to the settled card.
 */
export function createFinishFlow(d: FinishDeps) {
  const catcher = document.createElement('div');
  catcher.className = 'finish-catch';
  catcher.hidden = true;
  d.host.append(catcher);
  let show: ReturnType<typeof createFinish> | null = null;
  let fruits: Leftover[] = [];
  let card: ShowCard | null = null;
  let bonusOf: (tier: number) => number = () => 0;
  let drops = { left: 0, pay: 0 };
  let count: { t: number; len: number } | null = null;

  function apply(c: FinishCue) {
    switch (c.kind) {
      case 'stop':
        d.fx(won ? 'win' : 'lose', 0);
        break;
      case 'drops':
        d.spend(c.to - c.from, (c.to - c.from) * drops.pay, c.pitch, c.fast);
        break;
      case 'pop': {
        const group = fruits.slice(c.from, c.to);
        d.pop(
          group.map((f) => f.id),
          c.pitch,
          c.fast,
        );
        const points = group.reduce((sum, f) => sum + bonusOf(f.tier), 0);
        if (points > 0) d.pay(points, c.fast ? null : centre(group));
        break;
      }
      case 'total':
        if (!c.fast) {
          const all = fruits.reduce((sum, f) => sum + bonusOf(f.tier), drops.left * drops.pay);
          if (all > 0) d.total(all, c.seconds);
        }
        break;
      case 'card':
        d.landAll();
        card = d.card();
        if (card && !c.fast) d.fx('confetti', 0);
        break;
      case 'count':
        if (c.fast) card?.progress(1);
        else count = { t: 0, len: Math.max(0.01, c.seconds) };
        break;
      case 'star':
        card?.star(c.index);
        if (!c.fast) d.fx('winStar', c.index);
        break;
      case 'done':
        count = null;
        card?.settle();
        break;
    }
  }
  let won = false;
  let locked = false;
  const setLock = (on: boolean) => {
    if (on === locked) return;
    locked = on;
    d.onLock?.(on);
  };
  const run = (cues: FinishCue[]) => {
    for (const c of cues) apply(c);
    // The catching layer stays until the card is up and the lock is over: a stray tap reaches
    // neither the show nor the card's buttons.
    const now = show?.locked() ?? false;
    catcher.hidden = !show || (!now && show.carded());
    setLock(now);
  };
  const skip = () => {
    if (show) run(show.skip());
  };
  catcher.addEventListener('pointerdown', skip);

  return {
    start(p: {
      won: boolean;
      stars: number;
      /** Unused drops, and what each pays. */
      drops: { left: number; pay: number };
      /** What a fruit of this tier pays at the end. */
      bonus: (tier: number) => number;
    }) {
      won = p.won;
      bonusOf = p.bonus;
      drops = p.won ? p.drops : { left: 0, pay: 0 };
      card = null;
      count = null;
      fruits = p.won ? d.leftovers().sort(popOrder) : [];
      show = createFinish(
        {
          won: p.won,
          stars: p.stars,
          drops: drops.left,
          fruits: fruits.length,
          calm: d.calm(),
        },
        d.timing,
      );
      run(show.update(0));
    },
    frame(dt: number) {
      if (count && card) {
        count.t += dt;
        const k = Math.min(1, count.t / count.len);
        card.progress(1 - (1 - k) ** 3);
        if (k >= 1) count = null;
      }
      if (show) run(show.update(dt));
    },
    /** A tap on the card while it plays in. */
    skip,
    /** The show is over or was never started; leaving the level ends it. */
    stop() {
      d.dropAll();
      show = null;
      count = null;
      card = null;
      catcher.hidden = true;
      setLock(false);
    },
  };
}
