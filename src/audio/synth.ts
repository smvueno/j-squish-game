import type { AudioTuning } from '../content';
import { lerp, lerpHz, semitones, type Cue } from './cue';
import { noise, tone } from './tones';

/** What a recipe draws on: the context, where to send sound, the shared noise and the tuning. */
export interface Studio {
  ctx: BaseAudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  tuning: AudioTuning;
}

type Recipe = (st: Studio, c: Cue, at: number, peak: number) => void;

/** Wooden or glassy tap for small fruit, warm thump for big ones. Land and impact share it. */
const knock: Recipe = (st, c, at, peak) => {
  const k = st.tuning.sounds[c.sound === 'impact' ? 'impact' : 'land'];
  const attack = lerp(k.attack, k.attackBig, c.size);
  const decay = lerp(k.decay, k.decayBig, c.size);
  tone(st.ctx, st.out, c.hz, { at, peak, attack, decay }, { from: c.hz * k.bend, time: 0.02 });
  tone(st.ctx, st.out, c.hz * k.partialRatio, {
    at,
    peak: peak * k.partialGain,
    attack,
    decay: decay * 0.4,
  });
  // Softer hits are darker: the click filter closes with the level.
  const clickHz = lerpHz(k.clickHz, k.clickHzBig, c.size) * lerp(0.5, 1, c.level);
  noise(
    st.ctx,
    st.out,
    st.noise,
    { type: 'lowpass', from: clickHz, to: clickHz * 0.5, q: 0.7 },
    { at, peak: peak * k.clickGain, attack: 0.001, decay: 0.012 },
  );
};

/** Gummy squish: a resonant filter sliding down over soft noise, with a bending body tone. */
const squish: Recipe = (st, c, at, peak) => {
  const q = st.tuning.sounds.squish;
  const shrink = lerp(1, 0.5, c.size);
  const shape = { at, peak, attack: q.attack, decay: q.duration - q.attack };
  noise(
    st.ctx,
    st.out,
    st.noise,
    { type: 'bandpass', from: q.fromHz * shrink, to: q.toHz * shrink, q: q.q },
    shape,
  );
  tone(
    st.ctx,
    st.out,
    c.hz * 0.6,
    { ...shape, peak: peak * q.bodyGain },
    { from: c.hz, time: q.duration * 0.7 },
  );
};

/** Soft round pop: a sine that drops a little into its note, like a bubble or a cork. Bigger fruit add a quiet octave, a twelfth and a low body. */
const pop: Recipe = (st, c, at, peak) => {
  const m = st.tuning.sounds.merge;
  const decay = lerp(m.decay, m.decayBig, c.size);
  const shape = { at, peak, attack: m.attack, decay };
  tone(st.ctx, st.out, c.hz, shape, { from: c.hz * m.rise, time: m.riseTime });
  tone(st.ctx, st.out, c.hz * 2, {
    ...shape,
    peak: peak * m.octaveGain * lerp(0.3, 1, c.size),
    decay: decay * 0.6,
  });
  if (c.size > 0) {
    tone(st.ctx, st.out, c.hz * 3, {
      ...shape,
      peak: peak * m.fifthGain * c.size,
      decay: decay * 0.35,
    });
    const body = lerpHz(m.bodyHz, m.bodyHzBig, c.size);
    tone(
      st.ctx,
      st.out,
      body * 0.7,
      { ...shape, peak: peak * m.bodyGain * c.size, decay: decay * 1.2 },
      { from: body, time: decay * 0.5 },
    );
  }
  const click = Math.min(c.hz * 2, 4000);
  noise(
    st.ctx,
    st.out,
    st.noise,
    { type: 'lowpass', from: click, to: click * 0.5, q: 0.7 },
    { at, peak: peak * m.clickGain, attack: 0.001, decay: 0.008 },
  );
};

interface Bell {
  spacing: number;
  attack: number;
  decay: number;
  partial2: number;
  partial3: number;
}

/** A short arpeggio of soft bells. */
function bells(st: Studio, notes: readonly number[], b: Bell, at: number, peak: number) {
  notes.forEach((hz, i) => {
    const shape = { at: at + i * b.spacing, peak, attack: b.attack, decay: b.decay };
    tone(st.ctx, st.out, hz, shape);
    tone(st.ctx, st.out, hz * 2, { ...shape, peak: peak * b.partial2, decay: b.decay * 0.6 });
    tone(st.ctx, st.out, hz * 3, { ...shape, peak: peak * b.partial3, decay: b.decay * 0.35 });
  });
}

