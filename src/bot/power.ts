import type { FruitDef, Tuning } from '../content';
import { canonicalPower } from '../content';
import { smallFruits, tuneOf, type PowerupId, type Target } from '../powerups';
import type { FruitState } from '../sim';

/** The pile's top is this close to the line (world units): time for a pea or a radish. */
const NEARLY_FULL = 1.5;
/** At least this many twin pairs apart but in reach make the tomato or the cabbage worth it. */
const PAIRS_WORTH = 2;
/** At least this many small fruits make the onion worth it. */
const SMALL_WORTH = 4;
/** At least this many fruits of one kind (not all touching) make the cabbage worth it. */
const KIN_WORTH = 3;
/** Share of the line the pile must reach before the radish is spent. */
const CROWDED = 0.4;
/** Share of the line the pile must reach before a spare pea is spent. */
const HALF_WAY = 0.5;
/** With every slot full and another about to arrive, these lower the bar so one gets used. */
const MAKE_ROOM = 0.6;
/** "About to arrive": this many merges or fewer to go. */
export const ARRIVING_WITHIN = 2;

export interface Use {
  slot: number;
  target: Target | null;
}

/** Twin pairs that are apart (not touching) but within `reach` of each other's edge. */
function apartTwins(fruits: readonly FruitState[], chain: readonly FruitDef[], reach: number) {
  const r = (f: FruitState) => chain[f.tier]?.radius ?? 0;
  const pairs: [FruitState, FruitState][] = [];
  fruits.forEach((a, i) => {
    for (const b of fruits.slice(i + 1)) {
      if (a.tier !== b.tier || a.trapped || b.trapped) continue;
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - r(a) - r(b);
      if (gap > 0.05 && gap < reach) pairs.push([a, b]);
    }
  });
  return pairs;
}

/** The spot (midway between a pair) with the most apart twin pairs whose both fruits are within `radius` of it. */
function bestPull(pairs: readonly [FruitState, FruitState][], radius: number) {
  let best: { x: number; y: number; n: number } | null = null;
  for (const [a, b] of pairs) {
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    const n = pairs.filter(
      ([p, q]) => Math.hypot(p.x - x, p.y - y) < radius && Math.hypot(q.x - x, q.y - y) < radius,
    ).length;
    if (!best || n > best.n) best = { x, y, n };
  }
  return best;
}

/**
 * The fruit the cabbage should gather round: of the kind with the most fruits (bigger kinds count
 * more) that are not all already touching, the lowest one. Null when no kind has `least` fruits.
 */
function bestKin(fruits: readonly FruitState[], chain: readonly FruitDef[], least: number) {
  const r = (f: FruitState) => chain[f.tier]?.radius ?? 0;
  let best: { f: FruitState; value: number } | null = null;
  for (let tier = 0; tier < chain.length - 1; tier++) {
    const kin = fruits.filter((f) => f.tier === tier && !f.trapped);
    if (kin.length < least) continue;
    const apart = kin.some((a) =>
      kin.some((b) => a !== b && Math.hypot(a.x - b.x, a.y - b.y) - r(a) - r(b) > 0.05),
    );
    if (!apart) continue;
    const low = kin.reduce((a, f) => (f.y < a.y ? f : a));
    const value = kin.length * (tier + 1);
    if (!best || value > best.value) best = { f: low, value };
  }
  return best?.f ?? null;
}

/**
 * When to use a held power-up, between throws: a pea on the top fruit when the jar is nearly full
 * (a radish under it if there is no pea), a potato on a fruit touching its bigger twin, the tomato
 * or the cabbage at the spot covering the most twins that are apart but close (one pair will do when every slot is full).
 * Null = keep them for later. With every slot full and another power-up about to arrive (`arriving`),
 * the bar is lower and, failing that, the bot spends whichever it can: a vegetable that arrives
 * into a full bar is lost, so one is used to make room.
 */
