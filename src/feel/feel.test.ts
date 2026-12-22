import { describe, expect, it } from 'vitest';
import { effectsTuning, feelTuning, type EffectsTuning } from '../content';
import { createFeel, type Hit } from './index';
import { selectRecipe } from './select';

const DT = 1 / 60;

function make(o: { reduced?: boolean; effects?: EffectsTuning } = {}) {
  const haptics: number[][] = [];
  const sounds: string[] = [];
  const feel = createFeel({
    feel: feelTuning,
    effects: o.effects ?? effectsTuning,
    seed: 1,
    palette: [0x111111, 0x222222, 0x333333],
    reducedMotion: o.reduced ?? false,
    sinks: {
      haptic: (p) => haptics.push([...p]),
      sound: (name) => sounds.push(name),
    },
  });
  return { feel, haptics, sounds };
}

function run(feel: ReturnType<typeof make>['feel'], seconds: number) {
  for (let i = 0; i < seconds / DT; i++) feel.update(DT);
}

const merge = (tier: number, chain = 1): Hit => ({
  x: 0,
  y: 2,
  tier,
  chain,
  combo: chain,
  color: 0xff0000,
  radius: 0.5,
  points: 10,
  name: 'Peach',
});

/** The biggest of each effect over the first `seconds` of one merge. */
function peaks(tier: number, chain = 1, o: Parameters<typeof make>[0] = {}, seconds = 2.5) {
  const { feel, haptics } = make(o);
  feel.trigger('merge', merge(tier, chain));
  const m = {
    shake: 0,
    particles: feel.particles.count,
    zoom: 0,
    flash: 0,
    slow: 1,
    rings: 0,
    texts: 0,
  };
  for (let i = 0; i < seconds / DT; i++) {
    feel.update(DT);
    const c = feel.camera;
    m.shake = Math.max(m.shake, Math.abs(c.shake.x), Math.abs(c.shake.y));
    m.particles = Math.max(m.particles, feel.particles.count);
    m.zoom = Math.max(m.zoom, c.zoom.scale - 1);
    m.flash = Math.max(m.flash, c.flash.alpha);
    m.slow = Math.min(m.slow, feel.timeScale);
    m.rings = Math.max(m.rings, feel.rings.count);
    m.texts = Math.max(m.texts, feel.texts.filter((t) => t.active).length);
  }
  return { ...m, haptics };
}

describe('recipe selection', () => {
  const pick = (
    event: 'merge' | 'land' | 'impact' | 'comboEnd',
    tier = 0,
    strength = 0,
    combo = 0,
  ) => selectRecipe(effectsTuning.rules, { event, tier, strength, combo });

  it('ladders merges by the tier of the fruit made', () => {
    expect(pick('merge', 1)).toBe('mergeSmall');
    expect(pick('merge', 4)).toBe('mergeSmall');
    expect(pick('merge', 5)).toBe('mergeMid');
    expect(pick('merge', 8)).toBe('mergeTop');
    expect(pick('merge', 9)).toBe('mergeTop');
    expect(pick('merge', 10)).toBe('mergeWatermelon');
  });

  it('does nothing for impacts and soft landings, a dust puff only for hard ones', () => {
    expect(pick('impact', 3, 30)).toBeNull();
    expect(pick('land', 3, 2)).toBeNull();
    expect(pick('land', 3, 20)).toBe('landHard');
  });

  it('finishes a chain only when it was long enough', () => {
    expect(pick('comboEnd', 0, 0, 2)).toBeNull();
    expect(pick('comboEnd', 0, 0, 3)).toBe('comboEnd');
  });
});