const reward: Recipe = (st, c, at, peak) => {
  bells(st, c.notes, st.tuning.sounds.reward, at, peak);
};

/** The big one: bell run over a warm detuned chord swell and a low thump. */
const watermelon: Recipe = (st, c, at, peak) => {
  const w = st.tuning.sounds.watermelon;
  bells(st, c.notes, w, at, peak);
  const chord = c.notes.slice(0, 4);
  const each = (peak * w.padGain) / (chord.length * 2);
  for (const hz of chord) {
    for (const cents of [-w.detuneCents, w.detuneCents]) {
      tone(st.ctx, st.out, semitones(hz, cents / 100), {
        at,
        peak: each,
        attack: w.padAttack,
        decay: w.padRelease,
      });
    }
  }
  tone(
    st.ctx,
    st.out,
    w.subHz * 0.75,
    { at, peak: Math.min(1, peak * w.subGain), attack: 0.006, decay: w.subDecay },
    { from: w.subHz, time: w.subDecay * 0.6 },
  );
};

/** Soft low heartbeat. Overtones keep it audible on phone speakers that drop the fundamental. */
const danger: Recipe = (st, c, at, peak) => {
  const d = st.tuning.sounds.danger;
  [c.hz, c.hz * (d.hz2 / d.hz)].forEach((hz, i) => {
    const shape = {
      at: at + i * d.gap,
      peak: peak * (i === 0 ? 1 : 0.7),
      attack: d.attack,
      decay: d.decay,
    };
    tone(st.ctx, st.out, hz, shape);
    tone(st.ctx, st.out, hz * 2, { ...shape, peak: shape.peak * 0.5 });
    tone(st.ctx, st.out, hz * 3, { ...shape, peak: shape.peak * 0.25, decay: d.decay * 0.6 });
  });
};

/** Gentle falling phrase through a dark filter; the last note rings longer. */
const gameOver: Recipe = (st, c, at, peak) => {
  const g = st.tuning.sounds.gameOver;
  const dark = st.ctx.createBiquadFilter();
  dark.type = 'lowpass';
  dark.frequency.value = g.lowpassHz;
  dark.connect(st.out);
  c.notes.forEach((hz, i) => {
    const last = i === c.notes.length - 1;
    const shape = {
      at: at + i * g.spacing,
      peak,
      attack: g.attack,
      decay: last ? g.lastDecay : g.decay,
    };
    tone(st.ctx, dark, hz, shape);
    tone(st.ctx, dark, hz * 2, { ...shape, peak: peak * 0.2, decay: shape.decay * 0.5 });
  });
};

/** Air moving past: noise through a band that opens with throw speed. */
const whoosh: Recipe = (st, c, at, peak) => {
  const w = st.tuning.sounds.throw;
  noise(
    st.ctx,
    st.out,
    st.noise,
    { type: 'bandpass', from: c.hz, to: lerpHz(c.hz, w.toHz, c.level), q: w.q },
    { at, peak, attack: w.attack, decay: w.duration - w.attack },
  );
};

const release: Recipe = (st, c, at, peak) => {
  const r = st.tuning.sounds.release;
  tone(
    st.ctx,
    st.out,
    c.hz * (r.toHz / r.fromHz),
    { at, peak, attack: 0.003, decay: r.decay },
    { from: c.hz, time: r.bend },
  );
};

const tap: Recipe = (st, c, at, peak) => {
  const t = st.tuning.sounds.tap;
  tone(st.ctx, st.out, c.hz, { at, peak, attack: 0.002, decay: t.decay });
  tone(st.ctx, st.out, c.hz * t.partialRatio, {
    at,
    peak: peak * t.partialGain,
    attack: 0.002,
    decay: t.decay * 0.4,
  });
};

const tick: Recipe = (st, c, at, peak) => {
  tone(st.ctx, st.out, c.hz, { at, peak, attack: 0.001, decay: st.tuning.sounds.tick.decay });
};

