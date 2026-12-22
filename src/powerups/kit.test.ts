import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalTuning, fruitChain } from '../content';
import { createSim, initPhysics } from '../sim';
import { createKit, powerAt, powerupData, POWERUP_IDS } from './index';

beforeAll(initPhysics);

const TOP = fruitChain.length - 1;
const EVERY = powerupData.offer.everyMerges;

function setup(seed = 5) {
  const sim = createSim({ fruits: fruitChain, tuning: canonicalTuning }, 3);
  const kit = createKit(seed, sim, TOP);
  /** Merges until the next arrival comes; returns it. */
  const arrive = () => {
    let a = null;
    for (let i = 0; i < EVERY; i++) a = kit.onMerge();
    if (!a) throw new Error('nothing arrived');
    return a;
  };
  return { sim, kit, arrive };
}

describe('the power-up order', () => {
  const run = (seed: number, n: number) => Array.from({ length: n }, (_, i) => powerAt(seed, i));

  it('is the same for the same seed and differs between seeds', () => {
    expect(run(11, 20)).toEqual(run(11, 20));
    expect(run(12, 20)).not.toEqual(run(11, 20));
  });

  it('every run of six holds all six vegetables, so never three of one kind in a row', () => {
    for (const seed of [1, 2, 99, 123456]) {
      const order = run(seed, 40);
      for (let b = 0; b < 6; b++)
        expect(
          new Set(order.slice(b * POWERUP_IDS.length, (b + 1) * POWERUP_IDS.length)).size,
          `${String(seed)}/${String(b)}`,
        ).toBe(POWERUP_IDS.length);
    }
  });

  it('a level with fewer kinds unlocked only draws those, in the same seeded way', () => {
    expect(Array.from({ length: 5 }, (_, i) => powerAt(3, i, ['radish']))).toEqual(
      Array(5).fill('radish'),
    );
    const two = Array.from({ length: 20 }, (_, i) => powerAt(3, i, ['radish', 'potato']));
    expect(new Set(two)).toEqual(new Set(['radish', 'potato']));
    for (let b = 0; b < 20; b += 2) expect(new Set(two.slice(b, b + 2)).size).toBe(2);
  });

  it('a kit given a pool fills all three slots from it (duplicates allowed)', () => {
    const sim = createSim({ fruits: fruitChain, tuning: canonicalTuning }, 3);
    const kit = createKit(5, sim, TOP, undefined, ['radish']);
    for (let i = 0; i < EVERY * 3; i++) kit.onMerge();
    expect(kit.slots()).toEqual(['radish', 'radish', 'radish']);
    expect(kit.progress().next).toBe('radish');
    // The developer menu still hands out any of them.
    kit.give('onion');
    expect(kit.slots()).toContain('onion');
    sim.dispose();
  });

  it('two kits of one seed get the same vegetables in the same order', () => {
    const a = setup(7);
    const b = setup(7);
    const ids = (x: ReturnType<typeof setup>) => Array.from({ length: 7 }, () => x.arrive().id);
    expect(ids(a)).toEqual(ids(b));
    expect(ids(setup(7))).toEqual(run(7, 7));
  });
});

describe('arrival', () => {
  it('nothing comes before the merges; then the next one goes into the first free slot', () => {
    const { kit } = setup();
    for (let i = 0; i < EVERY - 1; i++) expect(kit.onMerge()).toBeNull();
    expect(kit.slots()).toEqual([null, null, null]);
    const a = kit.onMerge({ x: 1, y: 2 });
    expect(a).toEqual({ id: powerAt(5, 0), slot: 0, index: 0, at: { x: 1, y: 2 } });
    expect(kit.slots()).toEqual([powerAt(5, 0), null, null]);
  });

  it('fills the slots in order, and a freed slot is the next one used', () => {
    const { kit, arrive } = setup();
    expect([arrive().slot, arrive().slot, arrive().slot]).toEqual([0, 1, 2]);
    expect(kit.slots()).toEqual([powerAt(5, 0), powerAt(5, 1), powerAt(5, 2)]);
  });

  it('with every slot full the vegetable is lost, the slots stay, and the order moves on', () => {
    const { kit, arrive } = setup();
    for (let i = 0; i < 3; i++) arrive();
    const held = [...kit.slots()];
    const lost = arrive();
    expect(lost).toMatchObject({ id: powerAt(5, 3), slot: null, index: 3 });
    expect(kit.slots()).toEqual(held);
    expect(arrive().id).toBe(powerAt(5, 4));
    expect(kit.slots()).toEqual(held);
  });

  it('after using one, the next arrival lands in the freed slot', () => {
    // A seed whose first three vegetables include a pea, so one can be used on a fruit.
    let seed = 1;
    while (![0, 1, 2].some((i) => powerAt(seed, i) === 'pea')) seed++;
    const { kit, arrive, sim } = setup(seed);
    for (let i = 0; i < 3; i++) arrive();
    const at = kit.slots().indexOf('pea');
    expect(kit.use(at, { kind: 'fruit', id: sim.place(2, 0, 1) })).toBe(true);
    expect(arrive()).toMatchObject({ slot: at, id: powerAt(seed, 3) });
  });

  it('takeAwards hands out each arrival once, lost ones included', () => {
    const { kit, arrive } = setup();
    for (let i = 0; i < 4; i++) arrive();
    const got = kit.takeAwards();
    expect(got.map((a) => a.slot)).toEqual([0, 1, 2, null]);
    expect(kit.takeAwards()).toEqual([]);
  });

  it('progress counts merges toward the next one and names it', () => {
    const { kit } = setup();
    expect(kit.progress()).toEqual({ merges: 0, every: EVERY, next: powerAt(5, 0) });
    kit.onMerge();
    kit.onMerge();
    expect(kit.progress().merges).toBe(2);
    for (let i = 2; i < EVERY; i++) kit.onMerge();
    expect(kit.progress()).toEqual({ merges: 0, every: EVERY, next: powerAt(5, 1) });
  });
});

describe('using one', () => {
  it('empties the slot; a wrong or missing target changes nothing', () => {
    const { kit, sim } = setup();
    kit.give('pea');
    const fruit = sim.place(2, 0, 1);
    expect(kit.use(1, { kind: 'fruit', id: fruit })).toBe(false);
    expect(kit.use(0, { kind: 'spot', x: 0, y: 1 })).toBe(false);
    expect(kit.use(0, { kind: 'fruit', id: 999 })).toBe(false);
    expect(kit.slots()[0]).toBe('pea');
    expect(kit.use(0, { kind: 'fruit', id: fruit })).toBe(true);
    expect(kit.slots()[0]).toBeNull();
    expect(sim.count()).toBe(0);
  });
});
