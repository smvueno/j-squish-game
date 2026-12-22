/** What the held fruit shows this frame: its size (1 = full, 0 = gone) and whether the aim guide is drawn. */
export interface HandView {
  scale: number;
  aim: boolean;
}

/**
 * The player's hand. Open while a throw can be taken; the moment it cannot (the level is decided,
 * the last drop is spent) it closes for the rest of the run: the aim guide goes at once and the held
 * fruit shrinks away, so nothing follows the finger without throwing.
 */
export function createHand(putAwaySeconds: number) {
  let closedFor: number | null = null;
  return {
    reset() {
      closedFor = null;
    },
    closed: () => closedFor !== null,
    update(dt: number, open: boolean): HandView {
      if (closedFor === null && open) return { scale: 1, aim: true };
      closedFor = (closedFor ?? 0) + dt;
      const t = Math.min(1, closedFor / Math.max(putAwaySeconds, 1e-6));
      // Ease in: it lingers a moment, then drops away.
      return { scale: t >= 1 ? 0 : 1 - t * t, aim: false };
    },
  };
}
