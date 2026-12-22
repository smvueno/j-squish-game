import { EFFECT_FAMILIES, type EffectFamily, type EffectsTuning } from '../content';

export interface Levels {
  /** Strength of one family: overall intensity x its slider x the reduced-motion preset. */
  of(family: EffectFamily): number;
  /** 1 = the data's strength. Negative values count as 0. */
  set(target: EffectFamily | 'intensity', v: number): void;
  reducedMotion: boolean;
  /** 0 to 1: drops when frames run over budget, scales particle counts. */
  readonly quality: number;
  /** Real seconds since the last frame and how long that frame took. */
  frame(dt: number, frameSeconds: number): void;
}

/** Every effect's strength in one place, so sliders, reduced motion and slow phones all scale the same numbers. */
export function createLevels(t: EffectsTuning, reducedMotion: boolean): Levels {
  let intensity = 1;
  const slider = {} as Record<EffectFamily, number>;
  for (const f of EFFECT_FAMILIES) slider[f] = 1;
  let quality = 1;
  let slowFrames = 0;
  const b = t.budget;
  return {
    reducedMotion,
    of(family) {
      return intensity * slider[family] * (this.reducedMotion ? t.reducedMotion[family] : 1);
    },
    set(target, v) {
      const x = Math.max(0, v);
      if (target === 'intensity') intensity = x;
      else slider[target] = x;
    },
    get quality() {
      return quality;
    },
    frame(dt, frameSeconds) {
      // Smoothed, so one slow frame (a tab switch, a texture upload) does not cut the effects.
      slowFrames += (frameSeconds - slowFrames) * Math.min(1, dt * 4);
      const over = slowFrames * 1000 > b.frameMs;
      quality += (over ? -b.dropPerSecond : b.risePerSecond) * dt;
      quality = Math.min(1, Math.max(b.minQuality, quality));
    },
  };
}
