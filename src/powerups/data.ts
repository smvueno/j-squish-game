import { fail, isRecord, num, rec } from '../content';
import powerupsJson from '../../data/powerups/powerups.json';

export const POWERUP_IDS = ['radish', 'cabbage', 'pea', 'tomato', 'potato', 'onion'] as const;
export type PowerupId = (typeof POWERUP_IDS)[number];

/** What the player taps after arming one: a spot in the jar or a fruit. */
export type Aim = 'spot' | 'fruit';
const AIMS: readonly Aim[] = ['spot', 'fruit'];

export interface PowerupInfo {
  id: PowerupId;
  aim: Aim;
  /** The power-up's own numbers, see data/powerups/MAP.md. */
  tune: Readonly<Record<string, number>>;
}

export interface PowerupData {
  slots: number;
  offer: { everyMerges: number };
  byId: Record<PowerupId, PowerupInfo>;
}

/** The numbers each power-up needs (see data/powerups/MAP.md). */
const NEEDS: Record<PowerupId, readonly string[]> = {
  radish: ['radius', 'impulse', 'lift', 'weightExponent', 'maxSpeed', 'falloff', 'graceSeconds'],
  cabbage: ['speed', 'seconds', 'clump', 'releaseSpeed', 'settleSeconds', 'graceSeconds'],
  pea: [],
  tomato: ['radius', 'range', 'seconds', 'speed', 'steer', 'weightExponent'],
  potato: [],
  onion: ['smallKinds', 'rippleSpeed'],
};

const isId = (v: unknown): v is PowerupId => POWERUP_IDS.some((id) => id === v);
const isAim = (v: unknown): v is Aim => AIMS.some((a) => a === v);

export function parsePowerups(raw: unknown): PowerupData {
  const where = 'data/powerups/powerups.json';
  if (!isRecord(raw) || !Array.isArray(raw.powerups))
    fail(where, 'expected { slots, offer, powerups: [...] }');
  const o = rec(raw, 'offer', where);
  const offer = { everyMerges: num(o, 'everyMerges', where) };
  const slots = num(raw, 'slots', where);
  if (offer.everyMerges < 1) fail(where, 'everyMerges must be at least 1');
  if (slots < 1) fail(where, 'slots must be at least 1');
  const found = new Map<PowerupId, PowerupInfo>();
  for (const p of raw.powerups) {
    if (!isRecord(p) || !isId(p.id)) fail(where, `unknown power-up ${JSON.stringify(p)}`);
    if (!isAim(p.aim)) fail(where, `${p.id}.aim must be spot or fruit`);
    const t = rec(p, 'tune', where);
    const tune: Record<string, number> = {};
    for (const k of NEEDS[p.id]) tune[k] = num(t, k, `${where} ${p.id}.tune`);
    found.set(p.id, { id: p.id, aim: p.aim, tune });
  }
  const byId = Object.fromEntries(
    POWERUP_IDS.map((id) => [id, found.get(id) ?? fail(where, `missing ${id}`)]),
  ) as Record<PowerupId, PowerupInfo>;
  return { slots, offer, byId };
}

export const powerupData = parsePowerups(powerupsJson);

/**
 * The tuning panel's Power-ups values by target: "radish.radius" scales that number of the data,
 * "offer.everyMerges" is the merge count itself. Missing means the data's own number. Levels always
 * use the canonical ones (data/tuning/canonical.json).
 */
export type PowerSettings = Readonly<Record<string, number>>;

/** The settings of the shipped data: every number as data/powerups/powerups.json has it. */
export const NO_SETTINGS: PowerSettings = {};

/** One number of a power-up's tuning, with the panel's scale for it (checked at load). */
export function tuneOf(id: PowerupId, key: string, settings: PowerSettings = NO_SETTINGS): number {
  const v = powerupData.byId[id].tune[key];
  if (v === undefined) throw new Error(`${id}.tune.${key} is not a known setting`);
  return v * (settings[`${id}.${key}`] ?? 1);
}

/** Merges between two arrivals (the data's, or the panel's). */
export function everyMerges(settings: PowerSettings = NO_SETTINGS): number {
  return Math.max(1, Math.round(settings['offer.everyMerges'] ?? powerupData.offer.everyMerges));
}
