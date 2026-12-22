import type { EffectEvent, EffectFamily, EffectsTuning, FeelTuning } from '../content';
import { createRng } from '../rng';
import { createCamera, type CameraView } from './camera';
import { createCombo } from './combo';
import { createLevels } from './levels';
import { createMarks, type RingField, type TextMark } from './marks';
import { createParticles, type ParticleField } from './particles';
import { createPlayer, type FeelSinks, type Hit } from './player';
import { createRoller } from './roller';
import { selectRecipe } from './select';

export interface FeelOptions {
  feel: FeelTuning;
  effects: EffectsTuning;
  seed: number;
  /** Fruit chain colours, for multi-coloured bursts. */
  palette: readonly number[];
  reducedMotion: boolean;
  sinks: FeelSinks;
}

export interface ComboView {
  readonly count: number;
  readonly pulse: number;
  readonly shown: number;
}

export interface Feel {
  /** Something happened: the data's rules pick the recipe (or none) and it plays. */
  trigger(event: EffectEvent, hit: Hit): void;
  /** Jar danger, 0 to 1, every frame. */
  setDanger(level: number): void;
  /** dt: real seconds since the last frame. frameSeconds: how long that frame took, for the budget. */
  update(dt: number, frameSeconds?: number): void;
  /** Speed the game should run at this frame (slow motion), 1 = normal. Presentation only. */
  readonly timeScale: number;
  /** Strength of one effect family, or the overall intensity (1 = the data's). */
  setLevel(target: EffectFamily | 'intensity', v: number): void;
  reducedMotion: boolean;
  readonly camera: CameraView;
  readonly particles: ParticleField;
  readonly rings: RingField;
  readonly texts: readonly TextMark[];
  readonly combo: ComboView;
  /** Score that rolls up to the real one. */
  readonly score: ReturnType<typeof createRoller>;
  readonly stats: {
    readonly particles: number;
    readonly quality: number;
    readonly pending: number;
  };
}

/**
 * The one place that turns game events into effects. Recipes and their strengths come from
 * data/feel/effects.json. Feel only reads what it is given and writes to its own views and sinks:
 * it never touches the sim.
 */
export function createFeel(o: FeelOptions): Feel {
  const t = o.effects;
  const levels = createLevels(t, o.reducedMotion);
  const particles = createParticles(createRng(o.seed), t.maxParticles);
  const camera = createCamera(o.feel.shake, t.danger);
  const marks = createMarks();
  const combo = createCombo(t.combo);
  const score = createRoller(o.feel.roller.catchUpSeconds);
  const player = createPlayer({
    t,
    levels,
    camera,
    marks,
    particles,
    sinks: o.sinks,
    palette: o.palette,
  });

  function trigger(event: EffectEvent, hit: Hit) {
    if (event === 'merge') {
      combo.merge(hit.combo ?? 1, hit.x, hit.y);
      // The counter is the combo's sticker: a fruit's name gives way to it.
      if (combo.count >= t.combo.show) marks.drop('name');
    }
    const name = selectRecipe(t.rules, {
      event,
      tier: hit.tier ?? 0,
      strength: hit.strength ?? 0,
      combo: hit.combo ?? 0,
    });
    if (name) player.play(name, hit, event === 'merge' ? combo.boost : 1);
  }

  return {
    trigger,
    setDanger(level) {
      camera.danger(level);
    },
    update(dt, frameSeconds = dt) {
      levels.frame(dt, frameSeconds);
      player.update(dt);
      camera.update(dt, !levels.reducedMotion);
      const ended = combo.update(dt);
      if (ended > 0) trigger('comboEnd', { x: combo.at.x, y: combo.at.y, combo: ended });
      // Slow motion slows what flies about too; the camera and the recipe clock stay on real time.
      const gameDt = dt * camera.timeScale;
      particles.update(gameDt);
      marks.update(gameDt);
      score.update(dt);
    },
    get timeScale() {
      return camera.timeScale;
    },
    setLevel(target, v) {
      levels.set(target, v);
    },
    get reducedMotion() {
      return levels.reducedMotion;
    },
    set reducedMotion(v) {
      levels.reducedMotion = v;
    },
    camera: camera.view,
    particles: particles.field,
    rings: marks.rings,
    texts: marks.texts,
    combo,
    score,
    stats: {
      get particles() {
        return particles.field.count;
      },
      get quality() {
        return levels.quality;
      },
      get pending() {
        return player.pending();
      },
    },
  };
}
