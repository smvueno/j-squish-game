import { beforeAll, describe, expect, it } from 'vitest';
import { effectsTuning, endlessTuning, feelTuning, fruitChain } from '../content';
import { createFeel } from '../feel';
import { createSim, initPhysics, type Sim, type SimEvent } from '../sim';
import { routeEvents, type Locate } from './events';

beforeAll(initPhysics);

const makeFeel = () =>
  createFeel({
    feel: feelTuning,
    effects: effectsTuning,
    seed: 1,
    palette: [0xffffff],
    reducedMotion: false,
    sinks: { haptic: () => undefined, sound: () => undefined },
  });
const nowhere: Locate = () => null;
const locateIn =
  (sim: Sim): Locate =>
  (id) =>
    sim.snapshot().fruits.find((f) => f.id === id) ?? null;

describe('routeEvents', () => {
  it('starts a particle burst in the merged fruit colour when two fruits merge', () => {
    const feel = makeFeel();
    routeEvents(
      [
        {
          type: 'merge',
          tick: 1,
          a: 1,
          b: 2,
          tier: 1,
          id: 3,
          x: 0,
          y: 1,
          chain: 3,
          combo: 3,
          points: 27,
        },
      ],
      feel,
      fruitChain,
      nowhere,
    );
    expect(feel.particles.count).toBeGreaterThan(0);
    expect(feel.particles.color[0]).toBe(Number.parseInt(fruitChain[1]?.color.slice(1) ?? '', 16));
    feel.update(1 / 60);
    // The number, with what multiplied it: one label.
    expect(feel.texts.filter((t) => t.active).map((t) => t.text)).toEqual(['x3\n+27']);
    expect(feel.combo.count).toBe(3);
  });

  it('celebrates a board clear in place of the watermelon merge, then names the multiplier', () => {
    const feel = makeFeel();
    const top = fruitChain.length - 1;
    const merge = {
      a: 1,
      b: 2,
      tier: top,
      id: null,
      x: 0,
      y: 1,
      chain: 1,
      combo: 1,
      points: 66,
    } as const;
    routeEvents(
      [
        { type: 'merge', tick: 1, ...merge },
        { type: 'clearStart', tick: 1, x: 0, y: 1 },
        { type: 'clearPop', tick: 2, id: 3, tier: 1, x: 0, y: 1, points: 1, index: 0 },
        { type: 'clearEnd', tick: 3, boost: 4, points: 12345 },
      ],
      feel,
      fruitChain,
      nowhere,
    );
    feel.update(0.2);
    const texts = feel.texts.filter((t) => t.active).map((t) => t.text);
    expect(texts).toEqual(expect.arrayContaining(['Board clear!', 'x4', '+12,345']));
    expect(texts).not.toContain(`${fruitChain[top]?.name ?? ''}!`);
    expect(feel.particles.count).toBeLessThanOrEqual(effectsTuning.maxParticles);
  });

  it('cheers the first watermelon in place of its merge, with "One more!" and the burst', () => {
    const feel = makeFeel();
    const top = fruitChain.length - 1;
    const merge = {
      a: 1,
      b: 2,
      tier: top - 1,
      id: 5,
      x: 0,
      y: 2,
      chain: 1,
      combo: 1,
      points: 66,
    } as const;
    routeEvents(
      [
        { type: 'merge', tick: 1, ...merge },
        { type: 'firstTop', tick: 1, id: 5, x: 0, y: 2, points: 500 },
      ],
      feel,
      fruitChain,
      nowhere,
    );
    feel.update(0.2);
    const texts = feel.texts.filter((t) => t.active).map((t) => t.text);
    expect(texts).toEqual(expect.arrayContaining(['One more!', '+566']));
    expect(texts).not.toContain(`${fruitChain[top]?.name ?? ''}!`);
  });

  it('pops a removed fruit in its colour', () => {
    const feel = makeFeel();
    routeEvents(
      [{ type: 'remove', tick: 1, id: 4, tier: 1, x: 0.5, y: 1 }],
      feel,
      fruitChain,
      nowhere,
    );
    expect(feel.particles.count).toBeGreaterThan(0);
    expect(feel.particles.color[0]).toBe(Number.parseInt(fruitChain[1]?.color.slice(1) ?? '', 16));
  });

  it('a block bursts more when it breaks than when it cracks, and shows its points', () => {
    const trap = (was: number, left: number) => {
      const feel = makeFeel();
      const e = { type: 'trap' as const, tick: 1, id: 4, tier: 2, x: 0, y: 1, was, left };
      routeEvents([e], feel, fruitChain, nowhere, 'crate');
      return feel.particles.count;
    };
    expect(trap(0, 2)).toBe(0);
    expect(trap(2, 1)).toBeGreaterThan(0);
    expect(trap(1, 0)).toBeGreaterThan(trap(2, 1));
    const feel = makeFeel();
    const paid = { type: 'score' as const, tick: 1, points: 20, total: 20, at: { x: 0, y: 1 } };
    routeEvents([paid], feel, fruitChain, nowhere, 'crate');
    feel.update(0.2);
    expect(feel.texts.some((x) => x.active && x.text === '+20')).toBe(true);
  });

  it('does nothing for events that have no effect, like score', () => {
    const feel = makeFeel();
    routeEvents([{ type: 'score', tick: 1, points: 3, total: 3 }], feel, fruitChain, nowhere);
    feel.update(1 / 60);
    expect(feel.particles.count).toBe(0);
    expect(feel.camera.shake.x).toBe(0);
  });

  it('puffs dust under a fruit that lands hard, nothing for a soft landing', () => {
    const feel = makeFeel();
    const at: Locate = () => ({ x: 1, y: 2, tier: 0 });
    routeEvents(
      [{ type: 'land', tick: 1, id: 1, strength: 2, impulse: 1, mass: 1 }],
      feel,
      fruitChain,
      at,
    );
    expect(feel.particles.count).toBe(0);
    routeEvents(
      [{ type: 'land', tick: 1, id: 1, strength: 20, impulse: 1, mass: 1 }],
      feel,
      fruitChain,
      at,
    );
    expect(feel.particles.count).toBeGreaterThan(0);
    expect(feel.particles.y[0]).toBeCloseTo(2 - (fruitChain[0]?.radius ?? 0), 5);
  });

  it('turns a real sim merge into effects', () => {
    const sim = createSim({ fruits: fruitChain, tuning: endlessTuning }, 1);
    sim.place(0, -0.2, 0.3);
    sim.place(0, 0.2, 0.3);
    const feel = makeFeel();
    let merged = false;
    for (let i = 0; i < 240 && !merged; i++) {
      sim.step();
      const events = sim.events();
      routeEvents(events, feel, fruitChain, locateIn(sim));
      merged = events.some((e) => e.type === 'merge');
    }
    sim.dispose();
    expect(merged).toBe(true);
    expect(feel.particles.count).toBeGreaterThan(0);
  });

  it('never changes the sim: same state hash and untouched events with or without effects', () => {
    const play = (withFeel: boolean) => {
      const sim = createSim({ fruits: fruitChain, tuning: endlessTuning }, 7);
      const feel = makeFeel();
      const hashes: number[] = [];
      for (let i = 0; i < 600; i++) {
        if (i % 40 === 0) sim.drop(((i / 40) % 5) - 2);
        sim.step();
        const events: SimEvent[] = sim.events();
        const copy = JSON.stringify(events);
        if (withFeel) {
          routeEvents(Object.freeze(events), feel, fruitChain, locateIn(sim));
          feel.update(1 / 60);
          expect(JSON.stringify(events)).toBe(copy);
        }
        hashes.push(sim.stateHash());
      }
      sim.dispose();
      return hashes;
    };
    expect(play(true)).toEqual(play(false));
  });
});
