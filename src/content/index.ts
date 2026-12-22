import generatorJson from '../../data/levels/generator.json';
import chainJson from '../../data/fruits/chain.json';
import endlessJson from '../../data/tuning/endless.json';
import endlessRunJson from '../../data/tuning/endless-run.json';
import { parseEndless } from './endless';
import feelJson from '../../data/feel/feel.json';
import audioJson from '../../data/audio/audio.json';
import effectsJson from '../../data/feel/effects.json';
import launchJson from '../../data/config/launch.json';
import powerupsJson from '../../data/powerups/powerups.json';
import { parseAudio } from './audio';
import { parseLaunch } from './launch';
import { parseEffects } from './effects';
import { applyCanonical, panelSchema, powerSettings } from '../settings';
import { parseChain, parseFeel, parseTuning } from './validate';

export { BLOCK_SKINS, type BlockSkin } from './blocks';
export type { FeelTuning, FruitDef, Tuning } from './types';
export {
  EFFECT_FAMILIES,
  parseEffects,
  type EffectColor,
  type BlockEvent,
  type EffectEvent,
  type EffectFamily,
  type EffectRule,
  type EffectStep,
  type EffectsTuning,
  type FinishTiming,
} from './effects';
export {
  parseAudio,
  SOUND_NAMES,
  type AudioTuning,
  type SoundName,
  type SoundTuning,
  type TopFruit,
} from './audio';
export { parseLaunch, type Launch, type StatsConfig } from './launch';
export { fail, isRecord, num, parseChain, parseFeel, parseTuning, rec } from './validate';

/** The 11-fruit chain, smallest first. Index in this list is the fruit's tier. */
export const fruitChain = parseChain(chainJson);
export { parseEndless, type EndlessRules } from './endless';
/** Endless mode's own rules: jar width, fruit mix by board clears, the first-watermelon reward. */
export const endlessRules = parseEndless(endlessRunJson, fruitChain.length);
/** The sim numbers in the data's own units. The panel's Game sliders scale these; nothing plays on them directly. */
export const baseTuning = parseTuning(endlessJson, 'data/tuning/endless.json');
export const feelTuning = parseFeel(feelJson);
/**
 * The canonical sim configuration: the shipped physics feel (data/tuning/canonical.json applied to
 * the base numbers). Endless mode starts from it, every level run, the generator and the bot use it.
 */
export const canonicalTuning = parseTuning(
  applyCanonical(panelSchema, 'sim', baseTuning),
  'data/tuning/canonical.json',
);
/** Endless mode plays on the canonical tuning by default (the panel can move it there). */
export const endlessTuning = canonicalTuning;
/** The throw numbers at the canonical throw strength: what turns a flick into a launch velocity. */
export const canonicalThrow = applyCanonical(panelSchema, 'feel', feelTuning).throw;
/** The Power-ups values levels use: the canonical ones (data/tuning/canonical.json). */
export const canonicalPower = powerSettings(panelSchema);
/** Fingerprint of everything the bot verified levels against: the canonical sim, throw and power-up numbers. */
export const tuningHash = hashOf({
  sim: canonicalTuning,
  power: { settings: canonicalPower, data: powerupsJson },
  throw: { gain: canonicalThrow.gain, minSpeed: canonicalThrow.minSpeed },
  // Level score multipliers change what every score target means.
  scoreCurves: (generatorJson as { scoreCurves: unknown }).scoreCurves,
});

function hashOf(v: unknown): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(v)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}
/** The launch settings: support link, feedback link, statistics target (data/config/launch.json). */
export const launch = parseLaunch(launchJson);
export const audioTuning = parseAudio(audioJson, fruitChain.length);
export const effectsTuning = parseEffects(effectsJson);
