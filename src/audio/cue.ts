import type { AudioTuning, SoundName } from '../content';

/** One sound to play: what the synth needs, decided from game events. */
export interface Cue {
  sound: SoundName;
  /** Seconds after the moment it is scheduled. */
  delay: number;
  /** 0 to 1, share of the sound's gain in the data. */
  level: number;
  /** Main pitch in Hz. */
  hz: number;
  /** 0 for the smallest fruit (or a light hit), 1 for the biggest. Shapes body and length. */
  size: number;
  /** Pitches in Hz for phrases, played in order. Empty for single sounds. */
  notes: readonly number[];
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Between two pitches on a log scale, so the middle sounds like the middle. */
export const lerpHz = (a: number, b: number, t: number) => a * (b / a) ** t;
export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const semitones = (hz: number, steps: number) => hz * 2 ** (steps / 12);

/** How long a cue sounds, in seconds. The synth stops its nodes here and the voice cap counts it. */
export function cueLength(cue: Cue, t: AudioTuning): number {
  const s = t.sounds;
  const phrase = (spacing: number) => spacing * Math.max(0, cue.notes.length - 1);
  switch (cue.sound) {
    case 'throw':
      return s.throw.duration;
    case 'release':
      return s.release.decay;
    case 'land':
    case 'impact': {
      const k = s[cue.sound];
      return lerp(k.attack, k.attackBig, cue.size) + lerp(k.decay, k.decayBig, cue.size);
    }
    case 'squish':
      return s.squish.duration;
    case 'merge':
      return s.merge.attack + lerp(s.merge.decay, s.merge.decayBig, cue.size);
    case 'reward':
      return phrase(s.reward.spacing) + s.reward.attack + s.reward.decay;
    case 'watermelon': {
      const w = s.watermelon;
      return Math.max(
        phrase(w.spacing) + w.attack + w.decay,
        w.padAttack + w.padRelease,
        w.subDecay,
      );
    }
    case 'danger':
      return s.danger.gap + s.danger.attack + s.danger.decay;
    case 'gameOver':
      return phrase(s.gameOver.spacing) + s.gameOver.attack + s.gameOver.lastDecay;
    case 'tap':
      return s.tap.decay;
    case 'tick':
      return s.tick.decay;
    case 'bubble':
      return s.bubble.attack + s.bubble.decay;
    case 'crateCrack':
    case 'crateBreak':
    case 'sandCrack':
    case 'sandBreak': {
      const k = s[cue.sound];
      return k.grains * k.spacing * 1.2 + Math.max(k.knockDecay, k.grainDecay) + 0.01;
    }
    case 'radish':
    case 'cabbage':
    case 'pea':
    case 'tomato':
    case 'potato':
    case 'onion': {
      const p = s[cue.sound];
      const body = p.attack + Math.max(p.decay, p.glide);
      const bells = cue.notes.length
        ? p.glide * 0.5 + phrase(p.spacing) + 0.004 + p.decay * 0.6
        : 0;
      return Math.max(body, bells);
    }
  }
}
