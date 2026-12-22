import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalThrow, endlessTuning, fruitChain } from '../content';
import { makeLevel } from '../levelgen';
import { createRng } from '../rng';
import { initPhysics, type FruitState } from '../sim';
import { botTuning, chooseThrow, chooseUse, landing, playerThrow, playLevel } from './index';

beforeAll(initPhysics);

const fruit = (id: number, tier: number, x: number, y: number, trapped = 0): FruitState =>
  trapped > 0
    ? { id, tier, x, y, angle: 0, sleeping: false, trapped }
    : { id, tier, x, y, angle: 0, sleeping: false };

describe('landing', () => {
  it('lands on the floor in an empty jar and on the highest fruit under it', () => {
    expect(landing(fruitChain, [], 0.3, 0)).toEqual({ y: 0.3, hit: null });
    const low = fruit(1, 2, 0, 0.42);
    const high = fruit(2, 2, 0.5, 1.2);
    expect(landing(fruitChain, [low, high], 0.24, 0.5).hit).toBe(high);
    expect(landing(fruitChain, [low, high], 0.24, -2).hit).toBeNull();
  });
});

describe('playerThrow', () => {
  const at = { x: 0, y: endlessTuning.dropY };
  it('keeps the bot inside what a flick can do at the canonical throw strength', () => {
    const fast = playerThrow({ ...at, vx: 99, vy: 99 }, endlessTuning);
    expect(Math.hypot(fast.vx, fast.vy)).toBeLessThanOrEqual(endlessTuning.launch.maxSpeed + 1e-9);
    expect(fast.vy).toBeLessThanOrEqual(endlessTuning.launch.maxUp);
    const slow = playerThrow({ ...at, vx: 0, vy: -canonicalThrow.minSpeed / 2 }, endlessTuning);
    expect(slow).toEqual({ ...at, vx: 0, vy: 0 });
  });
  it('the bot own throw speeds are allowed as they are', () => {
    for (const speed of [botTuning.throwDown, botTuning.smashSpeed]) {
      const t = { ...at, vx: 0, vy: -speed };
      expect(playerThrow(t, endlessTuning)).toEqual(t);
    }
  });
});

describe('chooseThrow', () => {
  const rng = () => createRng(1);
  const noNoise = { ...botTuning, aimJitter: 0, weights: { ...botTuning.weights, noise: 0 } };

  it('aims at a fruit of the same kind', () => {
    const fruits = [fruit(1, 3, -2, 0.5), fruit(2, 1, 1.5, 0.32)];
    const t = chooseThrow({ current: 1, fruits }, endlessTuning, fruitChain, noNoise, rng());
    // Any spot that touches the cherry merges; the bot prefers the lowest one.
    expect(Math.abs(t.x - 1.5)).toBeLessThan(0.64);
    expect(t.vy).toBeLessThan(0);
    expect(t.y).toBe(endlessTuning.dropY);
  });

  it('throws hard at a block', () => {
    const fruits = [fruit(1, 2, 0, 0.42, 2)];
    const t = chooseThrow({ current: 0, fruits }, endlessTuning, fruitChain, noNoise, rng());
    expect(Math.abs(t.x)).toBeLessThan(0.66);
    expect(t.vy).toBe(-botTuning.smashSpeed);
  });

  it('prefers the merge right beside a block, and never counts a held block as a merge', () => {
    const fruits = [fruit(1, 1, -2.5, 0.32), fruit(2, 1, 1.5, 0.32), fruit(3, 3, 2.3, 0.5, 2)];
    const beside = chooseThrow({ current: 1, fruits }, endlessTuning, fruitChain, noNoise, rng());
    expect(Math.abs(beside.x - 1.5)).toBeLessThan(0.64);
    const heldBlock = { current: 1, currentTrapped: 2, fruits: fruits.slice(0, 2) };
    const t = chooseThrow(heldBlock, endlessTuning, fruitChain, noNoise, rng());
    for (const f of fruits.slice(0, 2)) expect(Math.abs(t.x - f.x)).toBeGreaterThan(0.6);
  });

  it('on a break goal a block comes before an ordinary merge', () => {
    const fruits = [fruit(1, 1, -2, 0.32), fruit(2, 3, 2, 0.5, 2)];
    const at = (breaking: boolean) =>
      chooseThrow({ current: 1, fruits }, endlessTuning, fruitChain, noNoise, rng(), [], breaking);
    expect(at(false).x).toBeLessThan(0);
    expect(at(true).x).toBeGreaterThan(0);
  });
});

