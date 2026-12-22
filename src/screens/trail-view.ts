import type { LevelRecord } from '../progression';
import { t } from '../text';
import { starIcon } from './star';
import {
  lastLevel,
  levelsInBand,
  levelsToOpen,
  nodeAt,
  terrainOf,
  trailHeight,
  VIEW_HALF,
  worldCount,
} from '../trail';
import { button, createLayer, el, pageZoom } from './dom';
import { makeNode, paintNode } from './trail-node';
import { createSceneryLayer, pathMarkup } from './trail-draw';
import { groundMarkup } from './trail-ground';
import { paintWorlds } from './trail-world';
import { playTrip, type Trip, type TripLook } from './trail-arrive';
import './trail.css';

export interface TrailState {
  /** The first level not cleared yet. */
  next: number;
  /** Every level is open (the tuning panel's switch). */
  unlockAll: boolean;
  record: (n: number) => LevelRecord | null;
  totalStars: number;
}

export interface TrailDeps {
  host: HTMLElement;
  fruitIcon: (tier: number) => string;
  /** How many fruits there are in the chain, for the marker choice. */
  fruitCount: number;
  state: () => TrailState;
  onBack: () => void;
  onPick: (n: number) => void;
  /** The "coming soon" sign was tapped after the last level was cleared. */
  onEnd: () => void;
}

export interface TrailView {
  /** Opens the trail scrolled to the current level. */
  open: () => void;
  close: () => void;
  /** Draws again with the latest progress (after a result, or a changed switch). */
  refresh: () => void;
  /**
   * Opens the trail for the trip after a level: the finished level's stars land and the walker
   * hops on to the next level; then `then` runs. A tap skips it.
   */
  arrive: (trip: Trip, then: () => void) => void;
  /** Where level n's node is on the stage (page pixels), for a wipe to start there. */
  spot: (n: number) => { x: number; y: number } | null;
}

const TOP_PAD_PX = 90;
const BOTTOM_PAD_PX = 166;
/** Screen height kept drawn above and below the visible part. */
const MARGIN_PX = 160;
const SVG = 'http://www.w3.org/2000/svg';

/**
 * The trail: a winding path of level nodes, level 1 at the bottom, going up. Only what is near the
 * screen exists as elements; scrolling swaps them, and the trail grows upward as the player climbs.
 * Layers, bottom to top: world bands and break strips, scenery and path, nodes, world gates.
 */