/** A fruit popping: a short sine that jumps up into its note, with a quiet partial. */
const bubble: Recipe = (st, c, at, peak) => {
  const b = st.tuning.sounds.bubble;
  const shape = { at, peak, attack: b.attack, decay: b.decay };
  tone(st.ctx, st.out, c.hz, shape, { from: c.hz * b.fromRatio, time: b.glide });
  tone(st.ctx, st.out, c.hz * b.partialRatio, {
    ...shape,
    peak: peak * b.partialGain,
    decay: b.decay * 0.5,
  });
};

/**
 * A power-up vegetable: a soft sine gliding from one pitch to another, a quiet partial, a breath of
 * filtered noise, and the cue's notes (if any) as gentle bells after it.
 */
const veggie: Recipe = (st, c, at, peak) => {
  if (
    c.sound !== 'radish' &&
    c.sound !== 'cabbage' &&
    c.sound !== 'pea' &&
    c.sound !== 'tomato' &&
    c.sound !== 'potato' &&
    c.sound !== 'onion'
  )
    return;
  const p = st.tuning.sounds[c.sound];
  const shape = { at, peak, attack: p.attack, decay: Math.max(p.decay, p.glide) };
  tone(st.ctx, st.out, p.toHz, shape, { from: p.fromHz, time: p.glide });
  tone(
    st.ctx,
    st.out,
    p.toHz * p.partialRatio,
    { ...shape, peak: peak * p.partialGain, decay: shape.decay * 0.5 },
    { from: p.fromHz * p.partialRatio, time: p.glide },
  );
  if (p.noiseGain > 0)
    noise(
      st.ctx,
      st.out,
      st.noise,
      { type: 'bandpass', from: p.noiseFromHz, to: p.noiseToHz, q: p.noiseQ },
      { ...shape, peak: peak * p.noiseGain },
    );
  c.notes.forEach((hz, i) => {
    tone(st.ctx, st.out, hz, {
      at: at + p.glide * 0.5 + i * p.spacing,
      peak: peak * 0.35,
      attack: 0.004,
      decay: p.decay * 0.6,
    });
  });
};

/**
 * A block cracking or breaking: grains one after another at slightly uneven gaps, each a low knock and
 * a snap of noise, fading and getting darker. The unevenness is fixed, so it is the same every time.
 */
const crunch: Recipe = (st, c, at, peak) => {
  if (
    c.sound !== 'crateCrack' &&
    c.sound !== 'crateBreak' &&
    c.sound !== 'sandCrack' &&
    c.sound !== 'sandBreak'
  )
    return;
  const k = st.tuning.sounds[c.sound];
  for (let i = 0; i < k.grains; i++) {
    const t = at + i * k.spacing * (1 + 0.18 * Math.sin(i * 2.4));
    const level = peak * k.fade ** i;
    const dark = lerpHz(k.noiseHz, k.noiseEndHz, i / Math.max(1, k.grains - 1));
    const hz = k.hz * (1 - 0.08 * Math.sin(i * 1.7));
    tone(
      st.ctx,
      st.out,
      hz,
      { at: t, peak: level * k.knockGain, attack: 0.002, decay: k.knockDecay },
      { from: hz * k.bend, time: 0.02 },
    );
    noise(
      st.ctx,
      st.out,
      st.noise,
      { type: 'bandpass', from: dark, to: dark * 0.7, q: k.noiseQ },
      { at: t, peak: level * k.noiseGain, attack: 0.002, decay: k.grainDecay },
    );
  }
};

const RECIPES: Record<Cue['sound'], Recipe> = {
  throw: whoosh,
  release,
  land: knock,
  impact: knock,
  squish,
  merge: pop,
  reward,
  watermelon,
  danger,
  gameOver,
  tap,
  tick,
  bubble,
  radish: veggie,
  cabbage: veggie,
  pea: veggie,
  tomato: veggie,
  potato: veggie,
  onion: veggie,
  crateCrack: crunch,
  crateBreak: crunch,
  sandCrack: crunch,
  sandBreak: crunch,
};

/** Schedules one cue at audio time `at` (its own delay is added here). */
export function renderCue(st: Studio, c: Cue, at: number) {
  const peak = st.tuning.sounds[c.sound].gain * c.level;
  if (peak <= 0) return;
  RECIPES[c.sound](st, c, at + c.delay, peak);
}
