import { fruitChain, type Tuning } from '../content';
import { bodyFor, launchSpot, limitLaunch, predictPath, type Snapshot, type Solid } from '../sim';
import type { Follower } from './follow';

/** Ticks of flight the aim guide shows at most. */
const PATH_TICKS = 100;

export interface AimDeps {
  tuning: () => Tuning;
  snapshot: () => Snapshot;
  held: Follower;
  flick: () => { vx: number; vy: number };
  showLine: () => boolean;
}

/** Where the held fruit is, where a throw would go, and whether the last thrown fruit has cleared the way. */
export function createAim(d: AimDeps) {
  const heldRadius = () => fruitChain[d.snapshot().current]?.radius ?? 0;
  /** The pile as the launch rules see it, rebuilt when the snapshot changes. */
  let pile: Solid[] = [];
  let pileTick = -1;
  const bodies = () => {
    const snap = d.snapshot();
    if (pileTick !== snap.tick) {
      pile = snap.fruits.map((f) => ({
        x: f.x,
        y: f.y,
        radius: fruitChain[f.tier]?.radius ?? 0,
      }));
      pileTick = snap.tick;
    }
    return pile;
  };
  /** Where the held fruit is drawn and released: its spring position kept inside the throwing area. */
  const heldSpot = () => launchSpot(d.tuning(), bodies(), heldRadius(), d.held.x, d.held.y);
  return {
    heldSpot,
    /** The area without the pile, for where the spring is aimed. */
    areaSpot: (x: number, y: number) => launchSpot(d.tuning(), [], heldRadius(), x, y),
    /** A new run: forget the pile. */
    reset() {
      pileTick = -1;
    },
    /** Whether the fruit just thrown has moved clear of where the next one is held. */
    thrownClear(thrownId: number | null): boolean {
      if (thrownId === null) return true;
      const gone = d.snapshot().fruits.find((f) => f.id === thrownId);
      if (!gone) return true;
      const at = heldSpot();
      const need = (fruitChain[gone.tier]?.radius ?? 0) + heldRadius() + 0.05;
      return Math.hypot(gone.x - at.x, gone.y - at.y) >= need;
    },
    /** Where the held fruit is and the path it would fly if let go now, limited like the sim limits it. */
    view(scale: number) {
      const tuning = d.tuning();
      const at = heldSpot();
      const f = d.flick();
      const v = limitLaunch(tuning.launch, f.vx, f.vy);
      const path = predictPath(
        tuning,
        at,
        heldRadius(),
        v,
        bodies(),
        PATH_TICKS,
        bodyFor(fruitChain, tuning, d.snapshot().current),
      );
      return {
        x: at.x,
        y: at.y,
        tier: d.snapshot().current,
        trapped: d.snapshot().currentTrapped ?? 0,
        scale,
        path: d.showLine() ? path : [],
      };
    },
  };
}
