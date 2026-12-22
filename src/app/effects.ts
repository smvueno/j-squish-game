import type { GameAudio } from '../audio';
import { effectsTuning, fruitChain, type FeelTuning } from '../content';
import { createFeel, type Feel } from '../feel';
import { createWebHaptics } from '../platform';

export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

/** Makes the effects for a run, wired to the phone's vibration and the game's sound. */
export function feelMaker(
  liveFeel: FeelTuning,
  audio: GameAudio,
  /** Whether effects run calmer (the phone asks for it, or the player did). */
  calm: () => boolean,
  /** Whether the player wants vibration. */
  vibrate: () => boolean,
): () => Feel {
  const haptics = createWebHaptics(navigator);
  const palette = fruitChain.map((f) => Number.parseInt(f.color.slice(1), 16));
  return () =>
    createFeel({
      feel: liveFeel,
      effects: effectsTuning,
      seed: randomSeed(),
      palette,
      reducedMotion: calm(),
      sinks: {
        haptic: (p) => {
          if (vibrate()) haptics.pulse(p);
        },
        sound: (name, level, notes) => {
          audio.cue(name, level, notes);
        },
      },
    });
}