describe('effect ladder', () => {
  it('keeps small merges calm: no shake, slow motion, flash or zoom', () => {
    for (let tier = 1; tier <= 4; tier++) {
      const p = peaks(tier);
      expect(p.shake).toBe(0);
      expect(p.slow).toBe(1);
      expect(p.flash).toBe(0);
      expect(p.zoom).toBe(0);
      expect(p.particles).toBeGreaterThan(0);
      expect(p.texts).toBe(1);
    }
  });

  it('grows from small to mid to top to watermelon', () => {
    const small = peaks(2);
    const mid = peaks(6);
    const top = peaks(8);
    const melon = peaks(10);
    expect(mid.particles).toBeGreaterThan(small.particles);
    expect(mid.zoom).toBeGreaterThan(0);
    expect(mid.shake).toBe(0);
    expect(top.particles).toBeGreaterThan(mid.particles);
    expect(top.shake).toBeGreaterThan(0);
    expect(top.slow).toBeLessThan(1);
    expect(melon.particles).toBeGreaterThan(top.particles);
    expect(melon.slow).toBeLessThan(top.slow);
    expect(melon.zoom).toBeGreaterThan(top.zoom);
    expect(melon.flash).toBeGreaterThan(top.flash);
    expect(melon.haptics.length).toBeGreaterThan(top.haptics.length);
  });

  it('plays the watermelon as a sequence, then goes calm again', () => {
    const { feel } = make();
    feel.trigger('merge', merge(10));
    const early = feel.particles.count;
    run(feel, 1.05);
    expect(feel.particles.count).toBeGreaterThan(early / 2);
    run(feel, 4);
    expect(feel.particles.count).toBe(0);
    expect(feel.rings.count).toBe(0);
    expect(feel.stats.pending).toBe(0);
    expect(feel.timeScale).toBe(1);
    expect(feel.camera.zoom.scale).toBeCloseTo(1, 6);
    expect(feel.camera.shake.x).toBeCloseTo(0, 6);
  });

  it('shakes harder for a longer chain, never past the limit', () => {
    expect(peaks(8, 4).shake).toBeGreaterThan(peaks(8, 1).shake);
    const { feel } = make();
    for (let i = 0; i < 30; i++) feel.trigger('merge', merge(10, 9));
    let m = 0;
    for (let i = 0; i < 30; i++) {
      feel.update(DT);
      m = Math.max(m, Math.abs(feel.camera.shake.x));
    }
    expect(m).toBeLessThanOrEqual(feelTuning.shake.max + 1e-9);
  });

  it('shows the score and the fruit name in the texts', () => {
    const { feel } = make();
    feel.trigger('merge', merge(8));
    run(feel, 0.3);
    const words = feel.texts.filter((t) => t.active).map((t) => t.text);
    expect(words).toEqual(expect.arrayContaining(['Peach!', '+10']));
  });

  it('gives game over a gentle settle with a little shake', () => {
    const { feel } = make();
    feel.trigger('gameOver', { x: 0, y: 0 });
    let m = 0;
    for (let i = 0; i < 12; i++) {
      feel.update(DT);
      m = Math.max(m, Math.abs(feel.camera.shake.x), Math.abs(feel.camera.shake.y));
    }
    expect(m).toBeGreaterThan(0);
    expect(m).toBeLessThan(0.1);
  });
});

describe('combo', () => {
  it('counts a cascade, pulses on each step and boosts the effects', () => {
    const { feel } = make();
    feel.trigger('merge', merge(2, 1));
    expect(feel.combo.count).toBe(1);
    feel.trigger('merge', merge(3, 2));
    feel.trigger('merge', merge(4, 3));
    expect(feel.combo.count).toBe(3);
    expect(feel.combo.pulse).toBe(1);
    run(feel, 0.2);
    expect(feel.combo.shown).toBeGreaterThan(0.5);
    expect(peaks(3, 5).particles).toBeGreaterThan(peaks(3, 1).particles);
  });

  it('ends after a quiet spell with a finish, and resets', () => {
    const { feel, sounds } = make();
    for (let c = 1; c <= 4; c++) feel.trigger('merge', merge(2, c));
    run(feel, effectsTuning.combo.endSeconds + 0.1);
    expect(feel.combo.count).toBe(0);
    expect(sounds).toContain('reward');
    // The counter was the combo's one sticker: no second one as it ends.
    expect(feel.texts.some((t) => t.active)).toBe(false);
    run(feel, 1);
    expect(feel.combo.shown).toBeLessThan(0.01);
  });

  it('never has more than two labels: the merge number with its multiplier, one sticker', () => {
    const { feel } = make();
    const words = () => feel.texts.filter((t) => t.active).map((t) => t.text);
    const stickers = () => (feel.combo.count >= effectsTuning.combo.show ? 1 : 0);
    // Big merges, the ones that name their fruit.
    for (let c = 1; c <= 5; c++) {
      feel.trigger('merge', merge(8, c));
      for (let i = 0; i < 20; i++) {
        feel.update(DT);
        expect(words().length + stickers()).toBeLessThanOrEqual(2);
      }
      if (c > 1) expect(words()).toEqual([`x${String(c)}\n+10`]);
    }
  });

  it('has no finish for a single merge', () => {
    const { feel, sounds } = make();
    feel.trigger('merge', merge(2, 1));
    run(feel, 2);
    expect(sounds).toEqual([]);
  });
});

