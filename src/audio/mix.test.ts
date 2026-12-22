import { describe, expect, it } from 'vitest';
import { audioTuning, fruitChain, type AudioTuning } from '../content';
import type { SimEvent } from '../sim';
import { createMixer } from './mix';

const TOP = fruitChain.length - 1;
/** Same tuning with no random spread, so pitches and levels can be checked exactly. */
const steady: AudioTuning = {
  ...audioTuning,
  variation: { pitchCents: 0, gain: 0, timing: 0 },
};
const mixer = (t: AudioTuning = steady) => createMixer(t, fruitChain.length, () => 0.5);
const spawn = (id: number, tier: number): SimEvent => ({
  type: 'spawn',
  tick: 0,
  id,
  tier,
  x: 0,
  y: 0,
  cause: 'drop',
});
const merge = (tick: number, tier: number, chain = 1): SimEvent => ({
  type: 'merge',
  tick,
  a: 100 + tick,
  b: 200 + tick,
  tier,
  id: tier === TOP ? null : 300 + tick,
  x: 0,
  y: 0,
  chain,
  combo: 1,
  points: 1,
});
const land = (id: number, strength: number): SimEvent => ({
  type: 'land',
  tick: 1,
  id,
  strength,
  impulse: 1,
  mass: 1,
});
const root = steady.sounds.merge.rootHz;
const note = (semitones: number) => root * 2 ** (semitones / 12);

describe('mixer: events to sounds', () => {
  it('plays nothing for events without a sound (score, sleep, spawn)', () => {
    const m = mixer();
    expect(m.frame([spawn(1, 0), { type: 'score', tick: 1, points: 1, total: 1 }], 0, 0)).toEqual(
      [],
    );
  });

  it('lands small fruits high and light, big fruits low', () => {
    const m = mixer();
    const [small] = m.frame([spawn(1, 0), land(1, 10)], 0, 0);
    const [big] = m.frame([spawn(2, 9), land(2, 10)], 1, 0);
    expect(small?.sound).toBe('land');
    expect(big?.sound).toBe('land');
    expect(small?.hz).toBeGreaterThan(big?.hz ?? Infinity);
    expect(small?.size).toBeLessThan(big?.size ?? 0);
  });

  it('scales the landing with impact strength and stays silent for tiny bumps', () => {
    const m = mixer();
    const soft = m.frame([spawn(1, 2), land(1, 4)], 0, 0)[0];
    const hard = m.frame([spawn(2, 2), land(2, 12)], 1, 0)[0];
    expect(soft?.level).toBeLessThan(hard?.level ?? 0);
    const tiny = m.frame(
      [
        {
          type: 'impact',
          tick: 1,
          id: 2,
          otherId: null,
          strength: 1.6,
          impulse: 1,
          mass: 1,
          otherMass: null,
        },
      ],
      2,
      0,
    );
    expect(tiny).toEqual([]);
  });

  it('adds a squish only under a hard impact', () => {
    const m = mixer();
    const soft = m.frame([spawn(1, 3), land(1, 5)], 0, 0);
    const hard = m.frame([spawn(2, 3), land(2, 17)], 1, 0);
    expect(soft.map((c) => c.sound)).toEqual(['land']);
    expect(hard.map((c) => c.sound).sort()).toEqual(['land', 'squish']);
  });

  it('turns a throw into a whoosh that grows with speed, and a plain drop into a soft release', () => {
    const m = mixer();
    expect(m.throw(0, 0)?.sound).toBe('release');
    const slow = m.throw(6, 1);
    const fast = m.throw(18, 2);
    expect(slow?.sound).toBe('throw');
    expect(slow?.level).toBeLessThan(fast?.level ?? 0);
  });
});

