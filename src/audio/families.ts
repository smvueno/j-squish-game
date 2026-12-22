import type { SoundName } from '../content';

/** The sound families the tuning panel mixes, and the sounds each one holds. */
export const FAMILIES = {
  throw: ['throw', 'release'],
  impacts: ['land', 'impact', 'crateCrack', 'crateBreak', 'sandCrack', 'sandBreak'],
  squish: ['squish'],
  merge: ['merge'],
  big: ['reward', 'watermelon'],
  danger: ['danger'],
  tick: ['tick'],
  power: ['bubble', 'radish', 'cabbage', 'pea', 'tomato', 'potato', 'onion'],
} as const satisfies Record<string, readonly SoundName[]>;

export type FamilyName = keyof typeof FAMILIES;

export const isFamily = (name: string): name is FamilyName => name in FAMILIES;

/** Level multiplier of every sound: 1 unless its family was turned. Menu taps and game over stay at 1. */
export function levelTable(levels: Partial<Record<FamilyName, number>>): Map<SoundName, number> {
  const out = new Map<SoundName, number>();
  for (const [family, sounds] of Object.entries(FAMILIES)) {
    const v = levels[family as FamilyName];
    if (v !== undefined) for (const s of sounds) out.set(s, v);
  }
  return out;
}
