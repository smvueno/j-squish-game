import { fail, isRecord, num, rec } from '../content';
import type { GoalKind } from '../goals';
import { POWERUP_IDS, type PowerupId } from '../powerups';
import { RULE_IDS, type RuleId } from '../rules';
import generatorJson from '../../data/levels/generator.json';
import type { Band, Curve, GenTables, RuleSchedule } from './types';

const where = 'data/levels/generator.json';
const GOAL_KINDS = ['make', 'score', 'survive', 'clear', 'break'] as const;

const ruleId = (v: unknown): RuleId => {
  const id = RULE_IDS.find((r) => r === v);
  return id ?? fail(where, `unknown rule ${JSON.stringify(v)}`);
};

const list = (o: Record<string, unknown>, key: string): unknown[] => {
  const v = o[key];
  if (!Array.isArray(v)) fail(where, `${key} must be a list`);
  return v;
};

function band(raw: unknown, i: number): Band {
  const w = `${where} bands #${String(i)}`;
  if (!isRecord(raw)) fail(w, 'must be an object');
  const tiers = list(raw, 'goalTiers');
  const [lo, hi] = tiers;
  if (typeof lo !== 'number' || typeof hi !== 'number' || lo > hi)
    fail(w, 'goalTiers is [low, high]');
  const g = rec(raw, 'goals', w);
  const goals = Object.fromEntries(GOAL_KINDS.map((k) => [k, num(g, k, w)])) as Band['goals'];
  const boss = raw.bossTiers;
  const [bLo, bHi] = Array.isArray(boss) ? (boss as unknown[]) : [];
  if (boss !== undefined && (typeof bLo !== 'number' || typeof bHi !== 'number' || bLo > bHi))
    fail(w, 'bossTiers is [low, high]');
  return {
    ...(typeof bLo === 'number' && typeof bHi === 'number'
      ? { bossTiers: [bLo, bHi] as [number, number] }
      : {}),
    from: num(raw, 'from', w),
    spawnTiers: num(raw, 'spawnTiers', w),
    goalTiers: [lo, hi],
    goals,
  };
}

const numbers = (o: Record<string, unknown>): Record<string, number> =>
  Object.fromEntries(Object.keys(o).map((k) => [k, num(o, k, where)]));

function schedule(raw: unknown): RuleSchedule {
  if (!isRecord(raw)) fail(where, 'rules entries must be objects');
  const later = raw.later === undefined ? null : rec(raw, 'later', where);
  return {
    id: ruleId(raw.id),
    from: num(raw, 'from', where),
    chance: num(raw, 'chance', where),
    ...(raw.boss === true ? { boss: true as const } : {}),
    ...(raw.finale === undefined ? {} : { finale: numbers(rec(raw, 'finale', where)) }),
    ...(raw.always === undefined ? {} : { always: num(raw, 'always', where) }),
    ...(raw.debutGoal === undefined
      ? {}
      : {
          debutGoal: goalKind(raw.debutGoal),
        }),
    ...(later
      ? { later: { from: num(later, 'from', where), chance: num(later, 'chance', where) } }
      : {}),
    excludes: list(raw, 'excludes').map(ruleId),
  };
}

const goalKind = (v: unknown): GoalKind =>
  GOAL_KINDS.find((k) => k === v) ?? fail(where, `unknown goal kind ${JSON.stringify(v)}`);

function length(o: Record<string, unknown>): GenTables['length'] {
  const points = list(o, 'points').map((p) => {
    if (!isRecord(p)) fail(where, 'length points must be objects');
    const v = {
      level: num(p, 'level', where),
      easy: num(p, 'easy', where),
      hard: num(p, 'hard', where),
      min: num(p, 'min', where),
      max: num(p, 'max', where),
    };
    if (v.min > v.easy || v.easy > v.hard || v.hard > v.max)
      fail(where, 'length points: min <= easy <= hard <= max');
    return v;
  });
  if (points[0]?.level !== 1 || points.some((p, i) => p.level <= (points[i - 1]?.level ?? 0)))
    fail(where, 'length points start at level 1 and go up');
  return {
    breakShare: num(o, 'breakShare', where),
    fullSeconds: num(o, 'fullSeconds', where),
    minBreak: num(o, 'minBreak', where),
    points,
  };
}

function unlockOrder(raw: unknown[]): PowerupId[] {
  const ids = raw.map(
    (v) =>
      POWERUP_IDS.find((id) => id === v) ?? fail(where, `unknown power-up ${JSON.stringify(v)}`),
  );
  if (new Set(ids).size !== POWERUP_IDS.length || ids.length !== POWERUP_IDS.length)
    fail(where, 'powerups lists every power-up once');
  return ids;
}

