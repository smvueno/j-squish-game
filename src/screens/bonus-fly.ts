import { num, t } from '../text';
import { el } from './dom';

export interface BonusPoint {
  x: number;
  y: number;
}

/** Seconds a bonus number stands at its fruit, and then flies (feel data, read at each use). */
export interface BonusTiming {
  numberHold: number;
  numberFlight: number;
}

/** A number pops up to full size in this share of its hold, then stands still to be read. */
const POP_SHARE = 0.45;

const quad = (a: number, b: number, c: number, u: number) =>
  (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;

export interface BonusFly {
  /**
   * A "+points" number pops out at `from` (page point) and flies to the score; `landed` runs when it
   * arrives. `size` in pixels fits it to a crowd; without it, more points make a bigger number.
   */
  fly(from: BonusPoint, points: number, landed: () => void, size?: number): void;
  /** The whole bonus as one big number at `at` for `seconds`; it fades by itself. */
  total(at: BonusPoint, points: number, seconds: number): void;
  /** Every number still on its way lands at once (each `landed` runs). */
  land(): void;
  /** Every number goes away; no `landed` runs. */
  clear(): void;
}

/**
 * The end-of-level bonus numbers: each leftover fruit's points leave it as a sticker number and fly
 * in an arc to the score. Nothing here takes a tap.
 */
export function createBonusFly(target: () => BonusPoint | null, timing: BonusTiming): BonusFly {
  const live = new Set<{ stop(): void; land(): void }>();
  let sum: HTMLElement | null = null;

  return {
    fly(from, points, landed, size = Math.min(58, 22 + Math.sqrt(points) * 2.8)) {
      const to = target();
      const node = el('div', 'bonus-fly', `+${num(points)}`);
      // Bigger bonuses are bigger numbers: a melon should feel like more than a cherry.
      node.style.setProperty('--size', `${String(size)}px`);
      node.style.left = `${String(from.x)}px`;
      node.style.top = `${String(from.y)}px`;
      document.body.append(node);
      let done = false;
      let anim: Animation | null = null;
      const handle = {
        stop() {
          anim?.cancel();
          node.remove();
          live.delete(handle);
        },
        land() {
          if (done) return;
          done = true;
          handle.stop();
          landed();
        },
      };
      live.add(handle);
      const dx = (to?.x ?? from.x) - from.x;
      const dy = (to?.y ?? from.y - 200) - from.y;
      const hold = timing.numberHold * 1000;
      const flight = Math.max(1, timing.numberFlight * 1000);
      const total = hold + flight;
      const steps = 24;
      const frames: Keyframe[] = [];
      for (let i = 0; i <= steps; i++) {
        const at = i / steps;
        const ms = at * total;
        const up = Math.min(1, ms / Math.max(1, hold * POP_SHARE));
        let x = 0;
        let y = -18 * up;
        let s = 0.4 + 0.9 * up;
        if (ms > hold) {
          const u = (ms - hold) / flight;
          const e = u * u;
          x = quad(0, dx * 0.15, dx, e);
          y = quad(-18, dy * 0.55 - 40, dy, e);
          s = 1.3 - 0.85 * e;
        }
        frames.push({
          transform: `translate(-50%, -50%) translate(${String(x)}px, ${String(y)}px) scale(${String(s)})`,
          opacity: ms > total * 0.93 ? 0.2 : 1,
          offset: at,
        });
      }
      anim = node.animate(frames, { duration: total, fill: 'forwards', easing: 'linear' });
      void anim.finished.then(
        () => {
          handle.land();
        },
        () => undefined,
      );
    },
    total(at, points, seconds) {
      sum?.remove();
      const node = el('div', 'bonus-fly bonus-total', `+${num(points)}`);
      node.append(el('span', 'bonus-total-label', t('result.bonus')));
      node.style.left = `${String(at.x)}px`;
      node.style.top = `${String(at.y)}px`;
      node.style.setProperty('--for', `${String(seconds)}s`);
      node.addEventListener('animationend', (e) => {
        if (e.animationName === 'bonus-total-out') node.remove();
      });
      document.body.append(node);
      sum = node;
    },
    land() {
      for (const h of [...live]) h.land();
    },
    clear() {
      sum?.remove();
      sum = null;
      for (const h of [...live]) h.stop();
    },
  };
}
