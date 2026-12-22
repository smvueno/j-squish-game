import { fail, isRecord, num, rec } from '../content';
import botJson from '../../data/levels/bot.json';

const WEIGHTS = [
  'merge',
  'mergeTier',
  'neighbourMerge',
  'coverSmaller',
  'onBigger',
  'height',
  'dangerMargin',
  'danger',
  'smash',
  'smashGoal',
  'besideBlock',
  'target',
  'noise',
] as const;

export interface BotTuning {
  /** A run that has not ended by then counts as not cleared. */
  maxSeconds: number;
  /** Spots across the jar the bot scores before each throw. */
  candidates: number;
  /** Random aim error in world units, like a human finger. */
  aimJitter: number;
  /** Downward throw speed of a normal throw, and of a throw meant to crack a block. */
  throwDown: number;
  smashSpeed: number;
  weights: Record<(typeof WEIGHTS)[number], number>;
}

export function parseBotTuning(raw: unknown): BotTuning {
  const where = 'data/levels/bot.json';
  if (!isRecord(raw)) fail(where, 'expected an object');
  const w = rec(raw, 'weights', where);
  const weights = Object.fromEntries(
    WEIGHTS.map((k) => [k, num(w, k, where)]),
  ) as BotTuning['weights'];
  const t = {
    maxSeconds: num(raw, 'maxSeconds', where),
    candidates: num(raw, 'candidates', where),
    aimJitter: num(raw, 'aimJitter', where),
    throwDown: num(raw, 'throwDown', where),
    smashSpeed: num(raw, 'smashSpeed', where),
    weights,
  };
  if (t.candidates < 2) fail(where, 'candidates must be at least 2');
  return t;
}

export const botTuning = parseBotTuning(botJson);
