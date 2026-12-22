import { veg, vegSvg } from '../art';
import type { PowerupId } from '../powerups';
import { t } from '../text';
import { el } from './dom';
import type { PageBox, PagePoint } from './veg-fx';
import type { Tray } from './tray';

/** One vegetable arriving: where it pops out (the merge, a page point) and where it ends up. */
export interface ArrivalSpec {
  id: PowerupId;
  from: PagePoint;
  /** The slot it lands in, or null when every slot is full (it bonks the tray and tumbles away). */
  slot: number | null;
}

/** What the game does at each beat of an arrival (sound, ring, the slot showing its vegetable). */
export interface ArrivalBeats {
  /** It popped out, big, with its name. */
  revealed(): void;
  /** It starts to fly down. */
  flying(): void;
  /** It landed in its slot. */
  landed(slot: number): void;
  /** It hit the full bar. */
  bonked(): void;
  /** It is gone from the screen (seated, or tumbled out). */
  done(): void;
}

export interface Arrivals {
  play(spec: ArrivalSpec, beats: ArrivalBeats): void;
  /** Arrivals still on screen. */
  busy(): number;
  /** Removes everything at once. */
  clear(): void;
}

/** Width of the revealed vegetable (its body is about two thirds of it), CSS px. */
const BIG_PX = 112;
/** The pop, the beat it is held, the flight, and the tumble after a bonk, in ms. */
const POP_MS = 300;
const HOLD_MS = 520;
const FLIGHT_MS = 720;
const BOUNCE_MS = 340;
const TUMBLE_MS = 760;
/** How high the arc lifts above the start before it comes down, px. */
const LIFT_PX = 110;
const TRAIL = 4;

const quad = (a: number, b: number, c: number, u: number) =>
  (1 - u) * (1 - u) * a + 2 * (1 - u) * u * b + u * u * c;

/**
 * A power-up arriving without stopping the game. It pops out where the merge happened, big, with a
 * small sticker label of its name; then it flies in an arc down into its slot and lands with a
 * bounce. With every slot full it flies down the same way, bonks the bar, bounces off and tumbles out
 * of the screen. Nothing here takes a tap or a drag: the player keeps throwing the whole time.
 */