describe('mixer: merge chain pitch', () => {
  it('steps up the scale while merges follow each other, then resets after a pause', () => {
    const m = mixer();
    const pitch = (tick: number, now: number) =>
      m.frame([merge(tick, 1)], now, 0).find((c) => c.sound === 'merge')?.hz;
    expect(pitch(10, 0)).toBeCloseTo(note(steady.scale[0] ?? 0));
    expect(pitch(30, 1)).toBeCloseTo(note(steady.scale[1] ?? 0));
    expect(pitch(50, 2)).toBeCloseTo(note(steady.scale[2] ?? 0));
    const pause = steady.sounds.merge.resetTicks + 1;
    expect(pitch(50 + pause, 3)).toBeCloseTo(note(steady.scale[0] ?? 0));
  });

  it('stays on the top note of the scale for very long chains', () => {
    const m = mixer();
    let hz = 0;
    for (let i = 0; i < steady.scale.length + 5; i++)
      hz = m.frame([merge(i * 10, 0)], i, 0).find((c) => c.sound === 'merge')?.hz ?? 0;
    expect(hz).toBeCloseTo(note(steady.scale.at(-1) ?? 0));
  });

  it('makes bigger merges richer and spreads merges of one frame out in time', () => {
    const m = mixer();
    const cues = m.frame([merge(10, 0), merge(10, 5)], 0, 0).filter((c) => c.sound === 'merge');
    expect(cues[1]?.size).toBeGreaterThan(cues[0]?.size ?? 1);
    expect(cues[1]?.delay).toBeCloseTo(steady.sounds.merge.stagger);
  });

  it('plays a reward phrase for each of the top three fruits and the big one for the watermelon', () => {
    const made = (tier: number) =>
      mixer()
        .frame([merge(10, tier)], 0, 0)
        .filter((c) => c.sound !== 'merge');
    expect(made(TOP - 4)).toEqual([]);
    expect(made(TOP - 3).map((c) => c.sound)).toEqual(['reward']);
    expect(made(TOP - 2).map((c) => c.sound)).toEqual(['reward']);
    const melon = made(TOP - 1);
    expect(melon.map((c) => c.sound)).toEqual(['watermelon']);
    expect(melon[0]?.notes.length).toBe(steady.topFruits.at(-1)?.notes.length);
  });
});

describe('mixer: danger and game over', () => {
  it('pulses softly while the jar is in danger, faster when closer to the end, and stops after', () => {
    const m = mixer();
    const on: SimEvent = { type: 'danger', tick: 1, on: true };
    expect(m.frame([on], 0, 0.1).map((c) => c.sound)).toEqual(['danger']);
    expect(m.frame([], 0.2, 0.1)).toEqual([]);
    expect(m.frame([], steady.sounds.danger.periodSlow, 0.1).map((c) => c.sound)).toEqual([
      'danger',
    ]);
    m.frame([{ type: 'danger', tick: 2, on: false }], 5, 0);
    expect(m.frame([], 10, 0)).toEqual([]);
  });

  it('plays a falling phrase at game over and silences the danger pulse', () => {
    const m = mixer();
    m.frame([{ type: 'danger', tick: 1, on: true }], 0, 1);
    const cues = m.frame([{ type: 'gameOver', tick: 2, score: 10 }], 0.1, 1);
    const over = cues.find((c) => c.sound === 'gameOver');
    expect(over?.notes.length).toBe(steady.gameOverNotes.length);
    const notes = over?.notes ?? [];
    expect(notes[0]).toBeGreaterThan(notes.at(-1) ?? Infinity);
    expect(m.frame([], 5, 1)).toEqual([]);
  });
});

describe('mixer: voice cap', () => {
  it('lets only a few of 30 impacts in one frame through, and never more than the cap', () => {
    const m = mixer();
    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i++) {
      events.push(spawn(i, i % 5));
      events.push({
        type: 'impact',
        tick: 1,
        id: i,
        otherId: null,
        strength: 10,
        impulse: 1,
        mass: 1,
        otherMass: null,
      });
    }
    const cues = m.frame(events, 0, 0);
    expect(cues.length).toBeLessThanOrEqual(steady.sounds.impact.cap);
    expect(cues.length).toBeGreaterThan(0);
  });

  it('keeps a merge even when a frame is flooded with impacts', () => {
    const m = mixer();
    const events: SimEvent[] = [];
    for (let i = 0; i < 30; i++) {
      events.push(spawn(i, 2));
      events.push({
        type: 'impact',
        tick: 1,
        id: i,
        otherId: null,
        strength: 10,
        impulse: 1,
        mass: 1,
        otherMass: null,
      });
    }
    events.push(merge(1, 3));
    expect(m.frame(events, 0, 0).some((c) => c.sound === 'merge')).toBe(true);
  });
});

