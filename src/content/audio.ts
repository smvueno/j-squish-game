import { fail, isRecord, num, rec } from './validate';

/** Every sound has these: peak gain at full strength, how many may sound at once, spacing, rank. */
const COMMON = ['gain', 'cap', 'minGap', 'priority'] as const;

/** Land and impact share one knock voice, tuned apart. */
const KNOCK = [
  'minStrength',
  'fullStrength',
  'highHz',
  'lowHz',
  'bend',
  'attack',
  'attackBig',
  'decay',
  'decayBig',
  'partialRatio',
  'partialGain',
  'clickGain',
  'clickHz',
  'clickHzBig',
] as const;

/** Every power-up vegetable has its own cue on one soft voice: a gliding sine body, a filtered breath of noise and an optional bell phrase. */
const POWER = [
  'fromHz',
  'toHz',
  'glide',
  'attack',
  'decay',
  'partialRatio',
  'partialGain',
  'noiseFromHz',
  'noiseToHz',
  'noiseQ',
  'noiseGain',
  'spacing',
] as const;

/**
 * Something breaking: a few knocks close together, each with a short grain of filtered noise. Hard and
 * low for wood, nearly all noise for sand.
 */
const CRUNCH = [
  'hz',
  'bend',
  'knockGain',
  'knockDecay',
  'grains',
  'spacing',
  'noiseHz',
  'noiseEndHz',
  'noiseQ',
  'noiseGain',
  'grainDecay',
  'fade',
] as const;

/** The numbers each sound needs besides COMMON. Times in seconds, pitches in Hz. */
const SOUND_KEYS = {
  throw: ['minSpeed', 'fullSpeed', 'fromHz', 'toHz', 'q', 'attack', 'duration'],
  release: ['fromHz', 'toHz', 'bend', 'decay'],
  land: KNOCK,
  impact: KNOCK,
  squish: [
    'minStrength',
    'fullStrength',
    'fromHz',
    'toHz',
    'q',
    'bodyHz',
    'bodyHzBig',
    'bodyGain',
    'attack',
    'duration',
  ],
  merge: [
    'stagger',
    'resetTicks',
    'rootHz',
    'rise',
    'riseTime',
    'attack',
    'decay',
    'decayBig',
    'octaveGain',
    'fifthGain',
    'bodyHz',
    'bodyHzBig',
    'bodyGain',
    'clickGain',
  ],
  reward: ['spacing', 'attack', 'decay', 'partial2', 'partial3'],
  watermelon: [
    'spacing',
    'attack',
    'decay',
    'partial2',
    'partial3',
    'padGain',
    'padAttack',
    'padRelease',
    'detuneCents',
    'subHz',
    'subGain',
    'subDecay',
  ],
  danger: ['hz', 'hz2', 'gap', 'attack', 'decay', 'periodSlow', 'periodFast', 'minLevel'],
  gameOver: ['spacing', 'attack', 'decay', 'lastDecay', 'lowpassHz'],
  tap: ['hz', 'partialRatio', 'partialGain', 'decay'],
  tick: ['hz', 'decay'],
  /** One fruit popping (onion, pea): a small wet bubble. */
  bubble: [
    'hz',
    'fromRatio',
    'glide',
    'attack',
    'decay',
    'partialRatio',
    'partialGain',
    'stagger',
    'resetTicks',
  ],
  radish: POWER,
  cabbage: POWER,
  pea: POWER,
  tomato: POWER,
  potato: POWER,
  onion: POWER,
  crateCrack: CRUNCH,
  crateBreak: CRUNCH,
  sandCrack: CRUNCH,
  sandBreak: CRUNCH,
} as const;

export type SoundName = keyof typeof SOUND_KEYS;
export const SOUND_NAMES = Object.keys(SOUND_KEYS) as SoundName[];

export type SoundTuning<N extends SoundName> = Record<
  (typeof COMMON)[number] | (typeof SOUND_KEYS)[N][number],
  number
>;

/** A fruit at the top of the chain gets its own phrase when it is made. */
export interface TopFruit {
  tier: number;
  sound: 'reward' | 'watermelon';
  /** Semitones from the merge root note. */
  notes: number[];
}