describe('power-ups', () => {
  const line = endlessTuning.gameOver?.lineY ?? 7;
  it('holds a full bar when nothing is coming and nothing helps', () => {
    const low = { fruits: [fruit(1, 0, 1, 0.2)] };
    expect(chooseUse(['cabbage', 'tomato', 'potato'], low, endlessTuning, fruitChain)).toBeNull();
    expect(
      chooseUse(['cabbage', 'tomato', 'pea'], low, endlessTuning, fruitChain, false),
    ).toBeNull();
  });

  it('with every slot full and another about to arrive, uses one to make room', () => {
    const low = { fruits: [fruit(1, 0, 1, 0.2), fruit(2, 3, -1, 0.5)] };
    const use = chooseUse(['cabbage', 'pea', 'tomato'], low, endlessTuning, fruitChain, true);
    expect(use).toEqual({ slot: 1, target: { kind: 'fruit', id: 2 } });
    // Never when there is a free slot: the next one has a place.
    expect(chooseUse(['cabbage', 'pea', null], low, endlessTuning, fruitChain, true)).toBeNull();
    // A pile that is a little high is enough to spend the radish when one is about to be lost.
    const mid = { fruits: [fruit(9, 3, 0, line * 0.3)] };
    expect(chooseUse(['radish', 'cabbage', 'tomato'], mid, endlessTuning, fruitChain)).toBeNull();
    expect(
      chooseUse(['radish', 'cabbage', 'tomato'], mid, endlessTuning, fruitChain, true)?.slot,
    ).toBe(0);
  });

  it('counts power-ups that arrived and ones lost to a full bar over a real level', () => {
    const r = playLevel(makeLevel(1), 1);
    expect(r.arrived).toBeGreaterThan(0);
    expect(r.arrived + r.lost).toBeGreaterThanOrEqual(r.used);
  });

  it('pops the top fruit with a pea when the jar is nearly full', () => {
    const top = fruit(9, 3, 0, line);
    const fruits = [fruit(1, 0, 1, 0.2), top];
    const s = { fruits };
    expect(chooseUse(['radish', 'pea', null], s, endlessTuning, fruitChain)).toEqual({
      slot: 1,
      target: { kind: 'fruit', id: 9 },
    });
  });

  it('blasts a crowded pile with the radish, not only a nearly full one', () => {
    const top = fruit(9, 3, 0, line * 0.5);
    const s = { fruits: [fruit(1, 0, 1, 0.2), top] };
    expect(chooseUse(['radish', null, null], s, endlessTuning, fruitChain)?.slot).toBe(0);
    const low = { fruits: [fruit(1, 0, 1, 0.2)] };
    expect(chooseUse(['radish', null, null], low, endlessTuning, fruitChain)).toBeNull();
  });

  it('grows a fruit that touches its bigger twin with a potato', () => {
    const fruits = [fruit(1, 2, 0, 0.42), fruit(2, 3, 0.9, 0.5)];
    expect(chooseUse([null, 'potato', null], { fruits }, endlessTuning, fruitChain)).toEqual({
      slot: 1,
      target: { kind: 'fruit', id: 1 },
    });
  });

  it('aims the tomato at the spot covering the most twin pairs, holds it with none', () => {
    // Two pairs close together on the right; one pair far away on the left.
    const fruits = [
      fruit(1, 0, -3, 0.24),
      fruit(2, 0, -3, 2.4),
      fruit(3, 2, 1.5, 0.42),
      fruit(4, 2, 1.5, 2.2),
      fruit(5, 3, 2.4, 0.5),
      fruit(6, 3, 2.4, 2.5),
    ];
    const use = chooseUse(['tomato', null, null], { fruits }, endlessTuning, fruitChain);
    expect(use?.slot).toBe(0);
    expect(use?.target?.kind).toBe('spot');
    if (use?.target?.kind !== 'spot') return;
    expect(use.target.x).toBeGreaterThan(1);
    const lone = [fruit(1, 0, -1, 0.24), fruit(3, 2, 1.5, 0.42)];
    expect(
      chooseUse(['tomato', null, null], { fruits: lone }, endlessTuning, fruitChain),
    ).toBeNull();
  });

  it('aims the cabbage at the lowest of the most numerous kind when they are apart', () => {
    const fruits = [
      fruit(1, 0, -1.6, 0.24),
      fruit(2, 0, 0.4, 0.24),
      fruit(3, 1, -0.6, 1.2),
      fruit(4, 1, 1.2, 1.1),
      fruit(5, 0, 2.4, 0.24),
    ];
    const use = chooseUse([null, null, 'cabbage'], { fruits }, endlessTuning, fruitChain);
    expect(use?.slot).toBe(2);
    expect(use?.target).toEqual({ kind: 'fruit', id: 1 });
    // Not when the kind is only two, or already touching.
    expect(
      chooseUse([null, null, 'cabbage'], { fruits: fruits.slice(1) }, endlessTuning, fruitChain),
    ).toBeNull();
  });

  it('uses the onion on a crowded pile with several small fruits, not with just one', () => {
    const pile = (n: number) => [
      fruit(9, 3, 0, line * 0.5),
      ...Array.from({ length: n }, (_, i) => fruit(20 + i, 0, -2 + i * 0.5, 0.24)),
    ];
    const many = chooseUse([null, 'onion', null], { fruits: pile(5) }, endlessTuning, fruitChain);
    expect(many).toMatchObject({ slot: 1, target: { kind: 'spot' } });
    expect(
      chooseUse([null, 'onion', null], { fruits: pile(1) }, endlessTuning, fruitChain),
    ).toBeNull();
  });
});

