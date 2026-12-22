import { BLOCK_SKINS } from '../content';
import themesJson from '../../data/trail/themes.json';
import trailJson from '../../data/trail/trail.json';
import {
  SCENERY_KINDS,
  STYLE_IDS,
  ZONES,
  type LookDef,
  type Pace,
  type Palette,
  type PathKind,
  type Range,
  type StyleDef,
  type StyleId,
  type Theme,
  type ThemeLibrary,
  type WaterPlan,
} from './types';

export interface TrailTables {
  /** Distance between two levels along the trail at normal depth, CSS pixels. */
  stepPx: number;
  nodePx: number;
  /** Smallest node, so a tap target stays big enough even when far. */
  minNodePx: number;
  roadPx: number;
  depth: { far: number; mid: number; near: number };
  milestone: { every: number; scale: number };
  boss: { scale: number };
  /** The gate between two worlds: the straight bit of path it spans and its box. */
  gate: { gapPx: number; width: number; height: number };
  /** How far the path may swing from the middle, and the air kept between path lanes. */
  /** The air kept between path lanes. */
  column: { clearPx: number };
  /** Air kept around scenery, and the spacing of the spots it is placed on. */
  scenery: { gapPx: number; spacing: number };
  library: ThemeLibrary;
  /** The worlds, in order. The trail ends after the last one. */
  worlds: Theme[];
}

const fail = (msg: string, where = 'data/trail'): never => {
  throw new Error(`${where}: ${msg}`);
};
const isColor = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const obj = (v: unknown, name: string): Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : fail(`${name} must be an object`);
const num = (o: Record<string, unknown>, key: string, min: number, max = Infinity): number => {
  const v = o[key];
  return typeof v === 'number' && v >= min && v <= max
    ? v
    : fail(
        `${key} must be a number from ${String(min)}${max < Infinity ? ` to ${String(max)}` : ''}`,
      );
};
const range = (v: unknown, name: string): Range => {
  if (!Array.isArray(v) || v.length !== 2 || typeof v[0] !== 'number' || typeof v[1] !== 'number')
    return fail(`${name} must be [low, high]`);
  return v[0] > v[1] ? fail(`${name}: low is above high`) : [v[0], v[1]];
};
const oneOf = <T extends string>(list: readonly T[], v: unknown, name: string): T =>
  list.find((x) => x === v) ?? fail(`${name}: unknown "${String(v)}"`);

const KINDS: readonly PathKind[] = ['waves', 'lanes', 'curls', 'pipes'];
const NEEDS: Record<PathKind, string[]> = {
  waves: ['amp', 'radius'],
  lanes: ['lean', 'radius', 'lane', 'ledge'],
  curls: ['loopR', 'loopV', 'run', 'sway', 'radius'],
  pipes: ['run', 'rise', 'corner'],
};

function parseStyle(raw: unknown, id: string, minDepth: number): StyleDef {
  const o = obj(raw, `style ${id}`);
  const kind = oneOf(KINDS, o.kind, `style ${id} kind`);
  const p = obj(o.params, `style ${id} params`);
  const params: Record<string, Range> = {};
  for (const key of NEEDS[kind]) params[key] = range(p[key], `style ${id} ${key}`);
  if (p.dip !== undefined) params.dip = range(p.dip, `style ${id} dip`);
  const paceRaw = obj(o.pace, `style ${id} pace`);
  const pace: Pace =
    paceRaw.kind === 'islands'
      ? {
          kind: 'islands',
          island: range(paceRaw.island, 'island'),
          jump: num(paceRaw, 'jump', 1, 4),
          tight: num(paceRaw, 'tight', 0.6, 1.2),
        }
      : { kind: 'even' };
  const depths = o.depths;
  if (
    !Array.isArray(depths) ||
    depths.length < 2 ||
    !depths.every((d) => typeof d === 'number' && d >= minDepth && d <= 1.5)
  )
    return fail(
      `style ${id}: depths need 2 or more numbers, none below ${String(minDepth)} (tap target)`,
    );
  return { kind, params, pace, depths: depths as number[] };
}

function parseLook(raw: unknown, id: string): LookDef {
  const o = obj(raw, `look ${id}`);
  const layers = o.layers;
  if (!Array.isArray(layers) || layers.length === 0) return fail(`look ${id} needs layers`);
  return {
    id,
    width: num(o, 'width', 0.6, 2),
    layers: layers.map((l) => {
      const x = obj(l, `look ${id} layer`);
      const d = x.dash;
      const dash =
        Array.isArray(d) && d.length === 2 && typeof d[0] === 'number' && typeof d[1] === 'number'
          ? ([d[0], d[1]] as [number, number])
          : undefined;
      return {
        w: num(x, 'w', 0.05, 8),
        color: typeof x.color === 'string' ? x.color : fail(`look ${id}: layer needs a colour`),
        ...(dash ? { dash } : {}),
        ...(x.cap === 'butt'
          ? { cap: 'butt' as const }
          : x.cap === 'round'
            ? { cap: 'round' as const }
            : {}),
        ...(typeof x.o === 'number' ? { o: x.o } : {}),
      };
    }),
  };
}

function parsePalette(raw: unknown): Palette {
  const o = obj(raw, 'palette');
  const col = (k: string): string => (isColor(o[k]) ? o[k] : fail(`palette.${k} must be #rrggbb`));
  const three = (k: string): [string, string, string] => {
    const v = o[k];
    return Array.isArray(v) && v.length === 3 && v.every(isColor)
      ? (v as [string, string, string])
      : fail(`palette.${k} needs 3 colours`);
  };
  return {
    ink: col('ink'),
    todo: col('todo'),
    done: col('done'),
    node: col('node'),
    ground: three('ground'),
    water: three('water'),
    shore: col('shore'),
    wood: col('wood'),
    sign: col('sign'),
    backdrop: col('backdrop'),
    jar: col('jar'),
  };
}

