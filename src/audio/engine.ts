import type { AudioTuning, SoundName } from '../content';
import { createRng } from '../rng';
import type { SimEvent } from '../sim';
import { buildBus, type Bus } from './bus';
import { isFamily, levelTable, type FamilyName } from './families';
import type { Cue } from './cue';
import { createMixer } from './mix';
import { renderCue, type Studio } from './synth';
import { noiseBuffer } from './tones';

/** Seconds for the master level to glide on mute, so ringing tails fade instead of cutting. */
const MUTE_GLIDE = 0.03;

export interface GameAudio {
  /** Starts or resumes sound. Call it from a tap or key handler: browsers refuse audio otherwise. */
  unlock(): void;
  /** This frame's sim events and the jar's danger level (0 to 1). */
  frame(events: readonly SimEvent[], danger: number): void;
  /** A fruit was released at this speed (world units per second). 0 = plain drop. */
  thrown(speed: number): void;
  ui(): void;
  /** One step of the rolling score. */
  tick(): void;
  /** A sound an effect recipe asks for. Notes are semitones from the merge root. */
  cue(sound: SoundName, level: number, notes: readonly number[]): void;
  setMuted(muted: boolean): void;
  muted(): boolean;
  /** New run. */
  reset(): void;
  /** Master volume multiplier (1 = the data's level). Applies at once. */
  setVolume(v: number): void;
  /** Level multiplier for one sound family, or 'master'. Unknown names are ignored. */
  setLevel(target: string, v: number): void;
  /** Where background music connects once sound has started; null before the first tap. */
  musicInput(): AudioNode | null;
}

/** Sound for the game: one AudioContext, made on the first tap, everything synthesised. */
export function createAudio(tuning: AudioTuning, chainLength: number, muted: boolean): GameAudio {
  const rng = createRng(crypto.getRandomValues(new Uint32Array(1))[0] ?? 1);
  const mixer = createMixer(tuning, chainLength, () => rng.next());
  let ctx: AudioContext | null = null;
  let bus: Bus | null = null;
  let studio: Studio | null = null;
  let userMuted = muted;
  let volume = 1;
  const family: Partial<Record<FamilyName, number>> = {};
  let scale = levelTable(family);
  const masterGain = () => (userMuted ? 0 : tuning.master.volume * volume);

  /** The mixer stays silent (but keeps following the game) until sound can really play. */
  const sync = () => {
    mixer.setMuted(userMuted || ctx?.state !== 'running');
  };
  const now = () => ctx?.currentTime ?? 0;
  const play = (cues: readonly (Cue | null)[]) => {
    if (!studio || !ctx) return;
    const at = ctx.currentTime + tuning.voices.lookahead;
    for (const c of cues) {
      if (!c) continue;
      const k = scale.get(c.sound) ?? 1;
      if (k > 0) renderCue(studio, k === 1 ? c : { ...c, level: c.level * k }, at);
    }
  };

  return {
    unlock() {
      if (!ctx) {
        try {
          ctx = new AudioContext({ latencyHint: 'interactive' });
        } catch {
          // No Web Audio here (old browser, locked-down frame). The game runs silent.
          return;
        }
        bus = buildBus(ctx, tuning.master);
        bus.master.gain.value = masterGain();
        studio = { ctx, out: bus.sfx, noise: noiseBuffer(ctx), tuning };
        ctx.addEventListener('statechange', sync);
      }
      if (ctx.state !== 'running') {
        ctx.resume().then(sync, () => {
          // Refused outside a user gesture. The next tap tries again; until then, silence.
        });
      }
    },
    frame(events, danger) {
      play(mixer.frame(events, now(), danger));
    },
    thrown(speed) {
      play([mixer.throw(speed, now())]);
    },
    ui() {
      play([mixer.ui(now())]);
    },
    tick() {
      play([mixer.tick(now())]);
    },
    cue(sound, level, notes) {
      play([mixer.named(sound, level, notes, now())]);
    },
    setMuted(m) {
      userMuted = m;
      sync();
      if (ctx && bus) bus.master.gain.setTargetAtTime(masterGain(), ctx.currentTime, MUTE_GLIDE);
    },
    setVolume(v) {
      volume = Math.max(0, v);
      if (ctx && bus) bus.master.gain.setTargetAtTime(masterGain(), ctx.currentTime, MUTE_GLIDE);
    },
    setLevel(target, v) {
      if (target === 'master') this.setVolume(v);
      else if (isFamily(target)) {
        family[target] = Math.max(0, v);
        scale = levelTable(family);
      }
    },
    muted: () => userMuted,
    reset: () => {
      mixer.reset();
    },
    musicInput: () => bus?.music ?? null,
  };
}
