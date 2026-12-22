import type { EffectsTuning, FeelTuning } from '../content';

/** What the whole view does this frame: shake, zoom, flash, danger vignette and the speed of time. */
export interface CameraView {
  /** World-space offset. */
  readonly shake: { x: number; y: number };
  /** 1 = normal. Centred on (x, y) in world units. */
  readonly zoom: { scale: number; x: number; y: number };
  readonly flash: { alpha: number; color: number };
  /** 0 to 1 opacity of the danger vignette. */
  vignette: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Quick rise over the first 15%, slow ease back. */
function punch(t: number) {
  if (t >= 1) return 0;
  return t < 0.15 ? t / 0.15 : (1 - (t - 0.15) / 0.85) ** 2;
}

/** View-wide effects. Real time drives them; timeScale is what the rest of the game should run at. */
export function createCamera(shakeT: FeelTuning['shake'], dangerT: EffectsTuning['danger']) {
  const view: CameraView = {
    shake: { x: 0, y: 0 },
    zoom: { scale: 1, x: 0, y: 0 },
    flash: { alpha: 0, color: 0xffffff },
    vignette: 0,
  };
  let trauma = 0;
  let clock = 0;
  let zoomAmount = 0;
  let zoomAge = 0;
  let zoomLife = 1;
  let flashAlpha = 0;
  let flashAge = 0;
  let flashLife = 1;
  let slowScale = 1;
  let slowHold = 0;
  let slowEase = 0;
  let slowAge = 0;
  let timeScale = 1;
  let danger = 0;
  let dangerShown = 0;

  return {
    view,
    get timeScale() {
      return timeScale;
    },
    shake(amount: number) {
      trauma = Math.min(shakeT.max, trauma + Math.max(0, amount));
    },
    zoom(amount: number, life: number, x: number, y: number) {
      // A smaller punch does not cut a bigger one short.
      if (Math.abs(amount) < Math.abs(zoomAmount * punch(zoomAge / zoomLife))) return;
      zoomAmount = amount;
      zoomAge = 0;
      zoomLife = Math.max(0.01, life);
      view.zoom.x = x;
      view.zoom.y = y;
    },
    flash(alpha: number, life: number, color: number) {
      if (alpha < view.flash.alpha) return;
      flashAlpha = Math.min(1, alpha);
      flashAge = 0;
      flashLife = Math.max(0.01, life);
      view.flash.color = color;
    },
    slowmo(scale: number, hold: number, ease: number) {
      const s = Math.min(1, Math.max(0.05, scale));
      if (s >= timeScale) return;
      slowScale = s;
      slowHold = hold;
      slowEase = Math.max(0.01, ease);
      slowAge = 0;
    },
    /** Danger level 0 to 1 from the sim; pulse false holds the vignette still (reduced motion). */
    danger(level: number) {
      danger = Math.min(1, Math.max(0, level));
    },
    update(dt: number, pulse: boolean) {
      clock += dt;
      trauma *= Math.exp(-shakeT.decayPerSecond * dt);
      if (trauma < 0.0005) trauma = 0;
      const w = clock * shakeT.frequency;
      view.shake.x = trauma * Math.sin(w);
      view.shake.y = trauma * Math.sin(w * 1.31 + 1.7);

      zoomAge += dt;
      view.zoom.scale = 1 + zoomAmount * punch(zoomAge / zoomLife);

      flashAge += dt;
      const ft = Math.min(1, flashAge / flashLife);
      view.flash.alpha = flashAlpha * (1 - ft) * (1 - ft);

      slowAge += dt;
      if (slowScale < 1) {
        const e = (slowAge - slowHold) / slowEase;
        timeScale = e <= 0 ? slowScale : e >= 1 ? 1 : slowScale + (1 - slowScale) * smooth(e);
        if (e >= 1) slowScale = 1;
      } else timeScale = 1;

      dangerShown += (danger - dangerShown) * Math.min(1, dt / dangerT.fadeSeconds);
      const wave = pulse
        ? 1 - dangerT.pulseDepth * 0.5 * (1 + Math.sin(clock * Math.PI * 2 * dangerT.pulseHz))
        : 1 - dangerT.pulseDepth * 0.5;
      view.vignette = dangerShown < 0.001 ? 0 : dangerShown * dangerT.alpha * wave;
    },
  };
}

export type Camera = ReturnType<typeof createCamera>;
