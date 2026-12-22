import type { BlockEvent, BlockSkin, FruitDef } from '../content';
import type { Feel } from '../feel';
import { boostText } from '../screens';
import type { SimEvent } from '../sim';
import { t } from '../text';

const hexToNumber = (hex: string) => Number.parseInt(hex.replace('#', ''), 16);

/** Where a fruit is now, or null when it is gone. */
export type Locate = (id: number) => { x: number; y: number; tier: number } | null;

/** What the merge that made fruit `id` paid; 0 when a power-up grew it (that shows its own number). */
const pointsOf = (events: readonly SimEvent[], id: number): number =>
  events.reduce((sum, e) => (e.type === 'merge' && e.id === id ? sum + e.points : sum), 0);

/**
 * Sends sim events to the effects. The one place sim events meet feel. It reads events and positions
 * only, so feel can never change the sim.
 */
export function routeEvents(
  events: readonly SimEvent[],
  feel: Feel,
  chain: readonly FruitDef[],
  locate: Locate,
  /** The look of the level's blocks, null when it has none. */
  skin: BlockSkin | null = null,
  /** The jar's middle height, where a board clear's words stand. */
  midY = 0,
) {
  // Two top fruits that clear the board get the clear's celebration instead of the merge's.
  const cleared = events.some((e) => e.type === 'clearStart');
  // The first watermelon of a cycle has its own cheer, too.
  const first = events.find((e) => e.type === 'firstTop');
  for (const e of events) {
    switch (e.type) {
      case 'merge': {
        if ((cleared && e.id === null) || (first && e.id === first.id)) break;
        // The new fruit is one tier up; the last merge makes none, so it counts as the top fruit.
        const tier = Math.min(chain.length - 1, e.tier + 1);
        const made = chain[tier];
        feel.trigger('merge', {
          x: e.x,
          y: e.y,
          tier,
          chain: e.chain,
          combo: e.combo,
          color: hexToNumber(chain[e.tier]?.color ?? '#ffffff'),
          radius: made?.radius ?? 0.5,
          points: e.points,
          name: made?.name ?? '',
        });
        break;
      }
      case 'land': {
        const at = locate(e.id);
        if (!at) break;
        // The puff starts where the fruit touched down: its bottom edge.
        const r = chain[at.tier]?.radius ?? 0;
        feel.trigger('land', { x: at.x, y: at.y - r, tier: at.tier, strength: e.strength });
        break;
      }
      case 'impact':
        feel.trigger('impact', { x: 0, y: 0, strength: e.strength });
        break;
      case 'remove': {
        // A power-up or the level took this fruit out: a small pop in its colour.
        const def = chain[e.tier];
        feel.trigger('pop', {
          x: e.x,
          y: e.y,
          tier: e.tier,
          color: hexToNumber(def?.color ?? '#ffffff'),
          radius: def?.radius ?? 0.5,
        });
        break;
      }
      case 'thud': {
        if (!skin) break;
        const radius = chain[e.tier]?.radius ?? 0.5;
        feel.trigger(`${skin}Thud`, { x: e.x, y: e.y, tier: e.tier, radius });
        break;
      }
      case 'trap': {
        // A block that appears makes no effect; each hit after that crunches, the last one bursts.
        if (e.was === 0 || !skin) break;
        const what: BlockEvent = `${skin}${e.left > 0 ? 'Crack' : 'Break'}`;
        const radius = chain[e.tier]?.radius ?? 0.5;
        feel.trigger(what, { x: e.x, y: e.y, tier: e.tier, radius });
        break;
      }
      case 'score':
        // Points no merge carries, shown where they were earned. Merges show their own.
        if (e.at) feel.trigger('blockPoints', { ...e.at, points: e.points });
        break;
      case 'firstTop':
        feel.trigger('firstTop', {
          x: e.x,
          y: e.y,
          radius: chain[chain.length - 1]?.radius ?? 1.5,
          name: t('clear.oneMore'),
          // Its merge is not shown on its own, so its points are in the cheer's number.
          points: e.points + pointsOf(events, e.id),
        });
        break;
      case 'clearStart':
        feel.trigger('boardClear', {
          x: 0,
          y: midY,
          radius: 1.6,
          name: t('clear.title'),
        });
        break;
      case 'clearPop': {
        const def = chain[e.tier];
        const hit = { x: e.x, y: e.y, tier: e.tier, radius: def?.radius ?? 0.5 };
        feel.trigger('winPop', {
          ...hit,
          chain: Math.min(15, e.index),
          color: hexToNumber(def?.color ?? '#ffffff'),
        });
        // Big fruit pays big: its number shows.
        if (e.tier >= 5) feel.trigger('blockPoints', { ...hit, points: e.points });
        break;
      }
      case 'clearEnd':
        feel.trigger('boardMult', {
          x: 0,
          y: midY,
          radius: 1.6,
          name: boostText(e.boost) ?? '',
          points: e.points,
        });
        break;
      case 'gameOver':
        feel.trigger('gameOver', { x: 0, y: 0 });
        break;
      default:
        break;
    }
  }
}
