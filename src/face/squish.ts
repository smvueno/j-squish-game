import type { FeelTuning } from '../content';

type Squish = FeelTuning['squish'];

/**
 * Squash of one fruit from the hit it received: `ratio` is impulse divided by its own mass (a speed).
 * Nothing below the dead zone, then a soft rise (c = u^2 / (u^2 + half^2)), capped by maxSquash, so a
 * heavy hit on a light fruit squashes a lot and the same hit on a heavy fruit hardly at all. The
 * maxSquash is what the Squish amount slider scales.
 */
export function squashFor(ratio: number, sq: Squish): number {
  const u = Math.max(0, ratio - sq.impactDead);
  if (u === 0) return 0;
  const c = (u * u) / (u * u + sq.impactHalf * sq.impactHalf);
  return sq.maxSquash * c;
}

/** Spring settings for the wobble after a hit: heavy fruit wobble slower, bigger hits wobble longer. */
export function wobbleFor(
  mass: number,
  amount: number,
  sq: Squish,
): { stiffness: number; damping: number } {
  const slow = Math.min(
    1,
    Math.max(sq.wobbleMassMin, (sq.massRef / Math.max(mass, 1e-6)) ** sq.wobbleMassExp),
  );
  const size = sq.maxSquash > 0 ? Math.min(1, amount / sq.maxSquash) : 0;
  return {
    stiffness: sq.stiffness * slow,
    damping: (sq.damping * Math.sqrt(slow)) / (1 + sq.wobbleGrow * size),
  };
}
