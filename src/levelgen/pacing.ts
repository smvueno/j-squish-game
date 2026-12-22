import { genTables } from './tables';
import type { Curve, GenTables, Wave } from './types';

export function waveOf(n: number, t: GenTables = genTables): Wave {
  if (n % t.worldLength === 0) return 'boss';
  const { pattern } = t.difficulty.waves;
  return pattern[(n - 1) % pattern.length] ?? 'easy';
}

export const worldOf = (n: number, t: GenTables = genTables): number =>
  Math.floor((n - 1) / t.worldLength) + 1;

/** How crowded level `n` is: see GenTables.rush. */
export function rushOf(n: number, t: GenTables = genTables): number {
  const { from, worlds, setPieces, setPiece } = t.rush;
  const full = worlds[Math.min(worldOf(n, t), worlds.length) - 1] ?? 0;
  if (n === t.lastLevel) return 0;
  if (setPieces.includes(n)) return full + setPiece;
  const inWorld = ((n - 1) % t.worldLength) / Math.max(1, t.worldLength - 1);
  return full * Math.max(0, (inWorld - from) / (1 - from));
}

/** The power-up level `n` introduces: the new one of a world, on its first level. */
export function newPowerupAt(n: number, t: GenTables = genTables) {
  return (n - 1) % t.worldLength === 0 ? (t.powerups[worldOf(n, t) - 1] ?? null) : null;
}

export const isMilestone = (n: number, t: GenTables = genTables): boolean =>
  t.difficulty.milestones.levels.includes(n);

/** Difficulty 0 to 1: a ramp through each world, a step per world, plus the wave offset. */
export function difficultyOf(n: number, t: GenTables = genTables): number {
  const d = t.difficulty;
  const inWorld = ((n - 1) % t.worldLength) / Math.max(1, t.worldLength - 1);
  const wave = waveOf(n, t);
  const offset = wave === 'boss' ? d.boss : isMilestone(n, t) ? d.milestones.offset : d.waves[wave];
  const raw = d.start + (d.end - d.start) * inWorld + d.perWorld * (worldOf(n, t) - 1) + offset;
  return Math.round(Math.min(1, Math.max(0, raw)) * 1000) / 1000;
}

/** The score multiplier of level `n`: its world's curve at the level's place in the world, in steps of 0.1. */
export function scoreMultOf(n: number, t: GenTables = genTables): number {
  const curve = t.scoreCurves[(worldOf(n, t) - 1) % t.scoreCurves.length];
  if (!curve) throw new Error('generator.json needs at least one scoreCurves entry');
  const inWorld = ((n - 1) % t.worldLength) / Math.max(1, t.worldLength - 1);
  const raw = curve.start + (curve.end - curve.start) * inWorld ** curve.shape;
  return Math.round(raw * 10) / 10;
}

export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;

/** The value of a curve at level `n`: straight between its points, flat past the last. */
export function curveAt(curve: Curve, n: number): number {
  const i = curve.findIndex((p) => p.level > n);
  const b = curve[i < 0 ? curve.length - 1 : i];
  const a = curve[i < 0 ? curve.length - 1 : i - 1] ?? b;
  if (!a || !b) throw new Error('a curve needs a point');
  return a === b ? b.x : lerp(a.x, b.x, (n - a.level) / (b.level - a.level));
}

/** The length level `n` aims at, in seconds, and the window its bot median must fall in. */
export function lengthOf(n: number, t: GenTables = genTables) {
  const { points, breakShare } = t.length;
  const at = (key: 'easy' | 'hard' | 'min' | 'max') =>
    curveAt(
      points.map((p) => ({ level: p.level, x: p[key] })),
      n,
    );
  const min = at('min');
  return {
    aim: lerp(at('easy'), at('hard'), difficultyOf(n, t)),
    min,
    breakMin: min * breakShare,
    max: at('max'),
  };
}
