import { veg, vegDefs, vegSvg, type VegCast } from '../art';
import type { PowerupId } from '../powerups';
import { el } from './dom';

/** A page point. */
export interface PagePoint {
  x: number;
  y: number;
}

/** A highlight ring round a fruit on the page. */
export interface PageMark extends PagePoint {
  radius: number;
}

/** A page rectangle: the jar's play area, the only place effects are drawn. */
export interface PageBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface VegFx {
  /**
   * The vegetable appears at a page point and plays a short acting animation (about a big fruit
   * across), with a light ring at the real effect radius `radiusPx`. The tomato (`links`) draws a
   * line and glow between each pair of fruits it pulls together instead of a ring.
   */
  fire(
    id: PowerupId,
    x: number,
    y: number,
    radiusPx: number,
    links?: readonly (readonly [PagePoint, PagePoint])[],
  ): void;
  /**
   * A ring (spot power-ups) or a highlight (fruit ones) over what an armed power-up will affect;
   * `marks` are more highlights (every fruit the cabbage or onion will take), `links` faint lines.
   * kind 'none' draws no main ring, only the marks.
   */
  preview(
    kind: 'ring' | 'fruit' | 'none',
    x: number,
    y: number,
    radiusPx: number,
    links?: readonly (readonly [PagePoint, PagePoint])[],
    marks?: readonly PageMark[],
  ): void;
  hidePreview(): void;
  /** Everything is drawn and cut off inside this box (the jar), so it never reaches the HUD. */
  setBounds(box: PageBox): void;
  clear(): void;
}

/** How long the fired vegetable stays, in ms. */
const CHAR_MS = 560;
/** How long each area effect stays (ring, pull ring, links), in ms. */
const RING_MS = {
  radish: 700,
  cabbage: 1100,
  pea: 700,
  tomato: 1150,
  potato: 700,
  onion: 650,
} as const;

/** Width of the vegetable's picture, CSS px: its body is about 2/3 of that, a big fruit. */
const CHAR_PX = 92;

/** Where the svg goes so the body centre lands on (x, y) at k pixels per svg unit. */
function frame(c: VegCast, x: number, y: number, k: number) {
  const [vx = 0, vy = 0, vw = 0, vh = 0] = c.viewBox;
  return {
    left: x - (c.body.cx - vx) * k,
    top: y - (c.body.cy - vy) * k,
    width: vw * k,
    height: vh * k,
  };
}

const SVG = 'http://www.w3.org/2000/svg';

/** Power-up effects over the jar (DOM, above the canvas). They never take taps. */
export function createVegFx(host: HTMLElement): VegFx {
  const defs = el('div', 'veg-defs');
  defs.innerHTML = vegDefs(veg);
  const layer = el('div', 'veg-layer');
  const ring = el('div', 'veg-preview');
  ring.hidden = true;
  layer.append(ring);
  let shownLinks: SVGElement | null = null;
  host.append(defs, layer);

  /** The pairs the tomato pulls together: a line and a dot at each fruit. */
  function linkSvg(links: readonly (readonly [PagePoint, PagePoint])[], cls: string) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', cls);
    for (const [a, b] of links) {
      const line = document.createElementNS(SVG, 'line');
      line.setAttribute('x1', String(a.x));
      line.setAttribute('y1', String(a.y));
      line.setAttribute('x2', String(b.x));
      line.setAttribute('y2', String(b.y));
      svg.append(line);
      for (const p of [a, b]) {
        const dot = document.createElementNS(SVG, 'circle');
        dot.setAttribute('cx', String(p.x));
        dot.setAttribute('cy', String(p.y));
        dot.setAttribute('r', '10');
        svg.append(dot);
      }
    }
    return svg;
  }

  function later(node: Element, ms: number) {
    window.setTimeout(() => {
      node.remove();
    }, ms);
  }

  return {
    fire(id, x, y, radiusPx, links) {
      const [vw = 1] = veg.viewBox.slice(2);
      const f = frame(veg, x, y, CHAR_PX / vw);
      const fx = el('div', `veg-fx veg-fx-${id}`);
      fx.innerHTML = vegSvg(veg, id, 'acting');
      for (const [k, v] of Object.entries(f)) fx.style.setProperty(k, `${String(v)}px`);
      layer.append(fx);
      later(fx, CHAR_MS);

      if (links) {
        // The tomato: lines between the pairs. The cabbage: streaks in from every fruit of the kind.
        const svg = linkSvg(links, id === 'cabbage' ? 'veg-links veg-links-cabbage' : 'veg-links');
        layer.append(svg);
        later(svg, RING_MS[id === 'cabbage' ? 'cabbage' : 'tomato']);
        if (id !== 'cabbage') return;
      }
      const area = el('div', `veg-ring veg-ring-${id}`);
      Object.assign(area.style, {
        left: `${String(x - radiusPx)}px`,
        top: `${String(y - radiusPx)}px`,
        width: `${String(2 * radiusPx)}px`,
        height: `${String(2 * radiusPx)}px`,
      });
      layer.append(area);
      later(area, RING_MS[id]);
    },
    preview(kind, x, y, r, links, marks) {
      shownLinks?.remove();
      shownLinks = links && links.length > 0 ? linkSvg(links, 'veg-links veg-links-preview') : null;
      if (shownLinks) layer.append(shownLinks);
      for (const m of layer.querySelectorAll('.veg-mark')) m.remove();
      for (const m of marks ?? []) {
        const dot = el('div', 'veg-mark');
        Object.assign(dot.style, {
          left: `${String(m.x - m.radius)}px`,
          top: `${String(m.y - m.radius)}px`,
          width: `${String(2 * m.radius)}px`,
          height: `${String(2 * m.radius)}px`,
        });
        layer.append(dot);
      }
      ring.hidden = kind === 'none';
      ring.className = `veg-preview ${kind}`;
      Object.assign(ring.style, {
        left: `${String(x - r)}px`,
        top: `${String(y - r)}px`,
        width: `${String(2 * r)}px`,
        height: `${String(2 * r)}px`,
      });
    },
    hidePreview() {
      for (const m of layer.querySelectorAll('.veg-mark')) m.remove();
      shownLinks?.remove();
      shownLinks = null;
      ring.hidden = true;
    },
    setBounds(box) {
      layer.style.clipPath = `inset(${String(box.top)}px ${String(document.documentElement.clientWidth - box.right)}px ${String(document.documentElement.clientHeight - box.bottom)}px ${String(box.left)}px)`;
    },
    clear() {
      ring.hidden = true;
      shownLinks = null;
      for (const fx of layer.querySelectorAll('.veg-fx, .veg-ring, .veg-links, .veg-mark'))
        fx.remove();
    },
  };
}
