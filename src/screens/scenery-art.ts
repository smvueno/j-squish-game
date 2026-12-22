import type { SceneryKind } from '../trail';

const SVG = 'http://www.w3.org/2000/svg';

const n = (v: number) => String(Math.round(v * 1000) / 1000);
const circle = (x: number, y: number, r: number) =>
  `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/>`;
const oval = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
const rect = (x: number, y: number, w: number, h: number, rx = 0.06) =>
  `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(rx)}"/>`;
const path = (d: string) => `<path d="${d}"/>`;
const turned = (deg: number, x: number, y: number, part: string) =>
  `<g transform="rotate(${n(deg)} ${n(x)} ${n(y)})">${part}</g>`;

/** The white sticker edge around the whole picture, like the fruit stickers. */
const sticker = (parts: string) => `<g class="sc-st">${parts}</g>`;
/** One part: outlined in ink, filled in its shade, then its main colour nudged up-left so the shade shows as a crescent. */
const part = (parts: string, base: string, shade: string, cx: number, cy: number, k = 0.88) =>
  `<g class="sc-out">${parts}</g><g fill="${shade}">${parts}</g>` +
  `<g fill="${base}" transform="translate(${n(cx - 0.04)} ${n(cy - 0.06)}) scale(${n(k)}) translate(${n(-cx)} ${n(-cy)})">${parts}</g>`;
/** A flat part: outline and one colour. */
const flat = (parts: string, fill: string) =>
  `<g class="sc-out">${parts}</g><g fill="${fill}">${parts}</g>`;
const paint = (fill: string, parts: string) => `<g fill="${fill}">${parts}</g>`;
/** The glossy highlight of the stickers. */
const gloss = (x: number, y: number, rx: number, ry: number) =>
  `<ellipse class="sc-gloss" cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"/>`;
const line = (d: string, color: string, w: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A soft shadow where a piece stands on the ground. */
/** A line with its own ink outline under it. */
const inkLine = (d: string, color: string, w: number) =>
  `<path d="${d}" fill="none" style="stroke:var(--ink)" stroke-width="${n(w + 0.16)}" stroke-linecap="round" stroke-linejoin="round"/>` +
  line(d, color, w);
const shadow = (w = 0.72) => `<ellipse class="sc-shadow" cx="0" cy="0.9" rx="${n(w)}" ry="0.14"/>`;
/** Light rings in the water around a floating piece. */
const ripple = (w = 0.8) =>
  `<ellipse class="sc-ring" cx="0" cy="0.62" rx="${n(w)}" ry="${n(w * 0.26)}"/>`;

const WOOD = ['#c98a52', '#a26a3a'] as const;
const LEAF = ['#5cbd4e', '#3e9a3d'] as const;
const WHITE = ['#ffffff', '#d9dde6'] as const;
const RED = ['#ee4b43', '#bf3230'] as const;
const SAND = ['#f1c879', '#d6a654'] as const;

const flower = (x: number, y: number, r: number, petal: string) =>
  flat(
    Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2;
      return circle(x + Math.sin(a) * r * 0.62, y - Math.cos(a) * r * 0.62, r * 0.5);
    }).join(''),
    petal,
  ) + flat(circle(x, y, r * 0.38), '#ffd23f');

