import type { BlockSkin } from '../content';

/** The scenery the screens know how to draw: world pieces, landmarks, and small ground marks. */
export const SCENERY_KINDS = [
  // Meadow
  'tree',
  'bush',
  'flowers',
  'fence',
  'hay',
  'reeds',
  'lily',
  'duck',
  'windmill',
  'barn',
  // Beach
  'palm',
  'umbrella',
  'towel',
  'castle',
  'shell',
  'crab',
  'boat',
  'buoy',
  'hut',
  'lighthouse',
  // Ground marks (no outline, never in the way)
  'tuft',
  'wave',
  'ripple',
] as const;
export type SceneryKind = (typeof SCENERY_KINDS)[number];

/** Where a piece of scenery may stand. "path" is land beside the path; "shore" is land at the water's edge. */
export const ZONES = ['land', 'shore', 'water', 'path'] as const;
export type Zone = (typeof ZONES)[number];

/** How a world's path is drawn up the screen. */
export const STYLE_IDS = [
  'rolling',
  'switchback',
  'meander',
  'curls',
  'arcs',
  'zigzag',
  'pipes',
  'islands',
] as const;
export type StyleId = (typeof STYLE_IDS)[number];

export type Range = [number, number];
export type PathKind = 'waves' | 'lanes' | 'curls' | 'pipes';
export type Pace =
  { kind: 'even' } | { kind: 'islands'; island: Range; jump: number; tight: number };

/** The generator of one path style: which walk, its numbers (ranges drawn from per move), pace and depths. */
export interface StyleDef {
  kind: PathKind;
  params: Record<string, Range>;
  pace: Pace;
  /** Depth scales a section may take (below 1 far away, above 1 close). */
  depths: number[];
}

/** One stroke of the road. Colour is a palette key, "body" (done or not yet) or "#rrggbb". */
export interface LookLayer {
  /** Width as a multiple of the road width. */
  w: number;
  color: string;
  dash?: [number, number];
  cap?: 'round' | 'butt';
  o?: number;
}
export interface LookDef {
  id: string;
  /** Road width multiple. */
  width: number;
  layers: LookLayer[];
}

export interface Palette {
  /** Outline colour of everything drawn. */
  ink: string;
  /** Road before and after it is walked. */
  todo: string;
  done: string;
  /** Node fill before it is cleared. */
  node: string;
  /** Ground: main colour, lighter fields, darker fields. */
  ground: [string, string, string];
  /** Water: deep, shallow, and the line where it meets the land. */
  water: [string, string, string];
  /** The land right at the water (wet sand, damp grass). */
  shore: string;
  /** Wood of bridges and piers. */
  wood: string;
  /** Gate sign colour. */
  sign: string;
  /** The dark colour behind menus and the play screen in this world: a dark tint of the world's own colour. */
  backdrop: string;
  /** The lighter tint of it inside the jar. */
  jar: string;
}

/** The water a world has. Streams cross the whole world; inlets come in from the sea; the sea fills one side. */
export interface WaterPlan {
  sea: 'left' | 'right' | null;
  streams: number;
  inlets: number;
  pond: boolean;
  /** Half the width of a stream or inlet. */
  half: number;
  /** Where along the world (0 to 1) the streams and inlets cross the path. */
  at: number[];
}

export interface SceneryItemDef {
  r: number;
  on: Zone;
  /** How often it is chosen among the kinds that fit a spot. */
  w: number;
  /** Grows in groups: 1 in one kind of patch (woods, palm groves), -1 in the other (flower beds, sunbathing spots), 0 anywhere. */
  patch: number;
}

export interface LandmarkDef {
  kind: SceneryKind;
  r: number;
  on: Zone;
  /** The level in the world (1 = its first) it stands beside. */
  at: number;
}

export interface Theme {
  id: string;
  /** What traps fruit in this world (its art, sounds and words). */
  block: BlockSkin;
  /** Text key of the world's name. */
  name: string;
  style: StyleId;
  def: StyleDef;
  look: LookDef;
  /** The road where it crosses water (a bridge or a pier). */
  bridge: LookDef;
  /** How far the path may swing from its middle, and how far that middle leans to one side. */
  half: number;
  shift: number;
  palette: Palette;
  water: WaterPlan;
  scenery: {
    /** Share of the free spots that get a piece (0 to 1). */
    density: number;
    items: Partial<Record<SceneryKind, SceneryItemDef>>;
    landmarks: LandmarkDef[];
    /** The small ground mark of this world (grass tufts, sand ripples). */
    mark: SceneryKind;
  };
}

export interface ThemeLibrary {
  styles: Record<StyleId, StyleDef>;
  looks: Record<string, LookDef>;
}