export function createArrivals(
  tray: Pick<Tray, 'slotRect'>,
  bounds: () => PageBox | null,
): Arrivals {
  const live = new Set<{ stop(): void }>();
  const calm = () => globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function play(spec: ArrivalSpec, beats: ArrivalBeats) {
    const name = t(`powerup.${spec.id}.name`);
    const root = el('div', 'arr');
    root.style.setProperty('--tint', veg.veg[spec.id]?.tint ?? '');
    const pic = el('div', 'arr-pic');
    const set = (face: 'acting' | 'ready' | 'idle') => {
      pic.innerHTML = vegSvg(veg, spec.id, face);
    };
    set('acting');
    const label = el('p', 'arr-label', t('arrive.new', { name }));
    const glow = el('div', 'arr-glow');
    root.append(glow, pic, label);
    const dots = Array.from({ length: calm() ? 0 : TRAIL }, () => el('div', 'arr-dot'));
    for (const d of dots) d.style.opacity = '0';
    const nodes = [...dots, root];
    const box = bounds();
    const margin = BIG_PX / 2 + 8;
    // Pop out inside the jar's play area, with room for the label under it.
    const sx = box
      ? Math.min(box.right - margin - 20, Math.max(box.left + margin + 20, spec.from.x))
      : spec.from.x;
    const sy = box
      ? Math.min(box.bottom - margin - 24, Math.max(box.top + margin, spec.from.y))
      : spec.from.y;
    for (const n of nodes) {
      Object.assign(n.style, {
        left: `${String(sx - BIG_PX / 2)}px`,
        top: `${String(sy - BIG_PX / 2)}px`,
      });
    }
    for (const d of dots) {
      d.style.width = `${String(BIG_PX * 0.5)}px`;
      d.style.height = d.style.width;
      d.style.marginLeft = `${String(BIG_PX * 0.25)}px`;
      d.style.marginTop = d.style.marginLeft;
    }
    document.body.append(...nodes);
    const anims: Animation[] = [];
    const handle = {
      stop() {
        for (const a of anims) a.cancel();
        for (const n of nodes) n.remove();
        live.delete(handle);
      },
    };
    live.add(handle);
    const run = (n: HTMLElement, frames: Keyframe[], o: KeyframeAnimationOptions) => {
      const a = n.animate(frames, { fill: 'forwards', ...o });
      anims.push(a);
      return a.finished.then(() => undefined);
    };
    const xf = (x: number, y: number, s: number, r = 0) =>
      `translate(${String(x)}px, ${String(y)}px) scale(${String(s)}) rotate(${String(r)}deg)`;

    void (async () => {
      try {
        // 1. Pop out, large, with its name; hold for a beat.
        beats.revealed();
        await run(
          root,
          [
            { opacity: 0, transform: xf(0, 10, 0.2, -12), offset: 0 },
            { opacity: 1, transform: xf(0, -8, 1.32, 6), offset: 0.55 },
            { opacity: 1, transform: xf(0, 0, 1.18, -3), offset: 0.8 },
            { opacity: 1, transform: xf(0, 0, 1.22, 0), offset: 1 },
          ],
          { duration: POP_MS, easing: 'ease-out' },
        );
        await run(
          root,
          [
            { opacity: 1, transform: xf(0, 0, 1.22, 0) },
            { opacity: 1, transform: xf(0, -4, 1.28, 0), offset: 0.5 },
            { opacity: 1, transform: xf(0, 0, 1.22, 0) },
          ],
          { duration: HOLD_MS, easing: 'ease-in-out' },
        );
        // 2. Fly down in an arc to its slot (or to the middle of the full bar).
        beats.flying();
        set('ready');
        const rect = tray.slotRect(spec.slot ?? 1);
        const tx = rect ? rect.left + rect.width / 2 : sx;
        const ty = rect ? rect.top + rect.height / 2 + (spec.slot === null ? -26 : 0) : sy + 300;
        const end = (rect ? rect.width : BIG_PX * 0.5) / BIG_PX;
        const dx = tx - sx;
        const dy = ty - sy;
        const bend = Math.min(sy, ty) - LIFT_PX - sy;
        const frames = (lag: number, size: number): Keyframe[] =>
          Array.from({ length: 19 }, (_, i) => {
            const u = Math.min(1, Math.max(0, i / 18 - lag));
            // Slow at the top of the arc, quick on the way down.
            const e = u * u * (3 - 2 * u) * 0.35 + u * u * 0.65;
            const s = (1.22 + (end - 1.22) * Math.min(1, e * 1.1)) * size;
            const wob = calm() ? 0 : Math.sin(u * Math.PI * 2) * 14;
            return {
              opacity: lag > 0 && u === 0 ? 0 : 1,
              transform: xf(quad(0, dx * 0.4, dx, e), quad(0, bend * 2, dy, e), s, wob),
              offset: i / 18,
            };
          });
        label.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 160,
          fill: 'forwards',
        });
        glow.remove();
        dots.forEach((d, i) => {
          d.innerHTML = '';
          d.className = 'arr-dot';
          const a = d.animate(
            frames((i + 1) * 0.06, 0.55 - i * 0.08).map((f) => ({
              ...f,
              opacity: f.opacity === 0 ? 0 : 0.5 - i * 0.1,
            })),
            { duration: FLIGHT_MS, fill: 'forwards' },
          );
          anims.push(a);
        });
        await run(root, frames(0, 1), { duration: FLIGHT_MS, easing: 'linear' });
        for (const d of dots) d.remove();

        if (spec.slot !== null) {
          // 3a. Landed: the slot shows it, bounces and glows; this copy is gone.
          beats.landed(spec.slot);
          handle.stop();
          beats.done();
          return;
        }
        // 3b. Bonk: the full bar shakes, the vegetable bounces off and tumbles out of the screen.
        beats.bonked();
        root.classList.add('sad');
        set('idle');
        const side = sx < (box ? (box.left + box.right) / 2 : sx) ? -1 : 1;
        const hit = xf(dx, dy, end);
        const up = xf(dx + side * 70, dy - 120, end * 1.1, side * 160);
        await run(
          root,
          [
            { transform: hit, offset: 0 },
            { transform: up, offset: 1 },
          ],
          { duration: BOUNCE_MS, easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
        );
        const away = document.documentElement.clientHeight - sy + BIG_PX * 2;
        await run(
          root,
          [
            { transform: up, opacity: 1, offset: 0 },
            {
              transform: xf(dx + side * 150, away, end * 1.1, side * (calm() ? 200 : 540)),
              opacity: 1,
              offset: 1,
            },
          ],
          { duration: TUMBLE_MS, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
        );
        handle.stop();
        beats.done();
      } catch {
        // Cancelled by clear(): make sure nothing is left.
        handle.stop();
      }
    })();
  }

  return {
    play,
    busy: () => live.size,
    clear() {
      for (const h of [...live]) h.stop();
    },
  };
}
