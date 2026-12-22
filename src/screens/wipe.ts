import { el, pageZoom } from './dom';
import { pageReady, whenReady } from './ready';
import { GROW_EASE, type Picture, wipeCircle, wipePlan } from './wipe-plan';

/** A point on the stage (page pixels); null = the middle. */
export type WipeSpot = { x: number; y: number } | null;

export interface Wipe {
  /**
   * Calls swap(), then shows the new screen inside a circle growing from `from` while the old one
   * stays outside it. `from` is the last tap when not given; a function is asked once the new screen
   * is drawn (to start at something on it).
   */
  run(o: { swap: () => void; from?: WipeSpot | (() => WipeSpot) }): void;
  /** A wipe is playing. */
  busy(): boolean;
}

/**
 * The one screen transition of the game, made with the browser's view transition: it keeps a picture
 * of the old screen while the new one (the live page, canvas and all) is built and then shown
 * through a growing circle with a soft cream edge. Nothing moves until the new screen is drawn
 * (ready.ts). With reduced motion, or in a browser without view transitions, the screens simply
 * swap. `speed` is asked at each use (above 1 is faster).
 */
export function createWipe(host: HTMLElement, calm: () => boolean, speed: () => number): Wipe {
  const ring = el('div', 'wipe-ring');
  ring.hidden = true;
  host.append(ring);
  const page = document.documentElement;
  let lastTap: WipeSpot = null;
  let playing = false;
  /** A wipe asked for while one plays runs right after it. */
  let queued: Parameters<Wipe['run']>[0] | null = null;
  host.addEventListener(
    'pointerdown',
    (e) => {
      const r = host.getBoundingClientRect();
      const z = pageZoom();
      lastTap = { x: (e.clientX - r.left) * z, y: (e.clientY - r.top) * z };
    },
    { capture: true },
  );

  /**
   * Starts the circle at a spot, held at nothing until play() is called. One number, --wipe-p, is
   * animated; the clip of the new screen and the ring are both worked out from it (screens.css).
   */
  function grow(at: WipeSpot, duration: number): Animation[] {
    const spot = at ?? { x: host.clientWidth / 2, y: host.clientHeight / 2 };
    const z = pageZoom();
    const box = host.getBoundingClientRect();
    const x = box.left + spot.x / z;
    const y = box.top + spot.y / z;
    const w = window.innerWidth;
    const circle = wipeCircle(x, y, w, window.innerHeight, picture(w));
    const set = (name: string, value: string) => {
      page.style.setProperty(name, value);
    };
    set('--wipe-at', circle.at);
    set('--wipe-far', circle.clipRadius);
    // The ring draws in its own pixels, which a root CSS zoom (small phones) makes smaller.
    const own = ring.offsetWidth / ring.getBoundingClientRect().width;
    set('--ring-at', `${String(x * own)}px ${String(y * own)}px`);
    set('--ring-far', `${String(circle.radius * own)}px`);
    const timing: KeyframeAnimationOptions = { duration, easing: GROW_EASE, fill: 'both' };
    const value = page.animate([{ '--wipe-p': 0 }, { '--wipe-p': 1 }], timing);
    // The browser ends a view transition once nothing moves on its own pictures, and --wipe-p moves
    // on the page: this one changes nothing and keeps the pictures up for as long.
    const keep = page.animate([{ opacity: 1 }, { opacity: 1 }], {
      ...timing,
      pseudoElement: '::view-transition-group(root)',
    });
    value.pause();
    keep.pause();
    return [value, keep];
  }

  /** The ring covers the window, so its place in the transition's picture tells where that is. */
  function picture(windowWidth: number): Picture {
    const root = getComputedStyle(page, '::view-transition-group(root)');
    const own = getComputedStyle(page, '::view-transition-group(wipe-ring)');
    const move = new DOMMatrix(own.transform === 'none' ? undefined : own.transform);
    return {
      width: parseFloat(root.width),
      height: parseFloat(root.height),
      left: move.e,
      top: move.f,
      unit: parseFloat(own.width) / windowWidth,
    };
  }

  function run(o: Parameters<Wipe['run']>[0]) {
    const { swap, from } = o;
    if (playing) {
      queued = o;
      return;
    }
    if (calm() || typeof (document as Partial<Document>).startViewTransition !== 'function') {
      swap();
      return;
    }
    playing = true;
    const start = from === undefined ? lastTap : from;
    const { growMs } = wipePlan(speed());
    let held: Animation[] = [];
    page.classList.add('wiping');
    const view = document.startViewTransition(() => {
      swap();
      // Shown only now: in the old screen's picture it would stand there as a big still ring.
      ring.hidden = false;
    });
    view.ready.then(
      () => {
        const at = () => (typeof start === 'function' ? start() : start);
        held = grow(at(), growMs);
        whenReady(pageReady(host), () => {
          // Asked again: the new screen may have settled (a scroll) while it was drawn.
          for (const a of held) a.cancel();
          held = grow(at(), growMs);
          for (const a of held) a.play();
          // Animations can stall: the game must never stay under the old picture.
          window.setTimeout(() => {
            view.skipTransition();
          }, growMs + 600);
        });
      },
      // Skipped by the browser (a hidden tab): the swap still happens, without the circle.
      () => undefined,
    );
    const end = () => {
      for (const a of held) a.cancel();
      ring.hidden = true;
      page.classList.remove('wiping');
      playing = false;
      const next = queued;
      queued = null;
      if (next) run(next);
    };
    void view.finished.then(end, end);
  }

  return { busy: () => playing, run };
}
