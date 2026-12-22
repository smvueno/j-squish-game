import { playableLevel } from '../levelgen';
import type { LevelRecord } from '../progression';
import { firstLevelOf, themeFor, worldCount, worldOf } from '../trail';
import { createWorldEntry, type WorldEntryInfo } from '../screens';
import type { LevelsDeps } from './levels-types';

/**
 * The world `n` opens for the first time: a later world than the first, at its first level, never
 * played and not greeted before. Null otherwise.
 */
export function newWorldAt(
  n: number,
  record: LevelRecord | null,
  seen: (id: string) => boolean,
): number | null {
  const world = worldOf(n);
  if (world < 2 || world > worldCount() || n !== firstLevelOf(world)) return null;
  return record || seen(seenId(world)) ? null : world;
}

const seenId = (world: number) => `world-${String(world)}`;

function infoFor(world: number): WorldEntryInfo {
  const mult = (n: number) => playableLevel(n).def.scoreMult;
  return {
    world,
    theme: themeFor(world),
    from: mult(firstLevelOf(world)),
    to: mult(firstLevelOf(world + 1) - 1),
  };
}

/** Puts the new-world moment before level `n` when it opens a world; else goes straight on. */
export function createWorldGreet(d: Pick<LevelsDeps, 'host' | 'storage' | 'store' | 'stage'>) {
  const entry = createWorldEntry(d.host);
  return {
    before(n: number, then: () => void) {
      const world = newWorldAt(n, d.store.record(n), (id) => d.storage.seen(id));
      if (world === null) {
        then();
        return;
      }
      d.stage.cue('worldEnter');
      // Seen only once the player goes on: a moment cut off (an update, leaving) comes again.
      entry.show(infoFor(world), () => {
        d.storage.markSeen(seenId(world));
        then();
      });
    },
    hide: entry.hide,
  };
}
