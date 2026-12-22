import { createRng } from '../rng';
import { themeFor, worldCount, worldOf, type SceneryKind, type Theme } from '../trail';
import { el } from './dom';
import { sceneryElement } from './scenery-art';

const SVG = 'http://www.w3.org/2000/svg';
/** One tile of scenery, in its own units. It repeats upward without a seam: pieces and water wrap round. */
const W = 380;
const H = 900;
/** Space kept between pieces, and the most pieces in a tile (quiet beats busy: it sits behind the menu). */
const GAP = 22;
const PIECES = 18;
/** Pieces are drawn a little larger than on the trail, they are only a faded backdrop. */
const BOOST = 1.3;
const TWO_PI = Math.PI * 2;
const f = (v: number) => v.toFixed(1);

interface Water {
  /** How far (x) a point is into the water: above 0 is water, below 0 is land. */
  depth: (x: number, y: number) => number;
  markup: string;
}

/** The water of the world: the sea down the right-hand side, or a stream winding down the left. Repeats every H. */
function waterOf(theme: Theme): Water {
  const p = theme.palette;
  const sea = theme.water.sea !== null;
  const bend = (y: number) =>
    sea ? 306 + 26 * Math.sin((y / H) * TWO_PI * 2) : 96 + 34 * Math.sin((y / H) * TWO_PI);
  const line = (dx: number) => {
    let d = '';
    for (let y = -40; y <= H + 40; y += 12)
      d += `${d === '' ? 'M' : 'L'}${f(bend(y) + dx)} ${f(y)}`;
    return d;
  };
  const stroke = (d: string, color: string, w: number, extra = '') =>
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
  if (sea) {
    const fill = (dx: number, color: string) =>
      `<path d="${line(dx)}L${f(W + 60)} ${f(H + 40)}L${f(W + 60)} -40Z" fill="${color}"/>`;
    return {
      depth: (x, y) => x - bend(y),
      markup:
        stroke(line(0), p.shore, 44) +
        fill(0, p.water[1]) +
        fill(34, p.water[0]) +
        stroke(line(16), '#ffffff', 3, ' stroke-dasharray="10 16" opacity="0.8"') +
        stroke(line(0), p.water[2], 5),
    };
  }
  const half = 24;
  return {
    depth: (x, y) => half - Math.abs(x - bend(y)),
    markup:
      stroke(line(0), p.shore, half * 2 + 14) +
      stroke(line(0), p.water[1], half * 2) +
      stroke(line(0), p.water[0], half * 2 - 12),
  };
}

/** Soft lighter and darker fields, as on the trail. Each is drawn again one tile up and down so it wraps. */
function fields(theme: Theme, rnd: () => number): string {
  let out = '';
  for (let i = 0; i < 7; i++) {
    const x = 40 + rnd() * 300;
    const y = (i + rnd() * 0.6) * (H / 7);
    const rx = 70 + rnd() * 60;
    const ry = 50 + rnd() * 40;
    const fill = theme.palette.ground[1 + (i % 2)] as string;
    for (const dy of [-H, 0, H])
      out += `<ellipse cx="${f(x)}" cy="${f(y + dy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"/>`;
  }
  return out;
}

interface Placed {
  kind: SceneryKind;
  x: number;
  y: number;
  r: number;
  flip: boolean;
}

/** Distance between two spots on a tile that repeats in y. */
const wrapDist = (ax: number, ay: number, bx: number, by: number) => {
  const dy = Math.abs(ay - by);
  return Math.hypot(ax - bx, Math.min(dy, H - dy));
};

