import dailyGenJson from '../../data/levels/daily-gen.json';
import dailyJson from '../../data/levels/daily.json';
import {
  makeLevel,
  parseTables,
  parseVerified,
  type LevelDef,
  type PlayableLevel,
} from '../levelgen';

/** The generator tables of the daily pool: short levels, every goal and twist from the start. */
export const dailyTables = parseTables(dailyGenJson);

/** How many different daily levels there are: none comes back for this many days. */
export const poolSize = dailyTables.lastLevel;

/** Pool level `n` (1 to poolSize) as generated. The verify tool and the game both build it here. */
export function dailyDef(n: number, attempt = 0, t = dailyTables): LevelDef {
  const def = makeLevel(n, attempt, t);
  // Both worlds' looks take turns. Looks only: the physics does not depend on the world.
  const world = 1 + (n % 2);
  // Blocks come at the campaign's rate, so a short level asks for fewer of them.
  const goal =
    def.goal.kind === 'break'
      ? { ...def.goal, count: Math.round(def.goal.count * dailyGenJson.breakShare) }
      : def.goal;
  // The daily is no world: every power-up can arrive, as in endless.
  return { ...def, world, goal, powerups: [...t.powerups] };
}

/** A fingerprint of built levels, so any change to what they are built from asks for a new verify. */
export function defsHash(defs: readonly LevelDef[]): string {
  let h = 0x811c9dc5;
  for (const c of JSON.stringify(defs)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  return (h >>> 0).toString(16);
}

const verified = parseVerified(dailyJson, dailyTables);

/** The level of a calendar day (see dayNumber): the same for every player, only ever a verified one. */
export function dailyLevel(day: number): PlayableLevel {
  const n = 1 + (day % poolSize);
  const v = verified.get(n);
  if (!v) throw new Error(`Daily level ${String(n)} is not verified: run npm run daily:verify`);
  return { def: { ...dailyDef(n, v.attempt), limits: v.limits }, stars: v.stars, verified: true };
}