function rush(o: Record<string, unknown>): GenTables['rush'] {
  const numbersIn = (key: string) =>
    list(o, key).map((x) => (typeof x === 'number' ? x : fail(where, `rush.${key} are numbers`)));
  const r = {
    from: num(o, 'from', where),
    worlds: numbersIn('worlds'),
    setPieces: numbersIn('setPieces'),
    setPiece: num(o, 'setPiece', where),
  };
  if (r.from <= 0 || r.from >= 1 || r.worlds.length === 0)
    fail(where, 'rush.from is a share of a world and rush.worlds lists at least one');
  return r;
}

const pair = (o: Record<string, unknown>, key: string) => {
  const p = rec(o, key, where);
  return { easy: num(p, 'easy', where), hard: num(p, 'hard', where) };
};

function curve(o: Record<string, unknown>, key: string): Curve {
  const points = list(o, key).map((p) => {
    if (!isRecord(p)) fail(where, `${key} points must be objects`);
    return { level: num(p, 'level', where), x: num(p, 'x', where) };
  });
  if (points[0]?.level !== 1 || points.some((p, i) => p.level <= (points[i - 1]?.level ?? 0)))
    fail(where, `${key} points start at level 1 and go up`);
  return points;
}

export function parseTables(raw: unknown): GenTables {
  if (!isRecord(raw)) fail(where, 'expected an object');
  const d = rec(raw, 'difficulty', where);
  const waves = rec(d, 'waves', where);
  const pattern = list(waves, 'pattern').map((p) =>
    p === 'easy' || p === 'hard' ? p : fail(where, 'wave pattern entries are easy or hard'),
  );
  const ms = rec(d, 'milestones', where);
  const m = rec(raw, 'maxRules', where);
  const v = rec(raw, 'verify', where);
  const limits = rec(raw, 'limits', where);
  const random = v.random === null ? null : rec(v, 'random', where);
  const bands = list(raw, 'bands').map(band);
  if (bands[0]?.from !== 1) fail(where, 'the first band must start at level 1');
  return {
    version: num(raw, 'version', where),
    worldLength: num(raw, 'worldLength', where),
    lastLevel: num(raw, 'lastLevel', where),
    paceSeconds: num(raw, 'paceSeconds', where),
    length: length(rec(raw, 'length', where)),
    intro: list(raw, 'intro').map(goalKind),
    powerups: unlockOrder(list(raw, 'powerups')),
    rush: rush(rec(raw, 'rush', where)),
    difficulty: {
      start: num(d, 'start', where),
      end: num(d, 'end', where),
      perWorld: num(d, 'perWorld', where),
      waves: { pattern, easy: num(waves, 'easy', where), hard: num(waves, 'hard', where) },
      boss: num(d, 'boss', where),
      milestones: {
        levels: list(ms, 'levels').map((x) =>
          typeof x === 'number' ? x : fail(where, 'milestone levels are numbers'),
        ),
        offset: num(ms, 'offset', where),
      },
    },
    efficiency: num(raw, 'efficiency', where),
    clearEfficiency: num(raw, 'clearEfficiency', where),
    pointsPerValue: num(raw, 'pointsPerValue', where),
    scoreCurves: list(raw, 'scoreCurves').map((c) => {
      if (!isRecord(c)) fail(where, 'scoreCurves entries must be objects');
      const curve = {
        start: num(c, 'start', where),
        end: num(c, 'end', where),
        shape: num(c, 'shape', where),
      };
      if (curve.start < 1 || curve.end < curve.start || curve.shape <= 0)
        fail(where, 'scoreCurves: start >= 1, end >= start, shape > 0');
      return curve;
    }),
    spawnSkew: pair(raw, 'spawnSkew'),
    bands,
    rules: list(raw, 'rules').map(schedule),
    maxRules: {
      easy: num(m, 'easy', where),
      hard: num(m, 'hard', where),
      boss: num(m, 'boss', where),
    },
    targetGap: num(raw, 'targetGap', where),
    verify: {
      runs: num(v, 'runs', where),
      minClearRate: num(v, 'minClearRate', where),
      maxAttempts: num(v, 'maxAttempts', where),
      random: random && {
        runs: num(random, 'runs', where),
        min: curve(random, 'min'),
        max: curve(random, 'max'),
      },
    },
    limits: { drops: curve(limits, 'drops'), time: num(limits, 'time', where) },
  };
}

export const genTables = parseTables(generatorJson);