function parseWater(raw: unknown, id: string): WaterPlan {
  const o = obj(raw, `world ${id} water`);
  const at = o.at;
  if (!Array.isArray(at) || !at.every((v) => typeof v === 'number' && v > 0.1 && v < 0.9))
    return fail(`world ${id}: water.at must list places between 0.1 and 0.9`);
  const streams = num(o, 'streams', 0, 3);
  const inlets = num(o, 'inlets', 0, 3);
  if (streams + inlets > at.length)
    fail(`world ${id}: water.at needs a place per stream and inlet`);
  return {
    sea: o.sea === 'left' || o.sea === 'right' ? o.sea : null,
    streams,
    inlets,
    pond: o.pond === true,
    half: num(o, 'half', 8, 40),
    at: at as number[],
  };
}

function parseScenery(raw: unknown, id: string): Theme['scenery'] {
  const o = obj(raw, `world ${id} scenery`);
  const items: Theme['scenery']['items'] = {};
  for (const [k, v] of Object.entries(obj(o.items, `world ${id} scenery.items`))) {
    const x = obj(v, `world ${id} item ${k}`);
    items[oneOf(SCENERY_KINDS, k, 'scenery kind')] = {
      r: num(x, 'r', 6, 60),
      on: oneOf(ZONES, x.on, `world ${id} item ${k} on`),
      w: num(x, 'w', 0),
      patch: num(x, 'patch', -1, 1),
    };
  }
  const marks = o.landmarks;
  if (!Array.isArray(marks)) return fail(`world ${id}: scenery.landmarks must be a list`);
  return {
    density: num(o, 'density', 0, 1),
    mark: oneOf(SCENERY_KINDS, o.mark, `world ${id} mark`),
    items,
    landmarks: marks.map((m) => {
      const x = obj(m, `world ${id} landmark`);
      return {
        kind: oneOf(SCENERY_KINDS, x.kind, `world ${id} landmark kind`),
        r: num(x, 'r', 20, 70),
        on: oneOf(ZONES, x.on, `world ${id} landmark on`),
        at: num(x, 'at', 1, 30),
      };
    }),
  };
}

export function parseTrail(raw: unknown, themesRaw: unknown = themesJson): TrailTables {
  const r = obj(raw, 'file');
  const depth = obj(r.depth, 'depth');
  const milestone = obj(r.milestone, 'milestone');
  const gate = obj(r.gate, 'gate');
  const column = obj(r.column, 'column');
  const scenery = obj(r.scenery, 'scenery');
  const nodePx = num(r, 'nodePx', 30);
  const minNodePx = num(r, 'minNodePx', 40);
  const far = num(depth, 'far', 0.3, 1);
  if (nodePx * far < minNodePx) fail('nodePx times depth.far is below minNodePx (tap target)');
  const th = obj(themesRaw, 'themes file');
  const minDepth = minNodePx / nodePx;
  const stylesRaw = obj(th.styles, 'styles');
  const styles = {} as Record<StyleId, StyleDef>;
  for (const id of STYLE_IDS) styles[id] = parseStyle(stylesRaw[id], id, minDepth);
  const looksRaw = obj(th.looks, 'looks');
  const looks: Record<string, LookDef> = {};
  for (const [id, l] of Object.entries(looksRaw)) looks[id] = parseLook(l, id);
  const library: ThemeLibrary = { styles, looks };
  if (!Array.isArray(th.worlds) || th.worlds.length < 1) fail('at least one world needed');
  const lookOf = (id: string, v: unknown) =>
    looks[typeof v === 'string' ? v : ''] ?? fail(`world ${id}: unknown look ${String(v)}`);
  const worlds = (th.worlds as unknown[]).map((x): Theme => {
    const o = obj(x, 'world');
    const id = typeof o.id === 'string' ? o.id : fail('world needs an id');
    const style = oneOf(STYLE_IDS, o.style, `world ${id} style`);
    return {
      id,
      block: oneOf(BLOCK_SKINS, o.block, `world ${id} block`),
      name: `trail.theme.${id}`,
      style,
      def: styles[style],
      look: lookOf(id, o.look),
      bridge: lookOf(id, o.bridge),
      half: num(o, 'half', 80, 180),
      shift: num(o, 'shift', -60, 60),
      palette: parsePalette(o.palette),
      water: parseWater(o.water, id),
      scenery: parseScenery(o.scenery, id),
    };
  });
  return {
    stepPx: num(r, 'stepPx', 60),
    nodePx,
    minNodePx,
    roadPx: num(r, 'roadPx', 4),
    depth: { far, mid: num(depth, 'mid', far, 2), near: num(depth, 'near', 1, 2) },
    milestone: { every: num(milestone, 'every', 2), scale: num(milestone, 'scale', 1) },
    boss: { scale: num(obj(r.boss, 'boss'), 'scale', 1) },
    gate: {
      gapPx: num(gate, 'gapPx', 120),
      width: num(gate, 'width', 80),
      height: num(gate, 'height', 30),
    },
    column: {
      clearPx: num(column, 'clearPx', 60, 200),
    },
    scenery: { gapPx: num(scenery, 'gapPx', 4), spacing: num(scenery, 'spacing', 20, 120) },
    library,
    worlds,
  };
}

export const trailTables = parseTrail(trailJson);
