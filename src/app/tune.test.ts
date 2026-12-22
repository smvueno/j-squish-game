import { describe, expect, it } from 'vitest';
import { baseTuning, canonicalPower, canonicalTuning, effectsTuning, feelTuning } from '../content';
import { applyCanonical, createSettings, panelSchema } from '../settings';
import { createTuner, type TuneTargets } from './tune';

function setup() {
  const settings = createSettings(panelSchema, { load: () => null, save: () => undefined });
  const liveFeel = structuredClone(feelTuning);
  const liveFinish = structuredClone(effectsTuning.finish);
  const targets = {
    liveFeel,
    liveFinish,
    feel: () => ({ setLevel: () => undefined }),
    follower: { tune: () => undefined },
    audio: { setLevel: () => undefined },
    setView: () => undefined,
  } as unknown as TuneTargets;
  const tuner = createTuner(settings, feelTuning, baseTuning, targets);
  tuner.applyAll();
  return { settings, tuner, liveFeel, liveFinish };
}

describe('tuner and the canonical physics', () => {
  it('with the panel at its defaults, endless plays on exactly the canonical tuning', () => {
    expect(setup().tuner.simTuning()).toEqual(canonicalTuning);
  });

  it('endless follows the panel; a level ignores it and uses the canonical values', () => {
    const { settings, tuner, liveFeel } = setup();
    const canonicalGain = applyCanonical(panelSchema, 'feel', feelTuning).throw.gain;
    settings.set('bounce', 1);
    settings.set('gravity', 1.5);
    settings.set('throwStrength', 0.5);
    expect(tuner.simTuning().material.restitution).not.toBe(canonicalTuning.material.restitution);
    expect(liveFeel.throw.gain).toBeCloseTo(feelTuning.throw.gain * 0.5);

    tuner.setLocked(true);
    expect(tuner.simTuning()).toEqual(canonicalTuning);
    expect(liveFeel.throw.gain).toBeCloseTo(canonicalGain);

    tuner.setLocked(false);
    expect(tuner.simTuning().gravity).toBeCloseTo(canonicalTuning.gravity * 1.5);
    expect(liveFeel.throw.gain).toBeCloseTo(feelTuning.throw.gain * 0.5);
  });

  it('power-up numbers follow the panel in endless and are the canonical ones in a level', () => {
    const { settings, tuner } = setup();
    expect(tuner.powerSettings()).toEqual(canonicalPower);
    settings.set('radishSize', 1.6);
    settings.set('offerEvery', 4);
    expect(tuner.powerSettings()['radish.radius']).toBeCloseTo(1.6);
    expect(tuner.powerSettings()['offer.everyMerges']).toBe(4);
    tuner.setLocked(true);
    expect(tuner.powerSettings()).toEqual(canonicalPower);
    tuner.setLocked(false);
    expect(tuner.powerSettings()['radish.radius']).toBeCloseTo(1.6);
  });
});

describe('level finish sliders', () => {
  it('at their defaults the finish is the data as it is', () => {
    expect(setup().liveFinish).toEqual(effectsTuning.finish);
  });

  it('pop speed shortens every gap, the pause is in seconds', () => {
    const { settings, liveFinish } = setup();
    settings.set('popSpeed', 2);
    settings.set('cardPause', 1);
    const w = effectsTuning.finish.win;
    expect(liveFinish.win.popGap).toBeCloseTo(w.popGap / 2);
    expect(liveFinish.win.popGapMin).toBeCloseTo(w.popGapMin / 2);
    expect(liveFinish.win.popLastGap).toBeCloseTo(w.popLastGap / 2);
    expect(liveFinish.win.breath).toBe(1);
  });

  it('the skip lock is in seconds', () => {
    const { settings, liveFinish } = setup();
    settings.set('skipLock', 1.5);
    expect(liveFinish.skipLock).toBe(1.5);
  });
});
