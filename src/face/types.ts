import type { Situation } from '../art';

/** How to draw one fruit this frame. Objects are reused between frames; copy what you keep. */
export interface FacePose {
  id: number;
  tier: number;
  situation: Situation;
  /** Direction of the squash in world space, radians, y up. */
  axis: number;
  /** Scale along the axis and across it. Both 1 = round. Includes the merge pop. */
  along: number;
  across: number;
  /** False while a merged fruit waits for the two parents to pull together. */
  visible: boolean;
}

/** A fruit that is being pulled into a merge. Reused between frames. */
export interface Ghost {
  tier: number;
  x: number;
  y: number;
  scale: number;
}

export interface FaceDriver {
  /** Advance by dt seconds (render time) given the latest snapshot and the events since last call. */
  update(
    dt: number,
    snapshot: import('../sim').Snapshot,
    events: readonly import('../sim').SimEvent[],
  ): void;
  readonly poses: readonly FacePose[];
  readonly ghosts: readonly Ghost[];
}
