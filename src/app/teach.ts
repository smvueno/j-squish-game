import type { GameStorage } from '../storage';
import type { Hints } from '../screens';

export interface TeachDeps {
  hints: Hints;
  storage: Pick<GameStorage, 'seen' | 'markSeen'>;
  /** Page y of the dashed line and page x of the jar's right wall (the hint's label sits on top of the line, inside the jar), or null when the game has none. */
  lineTop: () => { y: number; right: number } | null;
}

export type StartKind = 'level1' | 'endless' | 'other';

/** How many weak hits on blocks get the "harder" picture, ever. */
const WEAK_HINTS = 4;

/**
 * What a new player is told, once each: how to throw and merge (level 1 and the first endless game,
 * gone with the first throw), that a block wants a harder throw (a picture, a few times).
 */
export function createTeach(d: TeachDeps) {
  let showing: string | null = null;
  const stop = () => {
    showing = null;
    d.hints.hidePlay();
  };
  return {
    /** A level or an endless game begins. */
    start(kind: StartKind) {
      d.hints.hideAll();
      showing = null;
      const id = kind === 'level1' ? 'play.level' : kind === 'endless' ? 'play.endless' : null;
      if (id === null || d.storage.seen(id)) return;
      showing = id;
      d.hints.showPlay(d.lineTop);
    },
    /** The player threw a fruit: the first-play hint has done its job. */
    threw() {
      if (showing === null) return;
      d.storage.markSeen(showing);
      stop();
    },
    /** A block was hit too softly, at this page spot. */
    weakHit(at: { x: number; y: number }) {
      for (let i = 1; i <= WEAK_HINTS; i++) {
        const id = `block.harder.${String(i)}`;
        if (d.storage.seen(id)) continue;
        d.storage.markSeen(id);
        d.hints.harder(at.x, at.y);
        return;
      }
    },
    /** The level is decided: no more throws to teach, so the hint goes (it stays unseen if nothing was thrown). */
    over() {
      if (showing === null) return;
      showing = null;
      d.hints.hidePlay();
    },
    /** Off the playing screen: the hint stays unseen so the next first game shows it. */
    leave() {
      showing = null;
      d.hints.hideAll();
    },
  };
}
