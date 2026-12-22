import { num } from '../text';
import type { EffectColor, EffectStep, EffectsTuning } from '../content';
import type { Camera } from './camera';
import type { Levels } from './levels';
import type { Marks } from './marks';
import type { Particles } from './particles';

/** Where and how hard something happened. Missing numbers count as zero. */
export interface Hit {
  x: number;
  y: number;
  tier?: number;
  chain?: number;
  strength?: number;
  /** 0xRRGGBB of the fruit. */
  color?: number;
  /** World units, of the fruit made. */
  radius?: number;
  points?: number;
  name?: string;
  combo?: number;
  /** Multiplies the shake of this hit's recipe (the radish's panel slider). Default 1. */
  shakeScale?: number;
  /** Colours for confetti (the world's); empty = every fruit colour. */
  colors?: readonly number[];
}

/** Ways out of feel to the device. Both may do nothing. */
export interface FeelSinks {
  /** Vibration pattern in milliseconds, already scaled. */
  haptic(pattern: readonly number[]): void;
  sound(
    name: Extract<EffectStep, { type: 'sound' }>['sound'],
    level: number,
    notes: readonly number[],
  ): void;
}

export interface Parts {
  t: EffectsTuning;
  levels: Levels;
  camera: Camera;
  marks: Marks;
  particles: Particles;
  sinks: FeelSinks;
  /** Colours for "rainbow": the fruit chain's. */
  palette: readonly number[];
}

const WHITE = 0xfff6ea;
const DUST = 0xf3e3cf;
/** Shortest gap between two vibrations, so a cascade does not buzz continuously. */
const HAPTIC_GAP = 0.06;
const PENDING = 48;

interface Pending {
  step: EffectStep | null;
  left: number;
  boost: number;
  hit: Required<Hit>;
}

const blankHit = (): Required<Hit> => ({
  x: 0,
  y: 0,
  tier: 0,
  chain: 0,
  strength: 0,
  color: 0xffffff,
  radius: 0.5,
  points: 0,
  name: '',
  combo: 0,
  shakeScale: 1,
  colors: [],
});

function fill(into: Required<Hit>, h: Hit) {
  into.x = h.x;
  into.y = h.y;
  into.tier = h.tier ?? 0;
  into.chain = h.chain ?? 0;
  into.strength = h.strength ?? 0;
  into.color = h.color ?? 0xffffff;
  into.radius = h.radius ?? 0.5;
  into.points = h.points ?? 0;
  into.name = h.name ?? '';
  into.combo = h.combo ?? 0;
  into.shakeScale = h.shakeScale ?? 1;
  into.colors = h.colors ?? [];
}

/** Plays recipes: steps due now run at once, later ones wait in a fixed-size queue. */
export function createPlayer(p: Parts) {
  const queue: Pending[] = Array.from({ length: PENDING }, () => ({
    step: null,
    left: 0,
    boost: 1,
    hit: blankHit(),
  }));
  const now = blankHit();
  let sinceHaptic = HAPTIC_GAP;

  function colorOf(c: EffectColor, hit: Required<Hit>): (k: number) => number {
    if (c === 'rainbow') return (k) => p.palette[k % p.palette.length] ?? WHITE;
    const v = c === 'fruit' ? hit.color : c === 'white' ? WHITE : c === 'dust' ? DUST : c;
    return () => v;
  }

  function words(text: string, hit: Required<Hit>) {
    return text
      .replace('{points}', num(hit.points))
      .replace('{times}', hit.combo > 1 ? `x${String(hit.combo)}\n` : '')
      .replace('{name}', hit.name)
      .replace('{combo}', String(hit.combo));
  }

  function run(s: EffectStep, hit: Required<Hit>, boost: number) {
    const L = p.levels;
    switch (s.type) {
      case 'burst': {
        const n = (s.count + s.perTier * hit.tier) * L.of('particles') * L.quality * boost;
        if (n >= 1) p.particles.burst({ ...s, count: n }, hit.x, hit.y, colorOf(s.color, hit));
        break;
      }
      case 'ring': {
        const a = s.alpha * L.of('particles');
        if (a <= 0.01) break;
        const grow = 1 + (boost - 1) * 0.5;
        const c = colorOf(s.color, hit)(0);
        p.marks.ring(
          hit.x,
          hit.y,
          s.from * hit.radius,
          s.to * hit.radius * grow,
          s.width,
          a,
          s.life,
          c,
        );
        break;
      }
      case 'flash':
        p.camera.flash(s.alpha * L.of('flash'), s.life, s.color);
        break;
      case 'shake':
        p.camera.shake(
          (s.amount + s.perTier * hit.tier + s.perChain * Math.max(0, hit.chain - 1)) *
            L.of('shake') *
            hit.shakeScale,
        );
        break;
      case 'slowmo': {
        const depth = (1 - s.scale) * Math.min(1, L.of('slowmo'));
        if (depth > 0.01) p.camera.slowmo(1 - depth, s.hold, s.ease);
        break;
      }
      case 'zoom': {
        const amount = s.amount * L.of('zoom') * (1 + (boost - 1) * 0.5);
        if (amount !== 0) p.camera.zoom(amount, s.life, hit.x, hit.y);
        break;
      }
      case 'haptic': {
        const k = L.of('haptic');
        const pattern = p.t.haptics[s.pattern];
        if (k <= 0 || !pattern || sinceHaptic < HAPTIC_GAP) break;
        sinceHaptic = 0;
        // Only the "on" entries (even places) scale; pauses keep the rhythm.
        p.sinks.haptic(
          pattern.map((ms, i) => (i % 2 === 0 ? Math.max(1, Math.round(ms * k)) : ms)),
        );
        break;
      }
      case 'text': {
        const k = Math.min(1.5, L.of('text'));
        if (k <= 0 || (s.slot === 'name' && hit.combo >= p.t.combo.show)) break;
        const c = colorOf(s.color, hit)(0);
        const at = hit.y + s.y;
        p.marks.text(words(s.text, hit), hit.x, at, s.size * k, s.rise, s.life, c, s.slot);
        break;
      }
      case 'sound':
        p.sinks.sound(
          s.sound,
          s.level,
          s.rise === 0 ? s.notes : s.notes.map((n) => n + s.rise * hit.chain),
        );
        break;
      case 'confetti': {
        const n = s.count * L.of('particles') * L.quality;
        if (n < 1) break;
        const colors = hit.colors.length > 0 ? hit.colors : p.palette;
        p.particles.rain(
          { ...s, count: n },
          hit.x - hit.radius,
          hit.x + hit.radius,
          hit.y,
          (k) => colors[k % colors.length] ?? WHITE,
        );
        break;
      }
    }
  }

  return {
    /** Starts a recipe. Unknown names do nothing. */
    play(name: string, hit: Hit, boost: number) {
      const steps = p.t.recipes[name];
      if (!steps) return;
      fill(now, hit);
      for (const s of steps) {
        if (s.at <= 0) {
          run(s, now, boost);
          continue;
        }
        const slot = queue.find((q) => q.step === null);
        if (!slot) continue;
        slot.step = s;
        slot.left = s.at;
        slot.boost = boost;
        fill(slot.hit, hit);
      }
    },
    update(dt: number) {
      sinceHaptic += dt;
      for (const q of queue) {
        if (!q.step) continue;
        q.left -= dt;
        if (q.left > 0) continue;
        const s = q.step;
        q.step = null;
        run(s, q.hit, q.boost);
      }
    },
    /** Steps still waiting to run. */
    pending: () => queue.reduce((n, q) => n + (q.step ? 1 : 0), 0),
  };
}