function pieces(theme: Theme, water: Water, rnd: () => number): Placed[] {
  const out: Placed[] = [];
  const fits = (x: number, y: number, r: number) =>
    x - r > 6 && x + r < W - 6 && out.every((o) => wrapDist(o.x, o.y, x, y) > o.r + r + GAP);
  const zoneOf = (x: number, y: number, r: number): 'water' | 'shore' | 'land' | null => {
    const d = Math.min(water.depth(x, y), water.depth(x - r, y), water.depth(x + r, y));
    const top = Math.max(water.depth(x, y), water.depth(x - r, y), water.depth(x + r, y));
    if (d > r * 0.4 + 4) return 'water';
    if (top < -r - 26) return 'land';
    if (top < -r * 0.2 - 8 && top > -r - 26) return 'shore';
    return null;
  };
  // Landmarks first, one each, spread down the tile.
  theme.scenery.landmarks.forEach((lm, i) => {
    const r = lm.r * BOOST;
    const want = (0.3 + i * 0.42) * H;
    let best: Placed | null = null;
    let bestD = Infinity;
    for (let y = 0; y < H; y += 10)
      for (let x = r; x < W - r; x += 10) {
        const d = wrapDist(x, y, i % 2 === 0 ? W - 70 : 70, want);
        const lmZone = zoneOf(x, y, r);
        if (d < bestD && lmZone === lm.on && fits(x, y, r)) {
          bestD = d;
          best = { kind: lm.kind, x, y, r, flip: false };
        }
      }
    if (best) out.push(best);
  });
  const items = (
    Object.entries(theme.scenery.items) as [
      SceneryKind,
      NonNullable<Theme['scenery']['items'][SceneryKind]>,
    ][]
  ).filter(([, d]) => d.on !== 'path');
  for (let tries = 0; tries < 900 && out.length < PIECES; tries++) {
    const x = rnd() * W;
    const y = rnd() * H;
    // Groups: a slow wave over the tile makes woods and flower beds.
    const v = Math.sin(x / 55) * Math.cos((y / H) * TWO_PI * 2) + 0.4 * Math.sin((x + y) / 80);
    // No kind more than four times, so the tile keeps its variety.
    const here = items.filter(
      ([k, d]) => zoneOf(x, y, d.r * BOOST) === d.on && out.filter((o) => o.kind === k).length < 4,
    );
    const weight = (d: { w: number; patch: number }) =>
      d.w * (d.patch === 0 ? 1 : d.patch * v > 0.2 ? 4 : 0.5);
    const total = here.reduce((s, [, d]) => s + weight(d), 0);
    let at = rnd() * total;
    const pick = here.find(([, d]) => (at -= weight(d)) < 0);
    if (!pick) continue;
    const r = pick[1].r * BOOST * (0.9 + rnd() * 0.2);
    if (fits(x, y, r)) out.push({ kind: pick[0], x, y, r, flip: rnd() < 0.5 });
  }
  return out;
}

/** One tile as SVG: ground, fields, water and pieces, no path and no level nodes. */
function tile(world: number): SVGSVGElement {
  const theme = themeFor(world);
  const rng = createRng(0x70e + world * 131);
  const rnd = () => rng.next();
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${String(W)} ${String(H)}`);
  svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  svg.setAttribute('class', 'home-tile');
  svg.setAttribute('aria-hidden', 'true');
  const water = waterOf(theme);
  const ground = document.createElementNS(SVG, 'g');
  ground.innerHTML = `<rect x="0" y="-60" width="${String(W)}" height="${String(H + 120)}" fill="${theme.palette.ground[0]}"/>${fields(theme, rnd)}${water.markup}`;
  svg.append(ground);
  for (const p of pieces(theme, water, rnd)) {
    // A piece near the edge is drawn again on the other side, so the tile repeats whole.
    for (const dy of [-H, 0, H])
      if (p.y + dy + p.r > 0 && p.y + dy - p.r < H)
        svg.append(sceneryElement(p.kind, theme.palette.ink, p.x, p.y + dy, p.r, p.flip));
  }
  return svg;
}

/**
 * The home screen's moving backdrop: the scenery of the player's current world, faded, drifting
 * slowly upward and looping without a seam. Three copies of one tile ride one transform.
 */
export function createHomeScene(host: HTMLElement) {
  const root = el('div', 'home-scene');
  root.setAttribute('aria-hidden', 'true');
  const column = el('div', 'home-scene-col');
  const track = el('div', 'home-scene-track');
  column.append(track);
  root.append(column);
  host.prepend(root);
  let shown = 0;
  return {
    /** Shows the scenery of the world the level belongs to. */
    show(level: number) {
      const world = Math.min(worldOf(level), worldCount());
      if (world === shown) return;
      shown = world;
      const one = tile(world);
      track.replaceChildren(one, one.cloneNode(true), one.cloneNode(true));
    },
  };
}
