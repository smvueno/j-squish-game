import { describe, expect, it } from 'vitest';
import audioJson from '../../data/audio/audio.json';
import { audioTuning, fruitChain, parseAudio, SOUND_NAMES } from './index';

const copy = () => structuredClone(audioJson) as Record<string, unknown> & typeof audioJson;

describe('audio data', () => {
  it('has tuning for every sound, with a gain in (0, 1] and a voice cap', () => {
    for (const name of SOUND_NAMES) {
      expect(audioTuning.sounds[name].gain).toBeGreaterThan(0);
      expect(audioTuning.sounds[name].gain).toBeLessThanOrEqual(1);
      expect(audioTuning.sounds[name].cap).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives the top three fruits their own phrase, the watermelon the big one', () => {
    const top = fruitChain.length - 1;
    expect(audioTuning.topFruits.map((t) => t.tier)).toEqual([top - 2, top - 1, top]);
    expect(audioTuning.topFruits.at(-1)?.sound).toBe('watermelon');
  });

  it('names the file and field when a sound number is missing', () => {
    const bad = copy();
    delete (bad.sounds.merge as Partial<typeof bad.sounds.merge>).rootHz;
    expect(() => parseAudio(bad, fruitChain.length)).toThrow(/audio\.json sounds\.merge.*rootHz/);
  });

  it('rejects a gain above 1, which could clip', () => {
    const bad = copy();
    bad.sounds.tap.gain = 1.5;
    expect(() => parseAudio(bad, fruitChain.length)).toThrow(/gain/);
  });

  it('rejects a top fruit outside the chain', () => {
    const bad = copy();
    bad.topFruits = [{ tier: 99, sound: 'reward', notes: [0] }];
    expect(() => parseAudio(bad, fruitChain.length)).toThrow(/tier/);
  });
});