describe('strength controls', () => {
  it('scales everything by the overall intensity; zero turns it all off', () => {
    const { feel, haptics } = make();
    feel.setLevel('intensity', 0);
    feel.trigger('merge', merge(10));
    run(feel, 2.5);
    expect(feel.stats.particles).toBe(0);
    expect(haptics).toEqual([]);
    expect(feel.texts.some((t) => t.active)).toBe(false);
    expect(feel.timeScale).toBe(1);
  });

  it('scales shake with its slider', () => {
    const peak = (v: number) => {
      const { feel } = make();
      feel.setLevel('shake', v);
      feel.trigger('merge', merge(9));
      let m = 0;
      for (let i = 0; i < 12; i++) {
        feel.update(DT);
        m = Math.max(m, Math.abs(feel.camera.shake.x), Math.abs(feel.camera.shake.y));
      }
      return m;
    };
    expect(peak(2)).toBeCloseTo(peak(1) * 2, 6);
    expect(peak(0)).toBe(0);
  });

  it('scales vibration on-times but keeps the pauses', () => {
    const { feel, haptics } = make();
    feel.setLevel('haptic', 0.5);
    feel.trigger('merge', merge(8));
    const strong = effectsTuning.haptics.strong ?? [];
    expect(haptics[0]).toEqual(strong.map((ms, i) => (i % 2 ? ms : Math.round(ms / 2))));
  });

  it('uses the calmer preset for reduced motion: no shake, slow motion or zoom, fewer particles', () => {
    const calm = peaks(10, 1, { reduced: true });
    const full = peaks(10);
    expect(calm.shake).toBe(0);
    expect(calm.slow).toBe(1);
    expect(calm.zoom).toBe(0);
    expect(calm.flash).toBeLessThan(full.flash);
    expect(calm.particles).toBeLessThan(full.particles);
    expect(calm.haptics.length).toBeGreaterThan(0);
  });
});

describe('budget', () => {
  it('never holds more particles than the cap', () => {
    const { feel } = make();
    for (let i = 0; i < 200; i++) feel.trigger('merge', merge(10));
    expect(feel.particles.count).toBeLessThanOrEqual(effectsTuning.maxParticles);
  });

  it('cuts particles when frames run over budget, and recovers', () => {
    const { feel } = make();
    const slow = (effectsTuning.budget.frameMs * 2) / 1000;
    for (let i = 0; i < 300; i++) feel.update(DT, slow);
    expect(feel.stats.quality).toBeCloseTo(effectsTuning.budget.minQuality, 3);
    const before = feel.particles.count;
    feel.trigger('merge', merge(8));
    const cut = feel.particles.count - before;
    for (let i = 0; i < 60 * 30; i++) feel.update(DT, DT / 2);
    expect(feel.stats.quality).toBe(1);
    const again = feel.particles.count;
    feel.trigger('merge', merge(8));
    expect(feel.particles.count - again).toBeGreaterThan(cut);
  });
});

