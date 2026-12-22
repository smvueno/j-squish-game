import { beforeAll, describe, expect, it } from 'vitest';
import { canonicalPower, canonicalTuning, fruitChain } from '../content';
import { canonicalValues, panelSchema, powerSettings } from '../settings';
import { createSim, initPhysics } from '../sim';
import { createKit, everyMerges, powerupData, tuneOf } from './index';

beforeAll(initPhysics);

const power = panelSchema.sections.find((s) => s.id === 'powerups');

describe('power-up tunables', () => {
  it('the Power-ups section has the sliders the owner asked for, all canonical', () => {
    const labels = (power?.sliders ?? []).map((d) => d.label);
    expect(labels).toEqual([
      'Radish: blast size',
      'Radish: blast power',
      'Radish: screen shake',
      'Purple cabbage: pull speed',
      'Purple cabbage: longest pull',
      'Tomato: pull size',
      'Tomato: pull power',
      'Tomato: how long',
      'Onion: ripple speed',
      'Merges between power-ups',
    ]);
    // Everything that changes how a level plays is canonical (locked in levels); the shake is only a look.
    for (const d of power?.sliders ?? []) expect(d.canonical, d.id).toBe(d.bind.kind === 'power');
  });

  it('the defaults come from data/tuning/canonical.json and give the data numbers', () => {
    for (const d of power?.sliders ?? [])
      if (d.canonical) expect(d.default, d.id).toBe(canonicalValues[d.id]);
    expect(canonicalPower).toEqual(powerSettings(panelSchema));
    expect(canonicalPower['offer.everyMerges']).toBe(powerupData.offer.everyMerges);
    expect(tuneOf('radish', 'radius', canonicalPower)).toBe(powerupData.byId.radish.tune.radius);
  });

  it('a changed value scales that number only', () => {
    const wide = { ...canonicalPower, 'radish.radius': 1.5, 'tomato.seconds': 2 };
    expect(tuneOf('radish', 'radius', wide)).toBeCloseTo(
      (powerupData.byId.radish.tune.radius ?? 0) * 1.5,
    );
    expect(tuneOf('radish', 'impulse', wide)).toBe(powerupData.byId.radish.tune.impulse);
    expect(tuneOf('tomato', 'seconds', wide)).toBeCloseTo(
      (powerupData.byId.tomato.tune.seconds ?? 0) * 2,
    );
    expect(everyMerges({ 'offer.everyMerges': 4 })).toBe(4);
  });

  it('merges between power-ups moves the arrival, read at each merge', () => {
    const sim = createSim({ fruits: fruitChain, tuning: canonicalTuning }, 1);
    let every = 3;
    const kit = createKit(1, sim, fruitChain.length - 1, () => ({ 'offer.everyMerges': every }));
    for (let i = 0; i < 2; i++) expect(kit.onMerge()).toBeNull();
    expect(kit.onMerge()).not.toBeNull();
    every = 6;
    for (let i = 0; i < 5; i++) expect(kit.onMerge()).toBeNull();
    expect(kit.progress().every).toBe(6);
    expect(kit.onMerge()).not.toBeNull();
  });

  it('give: a free slot first, then the oldest, and the run counts as a test run', () => {
    const sim = createSim({ fruits: fruitChain, tuning: canonicalTuning }, 1);
    const kit = createKit(1, sim, fruitChain.length - 1);
    expect(kit.tested()).toBe(false);
    expect(kit.give('radish')).toBe(0);
    expect(kit.give('pea')).toBe(1);
    expect(kit.give('tomato')).toBe(2);
    expect(kit.tested()).toBe(true);
    expect(kit.give('potato')).toBe(0);
    expect(kit.give('cabbage')).toBe(1);
    expect(kit.slots()).toEqual(['potato', 'cabbage', 'tomato']);
  });
});