describe('mixer: mute', () => {
  it('plays nothing while muted but keeps following the game', () => {
    const m = mixer();
    m.setMuted(true);
    expect(m.muted()).toBe(true);
    expect(m.frame([merge(10, 1)], 0, 0)).toEqual([]);
    expect(m.throw(10, 0)).toBeNull();
    expect(m.ui(0)).toBeNull();
    m.setMuted(false);
    // The chain went on while muted: the next merge is one step up.
    const hz = m.frame([merge(20, 1)], 1, 0).find((c) => c.sound === 'merge')?.hz;
    expect(hz).toBeCloseTo(note(steady.scale[1] ?? 0));
  });

  it('starts a new run with a fresh chain and no danger', () => {
    const m = mixer();
    m.frame([merge(10, 1), { type: 'danger', tick: 10, on: true }], 0, 1);
    m.reset();
    const cues = m.frame([merge(12, 1)], 0.05, 1);
    expect(cues.map((c) => c.sound)).toEqual(['merge']);
    expect(cues[0]?.hz).toBeCloseTo(note(steady.scale[0] ?? 0));
  });
});

describe('mixer: variation', () => {
  it('never plays a repeat the same way, within the set spread', () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const m = createMixer(audioTuning, fruitChain.length, random);
    const hz = new Set<number>();
    for (let i = 0; i < 8; i++) hz.add(m.ui(i)?.hz ?? 0);
    expect(hz.size).toBe(8);
    const cents = audioTuning.variation.pitchCents;
    for (const h of hz) {
      expect(Math.abs(1200 * Math.log2(h / audioTuning.sounds.tap.hz))).toBeLessThanOrEqual(cents);
    }
  });
});

describe('mixer: named sounds for effect recipes', () => {
  it('plays the asked sound at the asked level, with notes from the merge root', () => {
    const c = mixer().named('reward', 0.5, [0, 12], 0);
    expect(c?.sound).toBe('reward');
    expect(c?.level).toBeCloseTo(0.5, 6);
    expect(c?.notes).toEqual([steady.sounds.merge.rootHz, steady.sounds.merge.rootHz * 2]);
  });

  it('stays silent when muted', () => {
    const m = mixer();
    m.setMuted(true);
    expect(m.named('reward', 1, [0], 0)).toBeNull();
  });
});

describe('mixer: fruit popped by a power-up', () => {
  const pop = (tick: number, id: number): SimEvent => ({
    type: 'remove',
    tick,
    id,
    tier: 0,
    x: 0,
    y: 0,
  });

  it('climbs with each pop of a run and starts over after a quiet spell', () => {
    const m = mixer();
    const hz = (tick: number, now: number) => m.frame([pop(tick, tick)], now, 0)[0]?.hz ?? 0;
    const first = hz(1, 0);
    expect(first).toBe(steady.sounds.bubble.hz);
    const second = hz(10, 1);
    expect(second).toBeGreaterThan(first);
    expect(hz(10 + steady.sounds.bubble.resetTicks + 1, 3)).toBe(first);
  });

  it('spreads pops of the same tick so each is heard', () => {
    const cues = mixer().frame([pop(1, 1), pop(1, 2), pop(1, 3)], 0, 0);
    expect(cues.map((c) => c.sound)).toEqual(['bubble', 'bubble', 'bubble']);
    expect(new Set(cues.map((c) => c.delay)).size).toBe(3);
  });
});