describe('danger and score', () => {
  it('fades a soft vignette in near the line and out again', () => {
    const { feel } = make();
    feel.setDanger(1);
    run(feel, 2);
    expect(feel.camera.vignette).toBeGreaterThan(0);
    expect(feel.camera.vignette).toBeLessThanOrEqual(effectsTuning.danger.alpha);
    feel.setDanger(0);
    run(feel, 4);
    expect(feel.camera.vignette).toBe(0);
  });

  it('rolls the score up in a few frames and lands exactly on it', () => {
    const { feel } = make();
    feel.score.set(1234);
    feel.update(DT);
    expect(feel.score.value).toBeGreaterThan(0);
    expect(feel.score.value).toBeLessThan(1234);
    run(feel, feelTuning.roller.catchUpSeconds + 0.5);
    expect(feel.score.value).toBe(1234);
  });
});

describe('power-up recipes', () => {
  const recipeOf = (event: 'radish' | 'cabbage' | 'pea' | 'tomato' | 'potato' | 'onion') => {
    const name = selectRecipe(effectsTuning.rules, { event, tier: 0, strength: 0, combo: 0 });
    return (name ? effectsTuning.recipes[name] : undefined) ?? [];
  };
  it('every vegetable has a recipe with its own sound and a haptic', () => {
    for (const id of ['radish', 'cabbage', 'pea', 'tomato', 'potato', 'onion'] as const) {
      const steps = recipeOf(id);
      expect(steps.some((s) => s.type === 'sound' && s.sound === id)).toBe(true);
      expect(steps.some((s) => s.type === 'haptic')).toBe(true);
    }
  });
  it('the bomb is a special moment (shake, slow motion); the pea pop stays small', () => {
    const types = (id: 'radish' | 'pea') => recipeOf(id).map((s) => s.type);
    expect(types('radish')).toEqual(expect.arrayContaining(['shake', 'slowmo', 'flash']));
    expect(types('pea')).not.toContain('shake');
    expect(types('pea')).not.toContain('slowmo');
  });
});

function popMake() {
  const sounds: string[] = [];
  const feel = createFeel({
    feel: feelTuning,
    effects: effectsTuning,
    seed: 1,
    palette: [0x111111],
    reducedMotion: false,
    sinks: { haptic: () => undefined, sound: (n) => sounds.push(n) },
  });
  return { feel, sounds };
}

describe('level finish recipes', () => {
  it('confetti covers the whole width in the given colours and stays under the particle cap', () => {
    const { feel } = make();
    const colors = [0xabcdef, 0x123456];
    feel.trigger('confetti', { x: 0, y: 10, radius: 4, colors });
    run(feel, 0.5);
    const p = feel.particles;
    expect(p.count).toBeGreaterThan(40);
    expect(p.count).toBeLessThanOrEqual(effectsTuning.maxParticles);
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < p.count; i++) {
      lo = Math.min(lo, p.x[i] ?? 0);
      hi = Math.max(hi, p.x[i] ?? 0);
      expect(colors).toContain(p.color[i]);
    }
    expect(lo).toBeLessThan(-2.5);
    expect(hi).toBeGreaterThan(2.5);
  });

  it('a bigger fruit pops bigger: more juice, more sounds', () => {
    const pop = (tier: number) => {
      const { feel, sounds } = popMake();
      feel.trigger('winPop', { x: 0, y: 1, tier, radius: 1 });
      feel.update(1 / 60);
      return { juice: feel.particles.count, sounds: sounds.length };
    };
    const [small, mid, big] = [pop(1), pop(5), pop(9)];
    expect(mid.juice).toBeGreaterThan(small.juice);
    expect(big.juice).toBeGreaterThan(mid.juice);
    expect(big.sounds).toBeGreaterThan(small.sounds);
  });

  it('a chain of pops climbs in pitch', () => {
    const notes: number[][] = [];
    const feel = createFeel({
      feel: feelTuning,
      effects: effectsTuning,
      seed: 1,
      palette: [0x111111],
      reducedMotion: false,
      sinks: { haptic: () => undefined, sound: (_n, _l, ns) => notes.push([...ns]) },
    });
    feel.trigger('winPop', { x: 0, y: 1, chain: 0 });
    feel.trigger('winPop', { x: 0, y: 1, chain: 3 });
    expect(notes).toHaveLength(2);
    expect(notes[1]?.[0] ?? 0).toBeGreaterThan(notes[0]?.[0] ?? 0);
  });
});