/** The pictures, in the box -1 to 1 (y down), drawn like the fruit stickers: thick outline, white edge, shade and shine. */
const shapes: Record<SceneryKind, () => string> = {
  tree: () => {
    const trunk = rect(-0.15, 0.2, 0.3, 0.7, 0.08);
    const crown = circle(0, -0.32, 0.56) + circle(-0.44, 0.02, 0.4) + circle(0.44, 0.02, 0.4);
    return (
      shadow() +
      sticker(trunk + crown) +
      part(trunk, ...WOOD, 0, 0.55) +
      part(crown, ...LEAF, 0, -0.15) +
      flat(
        circle(-0.3, -0.15, 0.09) + circle(0.25, -0.42, 0.09) + circle(0.42, 0.12, 0.09),
        '#ff5a5a',
      ) +
      gloss(-0.22, -0.55, 0.2, 0.11)
    );
  },
  bush: () => {
    const b = circle(-0.45, 0.22, 0.45) + circle(0.45, 0.22, 0.45) + circle(0, -0.08, 0.6);
    return (
      shadow(0.85) +
      sticker(b) +
      part(b, '#6cc95a', '#45a043', 0, 0.1) +
      gloss(-0.2, -0.35, 0.22, 0.12)
    );
  },
  flowers: () => {
    const leaves = oval(-0.2, 0.62, 0.24, 0.12) + oval(0.22, 0.55, 0.24, 0.12);
    const heads = circle(-0.45, 0.25, 0.36) + circle(0.45, 0.15, 0.36) + circle(0, -0.2, 0.4);
    return (
      shadow(0.7) +
      sticker(heads + leaves) +
      inkLine('M-0.45 0.3 L-0.45 0.85 M0.45 0.2 L0.45 0.85 M0 -0.1 L0 0.85', '#3e9a3d', 0.12) +
      flat(leaves, LEAF[0]) +
      flower(-0.45, 0.25, 0.36, '#ff7aa8') +
      flower(0.45, 0.15, 0.36, '#ffffff') +
      flower(0, -0.2, 0.4, '#ff9c3a')
    );
  },
  fence: () => {
    const posts = [-0.75, 0, 0.75]
      .map((x) => path(`M${n(x - 0.13)} 0.85 V-0.35 L${n(x)} -0.55 L${n(x + 0.13)} -0.35 V0.85 Z`))
      .join('');
    const rails = rect(-0.95, -0.2, 1.9, 0.2, 0.04) + rect(-0.95, 0.3, 1.9, 0.2, 0.04);
    return (
      shadow(0.95) +
      sticker(posts + rails) +
      part(rails, ...WOOD, 0, 0.15, 0.94) +
      part(posts, ...WOOD, 0, 0.15, 0.94)
    );
  },
  hay: () => {
    const bale = circle(0, 0.08, 0.8);
    return (
      shadow(0.75) +
      sticker(bale) +
      part(bale, '#f4cc52', '#d8a637', 0, 0.08) +
      line(
        'M0 0.08 m-0.1 0 a0.1 0.1 0 1 1 0.2 0 a0.24 0.24 0 1 1 -0.46 0.04 a0.4 0.4 0 1 1 0.78 -0.06',
        '#b7862b',
        0.08,
      ) +
      line(
        'M-0.62 0.42 l0.16 -0.08 M0.5 -0.45 l0.14 0.1 M-0.55 -0.32 l0.12 -0.1',
        '#b7862b',
        0.06,
      ) +
      gloss(-0.35, -0.38, 0.2, 0.1)
    );
  },
  reeds: () => {
    const stems = 'M-0.4 0.9 Q-0.45 0 -0.55 -0.35 M0.05 0.9 V-0.6 M0.45 0.9 Q0.5 0 0.6 -0.25';
    const heads =
      rect(-0.68, -0.62, 0.24, 0.48, 0.12) +
      rect(-0.07, -0.95, 0.24, 0.5, 0.12) +
      rect(0.5, -0.55, 0.24, 0.46, 0.12);
    const leaf =
      path('M-0.1 0.9 Q-0.7 0.4 -0.9 0.1 Q-0.4 0.35 0.05 0.75 Z') +
      path('M0.15 0.9 Q0.7 0.5 0.9 0.3 Q0.5 0.45 0.1 0.75 Z');
    return (
      sticker(heads + leaf) +
      inkLine(stems, '#4e9e3f', 0.11) +
      flat(leaf, LEAF[0]) +
      part(heads, '#9a5a32', '#7a4324', 0, -0.4, 0.86)
    );
  },
  lily: () => {
    const pad = path('M0 0 L0.18 -0.6 A0.62 0.62 0 1 1 -0.18 -0.6 Z');
    return (
      ripple(0.85) +
      `<g transform="translate(0 0.25) scale(1 0.62)">${sticker(pad)}${part(pad, '#63c86a', '#3f9b48', 0, 0, 0.9)}</g>` +
      flower(0.28, 0.05, 0.22, '#ff8ab4')
    );
  },
  duck: () => {
    const body = path(
      'M-0.85 0.05 Q-0.8 0.6 0 0.6 Q0.75 0.6 0.8 0.05 Q0.4 0.15 0.1 0.05 Q-0.5 -0.15 -0.85 0.05 Z',
    );
    const head = circle(0.42, -0.35, 0.32);
    const beak = path('M0.68 -0.38 Q0.98 -0.36 0.98 -0.22 Q0.85 -0.16 0.66 -0.24 Z');
    return (
      ripple(0.9) +
      sticker(body + head + beak) +
      flat(beak, '#ff9b2f') +
      part(body + head, ...WHITE, 0, 0.1, 0.9) +
      line('M-0.45 0.2 Q-0.15 0.38 0.15 0.2', '#c5cad6', 0.08) +
      flat(circle(0.48, -0.42, 0.06), '#33261f')
    );
  },
  windmill: () => {
    const tower = path('M-0.42 0.92 L-0.26 -0.3 H0.26 L0.42 0.92 Z');
    const cap = path('M-0.34 -0.28 Q0 -0.72 0.34 -0.28 Z');
    const blade = (deg: number) => turned(deg, 0, -0.38, rect(-0.15, -1.02, 0.3, 0.64, 0.04));
    const blades = [45, 135, 225, 315].map(blade).join('');
    return (
      shadow(0.6) +
      sticker(tower + cap) +
      part(tower, '#fff4e0', '#e2cfae', 0, 0.3, 0.92) +
      part(cap, ...RED, 0, -0.4, 0.9) +
      flat(rect(-0.1, 0.55, 0.2, 0.37, 0.08), '#8a5a34') +
      flat(circle(0, 0.15, 0.09), '#7fd0f2') +
      `<g class="sc-spin">` +
      sticker(blades) +
      part(blades, '#f6e7c8', '#cdb58a', 0, -0.38, 0.92) +
      [45, 135, 225, 315]
        .map((d) =>
          turned(
            d,
            0,
            -0.38,
            line('M0 -0.98 V-0.45 M-0.13 -0.82 H0.13 M-0.13 -0.64 H0.13', '#a37b4c', 0.04),
          ),
        )
        .join('') +
      flat(circle(0, -0.38, 0.09), '#8a5a34') +
      `</g>`
    );
  },
  barn: () => {
    const body = path('M-0.8 0.9 V-0.15 L0 -0.75 L0.8 -0.15 V0.9 Z');
    const roof = path('M-0.95 -0.05 L0 -0.9 L0.95 -0.05 L0.8 0.05 L0 -0.66 L-0.8 0.05 Z');
    const door = rect(-0.32, 0.22, 0.64, 0.68, 0.03);
    return (
      shadow(0.95) +
      sticker(body + roof) +
      part(body, ...RED, 0, 0.1, 0.92) +
      part(roof, '#6d5a52', '#4a3b35', 0, -0.4, 0.95) +
      flat(door, '#fff4e6') +
      line('M-0.28 0.26 L0.28 0.86 M0.28 0.26 L-0.28 0.86', '#e0473f', 0.07) +
      flat(rect(-0.16, -0.32, 0.32, 0.26, 0.03), '#ffe7a8') +
      gloss(-0.5, -0.05, 0.12, 0.2)
    );
  },
  palm: () => {
    const trunk = path('M-0.05 0.92 Q0.05 0.2 0.18 -0.42 L0.32 -0.4 Q0.24 0.25 0.2 0.92 Z');
    const frond = (deg: number) =>
      turned(deg, 0.25, -0.45, path('M0.25 -0.45 Q0.55 -0.95 1.0 -0.6 Q0.6 -0.66 0.25 -0.4 Z'));
    const fronds = [0, 60, 150, 205, 260].map(frond).join('');
    const nuts = circle(0.16, -0.36, 0.11) + circle(0.34, -0.33, 0.11);
    return (
      shadow(0.7) +
      sticker(trunk + fronds + nuts) +
      part(trunk, '#c4874e', '#9b6233', 0.12, 0.2, 0.9) +
      line('M0.02 0.6 H0.22 M0.06 0.3 H0.25 M0.11 0 H0.28', '#8e5a2f', 0.05) +
      part(fronds, '#4fc06a', '#2f9450', 0.25, -0.45, 0.92) +
      flat(nuts, '#7a4a28')
    );
  },
  umbrella: () => {
    const pole = rect(-0.05, -0.55, 0.1, 1.45, 0.04);
    const top = path('M-0.95 -0.25 Q-0.9 -0.95 0 -0.98 Q0.9 -0.95 0.95 -0.25 Z');
    const stripes =
      path('M-0.95 -0.25 Q-0.9 -0.95 0 -0.98 L-0.32 -0.25 Z') +
      path('M0 -0.98 L0.32 -0.25 H0.95 Q0.9 -0.95 0 -0.98 Z');
    return (
      shadow(0.7) +
      sticker(pole + top) +
      flat(pole, '#f3efe6') +
      part(top, '#ffffff', '#dfe3ea', 0, -0.55, 0.92) +
      paint('#ff5a5f', stripes) +
      gloss(-0.4, -0.72, 0.18, 0.08)
    );
  },
  towel: () => {
    const t = path('M-0.95 0.7 L-0.6 -0.6 L0.95 -0.6 L0.7 0.7 Z');
    const fringe =
      'M-0.85 0.82 V0.7 M-0.55 0.82 V0.7 M-0.25 0.82 V0.7 M0.05 0.82 V0.7 M0.35 0.82 V0.7 M0.62 0.82 V0.7';
    return (
      sticker(t) +
      line(fringe, '#3fb6e8', 0.08) +
      flat(t, '#ffffff') +
      paint(
        '#3fb6e8',
        path('M-0.86 0.38 L-0.8 0.14 L0.82 0.14 L0.77 0.38 Z') +
          path('M-0.74 -0.06 L-0.68 -0.3 L0.9 -0.3 L0.85 -0.06 Z'),
      ) +
      gloss(-0.3, -0.45, 0.25, 0.06)
    );
  },
  castle: () => {
    const crenel = (x: number, y: number, w: number) =>
      path(
        `M${n(x - w)} 0.9 V${n(y)} h${n(w / 2.5)} v-0.14 h${n(w / 2.5)} v0.14 h${n(w / 2.5)} v-0.14 h${n(w / 2.5)} v0.14 h${n(w / 2.5)} V0.9 Z`,
      );
    const towers = crenel(-0.5, -0.35, 0.42) + crenel(0.5, -0.35, 0.42);
    const wall = rect(-0.3, 0.05, 0.6, 0.85, 0.02);
    const flag = path('M-0.5 -0.5 V-0.95 L-0.15 -0.82 L-0.5 -0.7');
    return (
      shadow(0.95) +
      sticker(towers + wall + flag) +
      flat(flag, '#ff5a5f') +
      part(wall + towers, ...SAND, 0, 0.3, 0.94) +
      flat(path('M-0.14 0.9 V0.55 Q0 0.38 0.14 0.55 V0.9 Z'), '#8a5a34') +
      flat(rect(-0.58, -0.12, 0.16, 0.2, 0.06) + rect(0.42, -0.12, 0.16, 0.2, 0.06), '#a87a3c')
    );
  },
  shell: () => {
    const s = path('M0 0.75 L-0.85 -0.05 Q-0.6 -0.85 0 -0.85 Q0.6 -0.85 0.85 -0.05 Z');
    const base = path('M-0.25 0.65 L0 0.9 L0.25 0.65 Z');
    return (
      sticker(s + base) +
      flat(base, '#f6a98a') +
      part(s, '#ffc2a8', '#f08f74', 0, -0.1, 0.92) +
      line(
        'M0 0.7 L-0.55 -0.5 M0 0.7 L-0.2 -0.75 M0 0.7 L0.2 -0.75 M0 0.7 L0.55 -0.5',
        '#e07a60',
        0.07,
      )
    );
  },
  crab: () => {
    const body = oval(0, 0.2, 0.62, 0.42);
    const claws = circle(-0.75, -0.35, 0.26) + circle(0.75, -0.35, 0.26);
    const eyes = circle(-0.2, -0.38, 0.13) + circle(0.2, -0.38, 0.13);
    const legs =
      'M-0.5 0.4 L-0.9 0.7 M-0.4 0.5 L-0.7 0.85 M0.5 0.4 L0.9 0.7 M0.4 0.5 L0.7 0.85 M-0.45 0 L-0.7 -0.2 M0.45 0 L0.7 -0.2';
    return (
      shadow(0.8) +
      sticker(body + claws + eyes) +
      inkLine(legs, '#ff6a3d', 0.12) +
      part(body + claws, '#ff6a3d', '#d84a26', 0, 0, 0.9) +
      flat(eyes, '#ffffff') +
      flat(circle(-0.2, -0.38, 0.05) + circle(0.2, -0.38, 0.05), '#33261f') +
      gloss(-0.25, 0.02, 0.18, 0.08)
    );
  },
  boat: () => {
    const hull = path('M-0.9 0.25 H0.9 L0.62 0.7 H-0.62 Z');
    const mast = rect(-0.04, -0.95, 0.08, 1.2, 0.03);
    const sail = path('M0.08 -0.9 L0.72 0.12 H0.08 Z');
    const jib = path('M-0.08 -0.75 L-0.62 0.12 H-0.08 Z');
    return (
      ripple(1.0) +
      sticker(hull + mast + sail + jib) +
      flat(mast, '#8a5a34') +
      part(sail, ...WHITE, 0.3, -0.2, 0.9) +
      part(jib, '#ffe08a', '#e8b84a', -0.25, -0.2, 0.88) +
      part(hull, ...RED, 0, 0.45, 0.92) +
      paint('#ffffff', rect(-0.78, 0.36, 1.56, 0.08, 0.02))
    );
  },
  buoy: () => {
    const ring = path(
      'M0 -0.7 A0.7 0.7 0 1 1 -0.001 -0.7 Z M0 -0.32 A0.32 0.32 0 1 0 0.001 -0.32 Z',
    );
    const bands =
      path('M-0.16 -0.68 A0.7 0.7 0 0 1 0.16 -0.68 L0.08 -0.31 A0.32 0.32 0 0 0 -0.08 -0.31 Z') +
      path('M-0.16 0.68 A0.7 0.7 0 0 0 0.16 0.68 L0.08 0.31 A0.32 0.32 0 0 1 -0.08 0.31 Z') +
      path('M-0.68 -0.16 A0.7 0.7 0 0 0 -0.68 0.16 L-0.31 0.08 A0.32 0.32 0 0 1 -0.31 -0.08 Z') +
      path('M0.68 -0.16 A0.7 0.7 0 0 1 0.68 0.16 L0.31 0.08 A0.32 0.32 0 0 0 0.31 -0.08 Z');
    return (
      ripple(0.95) +
      `<g transform="translate(0 0.15) scale(1 0.7)" fill-rule="evenodd">${sticker(ring)}<g class="sc-out">${ring}</g>${paint('#ffffff', ring)}${paint('#ff4f4f', bands)}</g>` +
      gloss(-0.3, -0.25, 0.14, 0.06)
    );
  },
  hut: () => {
    const body = rect(-0.62, -0.2, 1.24, 1.1, 0.04);
    const roof = path('M-0.85 -0.12 L0 -0.85 L0.85 -0.12 Z');
    const stripes = [-0.62, -0.2, 0.22].map((x) => rect(x, -0.2, 0.2, 1.1, 0)).join('');
    return (
      shadow(0.85) +
      sticker(body + roof) +
      flat(body, '#ffffff') +
      paint('#45b8e6', stripes) +
      flat(rect(-0.2, 0.3, 0.4, 0.6, 0.03), '#ffd24d') +
      part(roof, '#ff7a4d', '#d85a30', 0, -0.4, 0.9) +
      gloss(-0.35, -0.38, 0.15, 0.06)
    );
  },
  lighthouse: () => {
    const rock = path('M-0.85 0.95 Q-0.9 0.55 -0.5 0.5 Q0 0.35 0.55 0.5 Q0.92 0.6 0.85 0.95 Z');
    const tower = path('M-0.32 0.6 L-0.2 -0.35 H0.2 L0.32 0.6 Z');
    const deck = rect(-0.34, -0.45, 0.68, 0.12, 0.03);
    const lamp = rect(-0.18, -0.72, 0.36, 0.28, 0.04);
    const dome = path('M-0.24 -0.7 Q0 -1.0 0.24 -0.7 Z');
    return (
      sticker(rock + tower + deck + lamp + dome) +
      part(rock, '#a9a6b8', '#7f7b93', 0, 0.7, 0.92) +
      part(tower, ...WHITE, 0, 0.1, 0.92) +
      paint(
        '#ee4b43',
        path('M-0.27 0.2 L-0.25 0.0 H0.25 L0.27 0.2 Z') +
          path('M-0.23 -0.15 L-0.21 -0.32 H0.21 L0.23 -0.15 Z') +
          path('M-0.32 0.6 L-0.3 0.4 H0.3 L0.32 0.6 Z'),
      ) +
      flat(lamp, '#ffe27a') +
      flat(deck, '#33261f') +
      part(dome, ...RED, 0, -0.78, 0.9) +
      flat(rect(-0.07, 0.38, 0.14, 0.22, 0.05), '#8a5a34')
    );
  },
  tuft: () => line('M-0.6 0.5 L-0.4 -0.1 M-0.1 0.5 L0 -0.5 M0.3 0.5 L0.55 0', '#4f9f3e', 0.2),
  wave: () => line('M-0.9 0.1 Q-0.45 -0.4 0 0.1 Q0.45 -0.4 0.9 0.1', '#ffffff', 0.22),
  ripple: () => line('M-0.8 0.2 Q0 -0.35 0.8 0.2', '#d9ad62', 0.2),
};

/** The markup of one scenery picture, in the box -1 to 1. */
export const sceneryMarkup = (kind: SceneryKind): string => shapes[kind]();

const cached = new Map<SceneryKind, string>();
/** One scenery element at (x, y) with radius r, mirrored when flip is set. */
export function sceneryElement(
  kind: SceneryKind,
  ink: string,
  x: number,
  y: number,
  r: number,
  flip: boolean,
  /** Where in its slow motion this piece starts, 0 to 1, so neighbours never move together. */
  phase = 0,
): SVGGElement {
  let markup = cached.get(kind);
  if (markup === undefined) {
    markup = sceneryMarkup(kind);
    cached.set(kind, markup);
  }
  const g = document.createElementNS(SVG, 'g');
  g.setAttribute('class', `scenery sc-${kind}`);
  g.setAttribute('transform', `translate(${n(x)} ${n(y)}) scale(${n(flip ? -r : r)} ${n(r)})`);
  g.style.setProperty('--ink', ink);
  // The motion lives on an inner group: the outer one carries the place and size.
  g.innerHTML = `<g class="sc-move" style="--ph:${n(phase)}">${markup}</g>`;
  return g;
}
