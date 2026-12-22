import { describe, expect, it } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { powerupData } from '../powerups';
import type { FruitState } from '../sim';
import { clampToJar, effectArea, fruitAt, inJar, tapSlot, targetAt } from './arming';

const fruit = (id: number, tier: number, x: number, y: number): FruitState => ({
  id,
  tier,
  x,
  y,
  angle: 0,
  sleeping: true,
});

describe('arming a power-up', () => {
  const slots = ['radish', 'tomato', null] as const;
  it('a tap arms a slot, the same tap again cancels, every vegetable is selected the same way', () => {
    expect(tapSlot(null, 0, slots)).toEqual({ kind: 'arm', slot: 0 });
    expect(tapSlot(0, 0, slots)).toEqual({ kind: 'cancel' });
    expect(tapSlot(null, 1, slots)).toEqual({ kind: 'arm', slot: 1 });
    expect(tapSlot(null, 2, slots)).toEqual({ kind: 'none' });
    expect(tapSlot(0, 2, slots)).toEqual({ kind: 'cancel' });
  });

  it('a spot power-up takes the tap point; a fruit one the fruit under it, or nothing', () => {
    const fruits = [fruit(4, 3, 1, 1), fruit(5, 0, -1, 0.3)];
    expect(targetAt('radish', fruits, fruitChain, 0.2, 2)).toEqual({ kind: 'spot', x: 0.2, y: 2 });
    expect(targetAt('onion', fruits, fruitChain, 0.2, 2)).toEqual({ kind: 'spot', x: 0.2, y: 2 });
    expect(targetAt('cabbage', fruits, fruitChain, 1.2, 1.1)).toEqual({ kind: 'fruit', id: 4 });
    expect(targetAt('cabbage', fruits, fruitChain, 0.2, 2)).toBeNull();
    expect(targetAt('pea', fruits, fruitChain, 1.2, 1.1)).toEqual({ kind: 'fruit', id: 4 });
    expect(targetAt('potato', fruits, fruitChain, 0, 4)).toBeNull();
    expect(fruitAt(fruits, fruitChain, -1.1, 0.35)?.id).toBe(5);
  });

  it('draws the bomb and the tomato at their radius round the tapped spot', () => {
    for (const id of ['radish', 'tomato'] as const) {
      const r = powerupData.byId[id].tune.radius;
      expect(effectArea(id, { kind: 'spot', x: 1, y: 2 }, [], fruitChain)).toEqual({
        x: 1,
        y: 2,
        radius: r,
      });
    }
  });

  it('the onion draws its ripple out to the farthest corner of the jar, the cabbage a whirl round the fruit', () => {
    const jar = { width: 6, height: 8 };
    const a = effectArea('onion', { kind: 'spot', x: 0, y: 0 }, [], fruitChain, undefined, jar);
    expect(a.radius).toBeCloseTo(Math.hypot(3, 8));
    const f = [fruit(4, 3, 1, 1)];
    expect(effectArea('cabbage', { kind: 'fruit', id: 4 }, f, fruitChain).radius).toBeGreaterThan(
      1.5,
    );
  });

  it('the tomato takes the tap point like the other spot power-ups', () => {
    expect(targetAt('tomato', [], fruitChain, 0.5, 3)).toEqual({ kind: 'spot', x: 0.5, y: 3 });
  });

  it('only points inside the jar count; others clamp to its edge', () => {
    const { width, height } = canonicalTuning.jar;
    expect(inJar(canonicalTuning, 0, 3)).toBe(true);
    expect(inJar(canonicalTuning, 0, height + 1)).toBe(false);
    expect(inJar(canonicalTuning, width, 3)).toBe(false);
    expect(clampToJar(canonicalTuning, 20, 50)).toEqual({ x: width / 2, y: height });
    expect(clampToJar(canonicalTuning, 1, 2)).toEqual({ x: 1, y: 2 });
  });
});
