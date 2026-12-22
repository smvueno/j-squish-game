import { genTables } from '../levelgen';
import { trailTables, type TrailTables } from './tables';
import type { Theme } from './types';

/** How many worlds the trail has. Everything after the last one is "coming soon". */
export const worldCount = (t: TrailTables = trailTables): number => t.worlds.length;

/** The last level on the trail: the boss of the last world. */
export const lastLevel = (t: TrailTables = trailTables): number =>
  t.worlds.length * genTables.worldLength;

/** The theme of a world, from data/trail/themes.json. Worlds past the last one use the last theme. */
export function themeFor(world: number, t: TrailTables = trailTables): Theme {
  const i = Math.min(Math.max(world, 1), t.worlds.length) - 1;
  return t.worlds[i] as Theme;
}