export interface AudioTuning {
  master: {
    volume: number;
    /** Everything above this is rolled off: no shrill highs. */
    lowpassHz: number;
    compressor: { threshold: number; knee: number; ratio: number; attack: number; release: number };
    limiter: { threshold: number; knee: number; ratio: number; attack: number; release: number };
  };
  /** Most sounds playing at once, and how far ahead of the clock a sound is scheduled. */
  voices: { max: number; lookahead: number };
  /** Random spread per play so repeats never sound the same. */
  variation: { pitchCents: number; gain: number; timing: number };
  /** Semitones above merge.rootHz, one step per merge in a chain. */
  scale: number[];
  topFruits: TopFruit[];
  /** Semitones above merge.rootHz, played in order. */
  gameOverNotes: number[];
  sounds: { [N in SoundName]: SoundTuning<N> };
}

const WHERE = 'data/audio/audio.json';

function numbers(raw: unknown, key: string): number[] {
  if (!Array.isArray(raw) || raw.length === 0) fail(WHERE, `${key} must be a non-empty list`);
  return raw.map((v: unknown) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) fail(WHERE, `${key} must hold numbers`);
    return v;
  });
}

function dynamics(o: Record<string, unknown>, where: string) {
  const keys = ['threshold', 'knee', 'ratio', 'attack', 'release'] as const;
  const out = {} as Record<(typeof keys)[number], number>;
  for (const k of keys) out[k] = num(o, k, where);
  return out;
}

function parseSound<N extends SoundName>(raw: Record<string, unknown>, name: N): SoundTuning<N> {
  const where = `${WHERE} sounds.${name}`;
  const o = rec(raw, name, `${WHERE} sounds`);
  const out: Record<string, number> = {};
  for (const k of [...COMMON, ...SOUND_KEYS[name]]) out[k] = num(o, k, where);
  if ((out.gain ?? 0) <= 0 || (out.gain ?? 0) > 1) fail(where, 'gain must be in (0, 1]');
  if ((out.cap ?? 0) < 1) fail(where, 'cap must be at least 1');
  return out as SoundTuning<N>;
}

export function parseAudio(raw: unknown, chainLength: number): AudioTuning {
  if (!isRecord(raw)) fail(WHERE, 'expected an object');
  const master = rec(raw, 'master', WHERE);
  const voices = rec(raw, 'voices', WHERE);
  const variation = rec(raw, 'variation', WHERE);
  const sounds = rec(raw, 'sounds', WHERE);
  if (!Array.isArray(raw.topFruits)) fail(WHERE, 'topFruits must be a list');
  const topFruits = raw.topFruits.map((t: unknown, i): TopFruit => {
    const w = `${WHERE} topFruits #${String(i)}`;
    if (!isRecord(t)) fail(w, 'expected an object');
    const tier = num(t, 'tier', w);
    if (!Number.isInteger(tier) || tier < 0 || tier >= chainLength) fail(w, 'tier not in chain');
    if (t.sound !== 'reward' && t.sound !== 'watermelon')
      fail(w, 'sound must be reward or watermelon');
    return { tier, sound: t.sound, notes: numbers(t.notes, `topFruits #${String(i)} notes`) };
  });
  const parsed = {} as Record<SoundName, Record<string, number>>;
  for (const name of SOUND_NAMES) parsed[name] = parseSound(sounds, name);
  const max = num(voices, 'max', WHERE);
  if (!Number.isInteger(max) || max < 1) fail(WHERE, 'voices.max must be a whole number >= 1');
  return {
    master: {
      volume: num(master, 'volume', WHERE),
      lowpassHz: num(master, 'lowpassHz', WHERE),
      compressor: dynamics(rec(master, 'compressor', WHERE), `${WHERE} master.compressor`),
      limiter: dynamics(rec(master, 'limiter', WHERE), `${WHERE} master.limiter`),
    },
    voices: { max, lookahead: num(voices, 'lookahead', WHERE) },
    variation: {
      pitchCents: num(variation, 'pitchCents', WHERE),
      gain: num(variation, 'gain', WHERE),
      timing: num(variation, 'timing', WHERE),
    },
    scale: numbers(raw.scale, 'scale'),
    topFruits,
    gameOverNotes: numbers(raw.gameOverNotes, 'gameOverNotes'),
    sounds: parsed as AudioTuning['sounds'],
  };
}
