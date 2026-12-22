/**
 * One stacking order for everything that opens over the play screen (pause, settings, developer
 * tuning, privacy note, level card, result screens). The newest is on top; the one under it is
 * hidden while covered, so two half-visible layers never mix; closing the top shows the one below
 * again, so back always returns one step. Escape closes the top one when it has a back action.
 */
export interface OverlayItem {
  /** Shows or hides the item while another sits on top of it. */
  cover: (covered: boolean) => void;
  /** Puts the item at a depth (higher draws on top). */
  depth: (z: number) => void;
  /** What Escape (back) does for this item; none means back is ignored while it is on top. */
  back?: () => void;
}

export interface OverlayStack {
  open: (item: OverlayItem) => void;
  close: (item: OverlayItem) => void;
  top: () => OverlayItem | null;
  /** Calls the top item's back action; false when there was nothing to do. */
  back: () => boolean;
  size: () => number;
}

/** Depth of the lowest overlay; the top bar and tray sit under it, the loading cover above all. */
export const OVERLAY_BASE = 10;

export function createOverlayStack(): OverlayStack {
  const items: OverlayItem[] = [];
  const restack = () => {
    items.forEach((it, i) => {
      it.depth(OVERLAY_BASE + i);
      it.cover(i < items.length - 1);
    });
  };
  return {
    open(item) {
      const at = items.indexOf(item);
      if (at >= 0) items.splice(at, 1);
      items.push(item);
      restack();
    },
    close(item) {
      const at = items.indexOf(item);
      if (at < 0) return;
      items.splice(at, 1);
      item.cover(false);
      restack();
    },
    top: () => items.at(-1) ?? null,
    back() {
      const top = items.at(-1);
      if (!top?.back) return false;
      top.back();
      return true;
    },
    size: () => items.length,
  };
}

let shared: OverlayStack | null = null;

/** The page's one stack; Escape is wired once. */
export function overlays(): OverlayStack {
  if (!shared) {
    const stack = createOverlayStack();
    shared = stack;
    if (typeof window !== 'undefined')
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && stack.back()) e.preventDefault();
      });
  }
  return shared;
}

/** An overlay item for a DOM element: covered means visibility hidden and no input. */
export function overlayFor(node: HTMLElement, back?: () => void): OverlayItem {
  return {
    cover(covered) {
      node.classList.toggle('covered', covered);
      node.inert = covered;
    },
    depth(z) {
      node.style.zIndex = String(z);
    },
    ...(back ? { back } : {}),
  };
}