describe('playLevel', () => {
  it('clears level 1 at the normal pace in under a minute, the same way every time', () => {
    const def = makeLevel(1);
    const a = playLevel(def, 1);
    expect(a.won).toBe(true);
    expect(a.seconds).toBeGreaterThanOrEqual(20);
    expect(a.seconds).toBeLessThanOrEqual(60);
    expect(playLevel(def, 1)).toEqual(a);
    expect(a.peakFill).toBeGreaterThan(0);
    expect(a.peakFill).toBeLessThan(1);
  });

  it('a win scores the bonus on top; a loss pays none', () => {
    const won = playLevel(makeLevel(1), 1);
    expect(won.bonus).toBeGreaterThan(0);
    expect(won.bonus).toBeLessThan(won.score / 2);
    const lost = playLevel({ ...makeLevel(1), limits: { maxDrops: 5, maxSeconds: null } }, 1);
    expect(lost.bonus).toBe(0);
  });

  it('reports the loss reason', () => {
    const def = { ...makeLevel(1), limits: { maxDrops: 5, maxSeconds: null } };
    expect(playLevel(def, 1)).toMatchObject({ won: false, reason: 'outOfDrops', drops: 5 });
  });
});

describe('the bot and the radish', () => {
  it('plays real levels using the radish, so its balance is exercised', () => {
    let used = 0;
    // The first ten are over before the pile gets high enough to need it.
    for (let n = 15; n <= 24; n++) used += playLevel(makeLevel(n), 1).usedBy.radish ?? 0;
    expect(used).toBeGreaterThan(0);
  }, 120000);
});