export function createTrailView(d: TrailDeps): TrailView {
  const { root, panel } = createLayer(d.host, 'trail', 'centre');
  root.classList.add('screen');
  panel.className = 'trail';
  const bar = el('header', 'trail-bar');
  const stars = el('p', 'trail-stars');
  bar.append(button('trail-back', t('trail.back'), d.onBack), stars);
  const note = el('p', 'trail-note');
  note.hidden = true;
  note.setAttribute('role', 'status');
  let noteTimer = 0;
  /** A tap on a locked level says how many levels are still to clear before it opens. */
  const showLocked = (n: number) => {
    const left = levelsToOpen(n, d.state().next);
    note.textContent = left === 1 ? t('trail.lockedOne') : t('trail.locked', { n: left });
    note.hidden = false;
    window.clearTimeout(noteTimer);
    noteTimer = window.setTimeout(() => {
      note.hidden = true;
    }, 2200);
  };
  const scroll = el('div', 'trail-scroll');
  const world = el('div', 'trail-world');
  const bands = el('div', 'trail-bands');
  const art = document.createElementNS(SVG, 'svg');
  art.setAttribute('class', 'trail-path');
  const groundGroup = document.createElementNS(SVG, 'g');
  const sceneryGroup = document.createElementNS(SVG, 'g');
  const pathGroup = document.createElementNS(SVG, 'g');
  art.append(groundGroup, pathGroup, sceneryGroup);
  const nodesLayer = el('div', 'trail-nodes');
  const banners = el('div', 'trail-banners');
  world.append(bands, art, nodesLayer, banners);
  scroll.append(world);
  panel.append(bar, scroll, note);

  const scenery = createSceneryLayer(sceneryGroup);
  /** What a trip shows instead of the real progress while it plays. */
  let tripLook: TripLook | null = null;
  let stopTrip: (() => void) | null = null;
  const height = BOTTOM_PAD_PX + trailHeight() + TOP_PAD_PX;
  world.style.height = `${String(height)}px`;
  let frame = 0;
  let lastWidth = 0;
  const grounds = new Map<number, SVGGElement>();
  const nodes = new Map<number, HTMLButtonElement>();

  /** Pixels from the top of the trail to the centre of a point y pixels above level 1. */
  const topOf = (y: number) => height - BOTTOM_PAD_PX - y;

  function render() {
    frame = 0;
    const width = scroll.clientWidth;
    if (width === 0) return;
    const real = d.state();
    const s = tripLook
      ? { ...real, next: tripLook.next ?? real.next, record: tripLook.record ?? real.record }
      : real;
    const look = { ...s, fruitIcon: d.fruitIcon, fruitCount: d.fruitCount };
    const viewH = scroll.clientHeight;
    // Pixels above level 1's centre where the bottom edge of the screen is.
    const lowY = height - scroll.scrollTop - viewH - BOTTOM_PAD_PX;
    const sx = Math.min(1, (width / 2 - 4) / VIEW_HALF);
    if (width !== lastWidth) {
      // A new width stretches everything sideways: draw it all again.
      lastWidth = width;
      scenery.clear();
      grounds.clear();
      groundGroup.replaceChildren();
      paintWorlds(bands, banners, { width, sx, topOf }, () => {
        if (d.state().record(lastLevel())?.cleared) d.onEnd();
      });
    }
    const lo = lowY - MARGIN_PX;
    const hi = lowY + viewH + MARGIN_PX;
    for (let w = 1; w <= worldCount(); w++) {
      const tr = terrainOf(w);
      const near = tr.hi > lo && tr.lo < hi;
      const g = grounds.get(w);
      if (near && !g) {
        const ng = document.createElementNS(SVG, 'g');
        ng.innerHTML = groundMarkup(tr, sx);
        grounds.set(w, ng);
        groundGroup.append(ng);
      } else if (!near && g) {
        g.remove();
        grounds.delete(w);
      }
    }
    const { first, last } = levelsInBand(lo, hi);
    const shown = new Set<number>();
    for (let n = first; n <= last; n++) {
      const g = nodeAt(n);
      if (g.y < lo - g.size || g.y > hi + g.size) continue;
      shown.add(n);
      let b = nodes.get(n);
      if (!b) {
        b = makeNode(n, d.onPick, showLocked);
        nodes.set(n, b);
        nodesLayer.append(b);
      }
      paintNode(b, n, look);
      b.classList.toggle('landing', n === tripLook?.landing);
      b.style.left = `${String(width / 2 + g.x * sx)}px`;
      b.style.top = `${String(topOf(g.y))}px`;
    }
    for (const [n, b] of nodes)
      if (!shown.has(n)) {
        b.remove();
        nodes.delete(n);
      }
    const origin = `translate(${String(width / 2)} ${String(topOf(0))})`;
    for (const g of [groundGroup, sceneryGroup, pathGroup]) g.setAttribute('transform', origin);
    pathGroup.innerHTML = pathMarkup(first, last, s.next, { sx });
    scenery.update(lo, hi, { sx });
    stars.replaceChildren(starIcon('on'), String(s.totalStars));
    banners
      .querySelector('.trail-soon')
      ?.classList.toggle('tappable', s.record(lastLevel())?.cleared === true);
  }

  const schedule = () => {
    if (frame === 0) frame = requestAnimationFrame(render);
  };
  scroll.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);

  /** Shows the trail from scratch (every node and piece of scenery made again). */
  const reset = () => {
    stopTrip?.();
    stopTrip = null;
    tripLook = null;
    root.hidden = false;
    nodes.clear();
    nodesLayer.replaceChildren();
    scenery.clear();
    lastWidth = 0;
  };

  return {
    open() {
      const s = d.state();
      reset();
      // The current level sits a little below the middle, with the way ahead showing above it.
      scroll.scrollTop = topOf(nodeAt(Math.min(s.next, lastLevel())).y) - scroll.clientHeight * 0.6;
      render();
    },
    spot(n) {
      const b = nodes.get(n);
      if (!b || root.hidden) return null;
      const r = b.getBoundingClientRect();
      const h = d.host.getBoundingClientRect();
      const z = pageZoom();
      return { x: (r.left + r.width / 2 - h.left) * z, y: (r.top + r.height / 2 - h.top) * z };
    },
    arrive(trip, then) {
      reset();
      const width = () => scroll.clientWidth;
      const sx = () => Math.min(1, (width() / 2 - 4) / VIEW_HALF);
      stopTrip = playTrip(
        {
          root,
          scroll,
          nodesLayer,
          centre: (n) => {
            const g = nodeAt(n);
            return { x: width() / 2 + g.x * sx(), y: topOf(g.y) };
          },
          paint: (o) => {
            tripLook = o;
            render();
          },
          record: (n) => d.state().record(n),
          fruitIcon: d.fruitIcon,
          fruitCount: d.fruitCount,
        },
        trip,
        () => {
          stopTrip = null;
          then();
        },
      );
    },
    close() {
      stopTrip?.();
      stopTrip = null;
      tripLook = null;
      root.hidden = true;
      note.hidden = true;
    },
    refresh() {
      if (!root.hidden) render();
    },
  };
}
