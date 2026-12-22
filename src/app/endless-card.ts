import type { ShowCard } from './finish-flow';

/**
 * The endless result card as the finish show drives it: the final score counts up, and the moment
 * it passes the old best is celebrated once. Endless has no stars.
 */
export function endlessCard(
  score: number,
  oldBest: number,
  show: (n: number) => void,
  onNewBest: () => void,
): ShowCard {
  let cheered = false;
  const progress = (k: number) => {
    const n = Math.round(score * k);
    show(n);
    if (!cheered && n > oldBest) {
      cheered = true;
      onNewBest();
    }
  };
  return {
    progress,
    star: () => undefined,
    settle: () => {
      progress(1);
    },
  };
}
