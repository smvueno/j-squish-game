import { applyPaths, powerSettings, type Settings, type SliderDef } from '../settings';
import {
  effectsTuning,
  EFFECT_FAMILIES,
  type EffectFamily,
  type FeelTuning,
  type FinishTiming,
  type Tuning,
} from '../content';
import type { GameAudio } from '../audio';
import type { Feel } from '../feel';
import type { PowerSettings } from '../powerups';
import type { Follower } from './follow';

export interface TuneTargets {
  /** The feel numbers every module reads. Changed in place, so readers see new values at once. */
  liveFeel: FeelTuning;
  /** The level finish's timing, changed in place too; the show reads it when it starts. */
  liveFinish: FinishTiming;
  feel(): Feel;
  follower: Follower;
  audio: GameAudio;
  /** A view switch from the panel (bind kind "view"), such as the aim line (1 = on), or a number the game reads, such as the radish shake. */
  setView(target: string, value: number): void;
}

export interface Tuner {
  /** The sim's tuning for a new run, with the Game section's values applied. */
  simTuning(): Tuning;
  /** The Power-ups values in force now: the panel's in endless, the canonical ones in a level. Read at each use. */
  powerSettings(): PowerSettings;
  /** In a level the physics values are the canonical ones, whatever the panel says; endless uses the panel. */
  setLocked(on: boolean): void;
  /** Pushes every value to the game, for the start and after a new run rebuilds something. */
  applyAll(): void;
}

/**
 * Connects the tuning panel's values to the game. Feel, trail, sound and the throw spring change at
 * once. Values that are sim inputs (bind kind "sim") only go into the tuning handed to a new run;
 * the power-up numbers (kind "power") are read when a power-up is used.
 */
export function createTuner(
  settings: Settings,
  baseFeel: FeelTuning,
  baseSim: Tuning,
  t: TuneTargets,
): Tuner {
  const sliders = new Map<string, SliderDef>();
  for (const s of settings.schema.sections) for (const d of s.sliders) sliders.set(d.id, d);

  let locked = false;
  /** The value in force: a canonical slider is fixed while a level is played. */
  const valueOf = (d: SliderDef) => (locked && d.canonical ? d.default : settings.get(d.id));

  function apply(d: SliderDef) {
    const v = valueOf(d);
    const b = d.bind;
    switch (b.kind) {
      case 'feel':
        applyPaths(t.liveFeel, baseFeel, b.paths, b.mode, v);
        break;
      case 'finish':
        applyPaths(t.liveFinish, effectsTuning.finish, b.paths, b.mode, v);
        break;
      case 'follow':
        t.follower.tune(baseFeel.throw.followStiffness / (v * v), baseFeel.throw.followDamping / v);
        break;
      case 'effects':
        if (b.target !== 'intensity' && !(EFFECT_FAMILIES as readonly string[]).includes(b.target))
          throw new Error(`panel.json: ${d.id} binds unknown effect family ${b.target}`);
        t.feel().setLevel(b.target as EffectFamily | 'intensity', v);
        break;
      case 'audio':
        t.audio.setLevel(b.target, v);
        break;
      case 'view':
        t.setView(b.target, v);
        break;
      case 'sim':
      case 'power':
        break;
    }
  }

  settings.onChange((ids) => {
    for (const id of ids) {
      const d = sliders.get(id);
      if (d) apply(d);
    }
  });

  return {
    simTuning() {
      const out = structuredClone(baseSim);
      for (const d of sliders.values())
        if (d.bind.kind === 'sim') applyPaths(out, baseSim, d.bind.paths, d.bind.mode, valueOf(d));
      return out;
    },
    powerSettings: () =>
      powerSettings(settings.schema, (id) => {
        const d = sliders.get(id);
        return d ? valueOf(d) : Number.NaN;
      }),
    setLocked(on) {
      locked = on;
      for (const d of sliders.values()) if (d.canonical) apply(d);
    },
    applyAll() {
      for (const d of sliders.values()) apply(d);
    },
  };
}
