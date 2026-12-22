import type { AudioTuning, SoundName } from '../content';
import type { SimEvent } from '../sim';
import { clamp01, cueLength, lerp, lerpHz, semitones, type Cue } from './cue';
import { createVoices } from './voices';

export interface Mixer {
  /** Sounds for this frame's sim events and the danger pulse, already through the voice cap. */
  frame(events: readonly SimEvent[], now: number, danger: number): Cue[];
  /** A release: whoosh scaled by throw speed (world units per second), soft plip for a drop. */
  throw(speed: number, now: number): Cue | null;
  ui(now: number): Cue | null;
  /** One step of the rolling score. */
  tick(now: number): Cue | null;
  /** A sound an effect recipe asks for: notes are semitones from the merge root. */
  named(sound: SoundName, level: number, notes: readonly number[], now: number): Cue | null;
  setMuted(muted: boolean): void;
  muted(): boolean;
  /** New run: forget fruits, chain and danger. */
  reset(): void;
}

/**
 * Decides which sounds to play from game events, with what pitch and level, and applies the voice
 * cap. No Web Audio here, so it runs headless; `now` is the audio clock in seconds.
 */
export function createMixer(t: AudioTuning, chainLength: number, random: () => number): Mixer {
  const s = t.sounds;
  const voices = createVoices(t.voices.max);
  const top = chainLength - 1;
  const tiers = new Map<number, number>();
  let muted = false;
  let step = 0;
  let lastMerge: number | null = null;
  let popStep = 0;
  let lastPop: number | null = null;
  let dangerOn = false;
  let nextPulse = 0;

  const spread = () => random() * 2 - 1;
  function cue(sound: SoundName, o: Partial<Cue> = {}): Cue {
    const v = t.variation;
    return {
      sound,
      delay: (o.delay ?? 0) + v.timing * random(),
      level: clamp01((o.level ?? 1) * (1 + v.gain * spread())),
      hz: semitones(o.hz ?? 0, (v.pitchCents / 100) * spread()),
      size: o.size ?? 0,
      notes: o.notes ?? [],
    };
  }

  function admit(cues: Cue[], now: number): Cue[] {
    if (muted) return [];
    const ranked = cues
      .map((c, i) => ({ c, i }))
      .sort((a, b) => s[b.c.sound].priority - s[a.c.sound].priority || a.i - b.i);
    return ranked
      .filter(({ c }) => {
        const start = now + c.delay;
        return voices.admit(c.sound, start, start + cueLength(c, t), s[c.sound]);
      })
      .map(({ c }) => c);
  }

  const sizeOf = (id: number) => (tiers.get(id) ?? 0) / top;
  const fromRoot = (notes: readonly number[]) => notes.map((n) => semitones(s.merge.rootHz, n));

  function hit(out: Cue[], kind: 'land' | 'impact', id: number, strength: number) {
    const k = s[kind];
    if (strength < k.minStrength) return;
    const size = sizeOf(id);
    const level = clamp01((strength - k.minStrength) / (k.fullStrength - k.minStrength));
    out.push(cue(kind, { level, size, hz: lerpHz(k.highHz, k.lowHz, size) }));
    const q = s.squish;
    if (strength >= q.minStrength) {
      const squash = clamp01((strength - q.minStrength) / (q.fullStrength - q.minStrength));
      out.push(
        cue('squish', {
          level: lerp(0.4, 1, squash),
          size,
          hz: lerpHz(q.bodyHz, q.bodyHzBig, size),
        }),
      );
    }
  }

  function merged(out: Cue[], e: Extract<SimEvent, { type: 'merge' }>, order: number) {
    const m = s.merge;
    step = lastMerge !== null && e.tick - lastMerge <= m.resetTicks ? step + 1 : 0;
    lastMerge = e.tick;
    tiers.delete(e.a);
    tiers.delete(e.b);
    const made = Math.min(top, e.tier + 1);
    const delay = order * m.stagger;
    const degree = t.scale[Math.min(step, t.scale.length - 1)] ?? 0;
    out.push(cue('merge', { delay, size: made / top, hz: semitones(m.rootHz, degree) }));
    const special = t.topFruits.find((f) => f.tier === made);
    if (special)
      out.push(
        cue(special.sound, { delay, size: 1, hz: m.rootHz, notes: fromRoot(special.notes) }),
      );
  }

  /** Fruits taken out by a power-up: each pop a step up the scale, so a run of them climbs. */
  function popped(out: Cue[], tick: number, order: number) {
    const b = s.bubble;
    popStep = lastPop !== null && tick - lastPop <= b.resetTicks ? popStep + 1 : 0;
    lastPop = tick;
    const degree = t.scale[Math.min(popStep, t.scale.length - 1)] ?? 0;
    out.push(cue('bubble', { delay: order * b.stagger, hz: semitones(b.hz, degree) }));
  }

  return {
    frame(events, now, danger) {
      const out: Cue[] = [];
      let merges = 0;
      let pops = 0;
      for (const e of events) {
        switch (e.type) {
          case 'spawn':
            tiers.set(e.id, e.tier);
            break;
          case 'land':
          case 'impact':
            hit(out, e.type, e.id, e.strength);
            break;
          case 'merge':
            merged(out, e, merges++);
            break;
          case 'remove':
            popped(out, e.tick, pops++);
            break;
          case 'danger':
            dangerOn = e.on;
            nextPulse = now;
            break;
          case 'gameOver':
            dangerOn = false;
            out.push(cue('gameOver', { hz: s.merge.rootHz, notes: fromRoot(t.gameOverNotes) }));
            break;
          default:
            break;
        }
      }
      if (dangerOn && now >= nextPulse) {
        const d = s.danger;
        const level = lerp(d.minLevel, 1, clamp01(danger));
        out.push(cue('danger', { level, hz: d.hz }));
        nextPulse = now + lerp(d.periodSlow, d.periodFast, clamp01(danger));
      }
      return admit(out, now);
    },
    throw(speed, now) {
      const w = s.throw;
      const c =
        speed < w.minSpeed
          ? cue('release', { hz: s.release.fromHz })
          : cue('throw', {
              level: lerp(0.3, 1, clamp01((speed - w.minSpeed) / (w.fullSpeed - w.minSpeed))),
              hz: w.fromHz,
            });
      return admit([c], now)[0] ?? null;
    },
    ui: (now) => admit([cue('tap', { hz: s.tap.hz })], now)[0] ?? null,
    tick: (now) => admit([cue('tick', { hz: s.tick.hz })], now)[0] ?? null,
    named: (sound, level, notes, now) =>
      admit(
        [
          cue(sound, {
            level,
            size: 1,
            // A voice without a bell phrase sounds at the first note (0 = the root).
            hz: semitones(s.merge.rootHz, notes[0] ?? 0),
            notes: fromRoot(notes),
          }),
        ],
        now,
      )[0] ?? null,
    setMuted(m) {
      muted = m;
    },
    muted: () => muted,
    reset() {
      tiers.clear();
      voices.clear();
      step = 0;
      lastMerge = null;
      lastPop = null;
      dangerOn = false;
    },
  };
}
