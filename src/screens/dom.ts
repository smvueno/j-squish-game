import type { BlockSkin } from '../content';
import { overlayFor, overlays } from '../ui';

/** The picture of a fruit of `tier` in a block with `left` hits to go. */
export type BlockIcon = (tier: number, skin: BlockSkin, left: number) => string;

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** A fruit picture for menus. `tier` is the fruit's place in the chain. */
export function fruitImg(src: string, cls: string): HTMLImageElement {
  const img = el('img', cls);
  img.src = src;
  img.alt = '';
  img.draggable = false;
  return img;
}

/**
 * A full-screen layer over the game with a dimmed backdrop and one panel. `place` says where the
 * panel sits. The layer starts hidden. Pressing the backdrop calls `onBackdrop` when given. Opened,
 * it goes on top of the one overlay stack (a `.screen` layer, home or trail, is a base screen and
 * stays out of it); `onBack` (default `onBackdrop`) is what Escape does while it is on top.
 */
export function createLayer(
  host: HTMLElement,
  name: string,
  place: 'centre' | 'bottom',
  onBackdrop?: () => void,
  onBack: (() => void) | undefined = onBackdrop,
) {
  const root = el('div', `layer layer-${name} place-${place}`);
  root.hidden = true;
  const panel = el('section', 'panel');
  root.append(panel);
  if (onBackdrop)
    root.addEventListener('click', (e) => {
      if (e.target === root) onBackdrop();
    });
  host.append(root);
  const item = overlayFor(root, onBack);
  const stacked = () => !root.classList.contains('screen');
  return {
    root,
    panel,
    open: () => {
      root.hidden = false;
      if (stacked()) overlays().open(item);
    },
    close: () => {
      root.hidden = true;
      overlays().close(item);
    },
    isOpen: () => !root.hidden,
  };
}

/**
 * Page pixels per screen pixel: above 1 when the whole UI is zoomed out to fit a small screen (app/fit.ts).
 * Pointer events and getBoundingClientRect are on screen; fixed-position layers use page pixels.
 */
export function pageZoom(): number {
  const w = window.innerWidth;
  return w > 0 ? document.documentElement.clientWidth / w : 1;
}

/** A screen rect in page pixels. */
export function pageRect(r: DOMRect): { left: number; top: number; width: number; height: number } {
  const z = pageZoom();
  return { left: r.left * z, top: r.top * z, width: r.width * z, height: r.height * z };
}