export function chooseUse(
  slots: readonly (PowerupId | null)[],
  snap: { fruits: readonly FruitState[] },
  tuning: Tuning,
  chain: readonly FruitDef[],
  arriving = false,
): Use | null {
  const { fruits } = snap;
  const slot = (id: PowerupId) => slots.indexOf(id);
  const r = (f: FruitState) => chain[f.tier]?.radius ?? 0;
  const top = fruits.reduce<FruitState | null>(
    (a, f) => (!a || f.y + r(f) > a.y + r(a) ? f : a),
    null,
  );
  const line = tuning.gameOver?.lineY ?? tuning.jar.height;
  const full = top !== null && top.y + r(top) > line - NEARLY_FULL;
  const roomy = slots.includes(null);
  const makeRoom = !roomy && arriving;
  // With every slot full a pea on the top fruit is better spent than wasted on a pile half way up.
  const popNow =
    full ||
    (!roomy &&
      top !== null &&
      top.y + r(top) > line * (makeRoom ? HALF_WAY * MAKE_ROOM : HALF_WAY));
  if (popNow && slot('pea') >= 0)
    return { slot: slot('pea'), target: { kind: 'fruit', id: top.id } };
  if (slot('potato') >= 0) {
    const grow = fruits.find(
      (f) =>
        !f.trapped &&
        f.tier < chain.length - 1 &&
        fruits.some(
          (g) =>
            g.tier === f.tier + 1 &&
            !g.trapped &&
            Math.hypot(g.x - f.x, g.y - f.y) < r(g) * 2 + 0.1,
        ),
    );
    if (grow) return { slot: slot('potato'), target: { kind: 'fruit', id: grow.id } };
  }
  // With every slot full a new offer would go to waste: settle for one pair.
  const need = roomy ? PAIRS_WORTH : 1;
  if (slot('tomato') >= 0) {
    // The spot whose area holds the most apart twin pairs.
    const reach = tuneOf('tomato', 'range', canonicalPower);
    const at = bestPull(
      apartTwins(fruits, chain, reach),
      tuneOf('tomato', 'radius', canonicalPower),
    );
    if (at && at.n >= need)
      return { slot: slot('tomato'), target: { kind: 'spot', x: at.x, y: at.y } };
  }
  if (slot('cabbage') >= 0) {
    // With every slot full one gathering of just two is enough.
    const kin = bestKin(fruits, chain, roomy ? KIN_WORTH : 2);
    if (kin) return { slot: slot('cabbage'), target: { kind: 'fruit', id: kin.id } };
  }
  // The radish shakes a crowded pile loose: it does not need the pile at the line, only high.
  const crowded =
    full || (top !== null && top.y + r(top) > line * (makeRoom ? CROWDED * MAKE_ROOM : CROWDED));
  // The onion clears the small fruits that clutter a crowded pile.
  const smalls = smallFruits(fruits, canonicalPower).length;
  if (crowded && slot('onion') >= 0 && smalls >= (roomy ? SMALL_WORTH : 1))
    return { slot: slot('onion'), target: { kind: 'spot', x: top.x, y: top.y } };
  if (crowded && slot('radish') >= 0)
    return { slot: slot('radish'), target: { kind: 'spot', x: top.x, y: top.y - r(top) } };
  return makeRoom && top ? spendAny(slots, top, fruits, chain) : null;
}

/** Make room: the cheapest harm first. A pea on the top fruit, a radish under it, a potato, then a pull. */
function spendAny(
  slots: readonly (PowerupId | null)[],
  top: FruitState,
  fruits: readonly FruitState[],
  chain: readonly FruitDef[],
): Use | null {
  const r = (f: FruitState) => chain[f.tier]?.radius ?? 0;
  const at = (id: PowerupId) => slots.indexOf(id);
  if (at('pea') >= 0) return { slot: at('pea'), target: { kind: 'fruit', id: top.id } };
  if (at('radish') >= 0)
    return { slot: at('radish'), target: { kind: 'spot', x: top.x, y: top.y - r(top) } };
  const small = fruits.find((f) => !f.trapped && f.tier < chain.length - 1);
  if (at('potato') >= 0 && small)
    return { slot: at('potato'), target: { kind: 'fruit', id: small.id } };
  const kin = bestKin(fruits, chain, 2);
  if (at('cabbage') >= 0 && kin)
    return { slot: at('cabbage'), target: { kind: 'fruit', id: kin.id } };
  if (at('onion') >= 0 && smallFruits(fruits, canonicalPower).length > 0)
    return { slot: at('onion'), target: { kind: 'spot', x: top.x, y: top.y } };
  if (at('tomato') >= 0)
    return { slot: at('tomato'), target: { kind: 'spot', x: top.x, y: top.y } };
  return null;
}
