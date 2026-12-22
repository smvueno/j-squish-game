// How far apart the fruit colours stay for red-green colour-blind players. Simulates deuteranopia and
// protanopia (Machado et al. 2009, full severity) on each fruit's main colour in data/fruits/chain.json
// and lists the pairs that get too close. Usage: node tools/colour-vision.mjs [id=#rrggbb ...]
// (an argument tries another colour for that fruit). Distances are OKLab x100.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const VISION = {
  normal: [1, 0, 0, 0, 1, 0, 0, 0, 1],
  deutan: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  protan: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
};

/** A colour (#rrggbb) as that viewer gets it, in linear RGB. */
function linear(hex, vision) {
  const rgb = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const m = VISION[vision];
  return [0, 3, 6].map((i) =>
    Math.min(1, Math.max(0, m[i] * rgb[0] + m[i + 1] * rgb[1] + m[i + 2] * rgb[2])),
  );
}

/** The same colour as a hex again (takes #rgb too), for drawing what that viewer sees. */
export function simulate(hex, vision) {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex;
  return `#${linear(full, vision)
    .map((c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))
    .map((c) =>
      Math.round(c * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** An SVG drawing with every fill, stroke, gradient and shadow colour as that viewer sees it. */
export function simulateSvg(svg, vision) {
  return svg.replace(
    /((?:fill|stroke|stop-color|flood-color)(?:="|:))(#(?:[0-9a-f]{6}|[0-9a-f]{3}))\b/gi,
    (_, attr, hex) => attr + simulate(hex, vision),
  );
}

/** A colour as that viewer gets it, in OKLab (lightness, green-red, blue-yellow), all x100. */
export function seen(hex, vision) {
  const [r, g, b] = linear(hex, vision);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const u = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    100 * (0.2104542553 * l + 0.793617785 * u - 0.0040720468 * s),
    100 * (1.9779984951 * l - 2.428592205 * u + 0.4505937099 * s),
    100 * (0.0259040371 * l + 0.7827717662 * u - 0.808675766 * s),
  ];
}

/** Lightness difference and colour distance of two colours for that viewer. */
export function apart(a, b, vision) {
  const x = seen(a, vision);
  const y = seen(b, vision);
  return { light: Math.abs(x[0] - y[0]), dist: Math.hypot(...x.map((v, i) => v - y[i])) };
}

/** Under this distance two fruits are easy to mix up at game size. */
export const TOO_CLOSE = 12;

/** Every pair of the chain with its worst colour-blind distance, closest first. */
export function pairs(chain) {
  return chain
    .flatMap((a, i) =>
      chain.slice(i + 1).map((b, j) => {
        const worst = ['deutan', 'protan']
          .map((v) => ({ vision: v, ...apart(a.color, b.color, v) }))
          .sort((p, q) => p.dist - q.dist)[0];
        return { a: a.id, b: b.id, steps: j + 1, normal: apart(a.color, b.color, 'normal'), worst };
      }),
    )
    .sort((p, q) => p.worst.dist - q.worst.dist);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { chain } = JSON.parse(readFileSync('data/fruits/chain.json', 'utf8'));
  for (const [id, color] of process.argv.slice(2).map((a) => a.split('=')))
    chain.find((f) => f.id === id).color = color;
  console.log('pair                     steps  normal(light/dist)  colour-blind(light/dist)');
  for (const p of pairs(chain)) {
    if (p.worst.dist >= TOO_CLOSE && p.steps > 1) continue;
    console.log(
      `${`${p.a} + ${p.b}`.padEnd(25)}${String(p.steps).padEnd(7)}${`${p.normal.light.toFixed(0)} / ${p.normal.dist.toFixed(0)}`.padEnd(20)}` +
        `${p.worst.light.toFixed(0)} / ${p.worst.dist.toFixed(0)} ${p.worst.vision}${p.worst.dist < TOO_CLOSE ? '  TOO CLOSE' : ''}`,
    );
  }
}
