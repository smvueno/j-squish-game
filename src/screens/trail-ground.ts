import { coastAt, themeFor, type Band, type Terrain } from '../trail';

const f = (v: number) => v.toFixed(1);

/** A flat x,y list as an SVG path, x stretched by sx and y turned to point down. */
function lineD(pts: readonly number[], sx: number): string {
  let d = '';
  for (let i = 0; i < pts.length; i += 2)
    d += `${i === 0 ? 'M' : 'L'}${f((pts[i] as number) * sx)} ${f(-(pts[i + 1] as number))}`;
  return d;
}
const stroke = (d: string, color: string, w: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

/** Small seeded numbers for the field patches, so the ground looks the same every time. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Soft fields of lighter and darker ground, so the world is not one flat colour. */
function fields(tr: Terrain, sx: number): string {
  const p = themeFor(tr.world).palette;
  const rnd = seeded(tr.world * 7919);
  let out = '';
  let row = 0;
  for (let y = tr.lo + 60; y < tr.hi; y += 150) {
    for (const side of [-1, 1]) {
      const x = side * (60 + rnd() * 110);
      const rx = 80 + rnd() * 70;
      const ry = 46 + rnd() * 30;
      const color = (row + (side > 0 ? 1 : 0)) % 2 === 0 ? p.ground[1] : p.ground[2];
      out += `<ellipse cx="${f(x * sx)}" cy="${f(-y)}" rx="${f(rx * sx)}" ry="${f(ry)}" fill="${color}"/>`;
    }
    row++;
  }
  return out;
}

/** Is the point (x, y) inside or at the mouth of an inlet (so the surf line breaks there)? */
const atMouth = (bands: Band[], x: number, y: number) =>
  bands.some((b) => {
    for (let i = 0; i < b.pts.length; i += 2)
      if (Math.hypot((b.pts[i] as number) - x, (b.pts[i + 1] as number) - y) < b.half + 8)
        return true;
    return false;
  });

/** Sand, shallows, deep water and the surf line of the sea. */
function sea(tr: Terrain, sx: number): string {
  const s = tr.sea;
  if (!s) return '';
  const p = themeFor(tr.world).palette;
  const coast: number[] = [];
  const deep: number[] = [];
  for (let i = 0; i < s.xs.length; i++) {
    const y = s.y0 + i * s.step;
    coast.push(s.xs[i] as number, y);
    deep.push((s.xs[i] as number) + s.side * 30, y);
  }
  const far = s.side * 420 * sx;
  const close = (d: string) => `${d}L${f(far)} ${f(-tr.hi)}L${f(far)} ${f(-tr.lo)}Z`;
  let surf = '';
  let open = false;
  for (let y = tr.lo; y <= tr.hi; y += 8) {
    const x = coastAt(s, y);
    if (atMouth(tr.bands, x, y)) {
      open = false;
      continue;
    }
    surf += `${open ? 'L' : 'M'}${f(x * sx)} ${f(-y)}`;
    open = true;
  }
  const foam = (dx: number, dy: number) => {
    let d = '';
    for (let y = tr.lo; y <= tr.hi; y += 14) {
      const x = coastAt(s, y) + s.side * (dx + 3 * Math.sin(y / 9 + dy));
      d += `${d === '' ? 'M' : 'L'}${f(x * sx)} ${f(-y)}`;
    }
    return d;
  };
  return (
    stroke(lineD(coast, sx), p.shore, 34) +
    `<path d="${close(lineD(coast, sx))}" fill="${p.water[1]}"/>` +
    `<path d="${close(lineD(deep, sx))}" fill="${p.water[0]}"/>` +
    `<g class="surf-foam">${stroke(foam(14, 1), '#ffffff', 3, ' stroke-dasharray="10 16" opacity="0.8"')}</g>` +
    `<g class="surf-line">${stroke(surf, p.water[2], 5)}</g>`
  );
}

/** Streams, inlets and the pond: water with a light rim, on a band of shore. */
function inland(tr: Terrain, sx: number): string {
  const p = themeFor(tr.world).palette;
  let out = '';
  for (const b of tr.bands) out += stroke(lineD(b.pts, sx), p.shore, b.half * 2 + 12);
  const pond = tr.pond;
  if (pond) {
    const e = (grow: number, fill: string) =>
      `<ellipse cx="${f(pond.x * sx)}" cy="${f(-pond.y)}" rx="${f((pond.rx + grow) * sx)}" ry="${f(pond.ry + grow * 0.7)}" fill="${fill}"/>`;
    out += e(7, p.shore) + e(0, p.water[1]) + e(-6, p.water[0]);
  }
  for (const b of tr.bands) {
    const d = lineD(b.pts, sx);
    out += stroke(d, p.water[1], b.half * 2);
    if (!b.inlet) out += stroke(d, p.water[0], b.half * 2 - 10);
  }
  return out;
}

/** Where a world starts, its ground hangs over the world before in soft waves instead of a straight line. */
function edge(tr: Terrain, sx: number): string {
  if (tr.world === 1) return '';
  const color = themeFor(tr.world).palette.ground[0];
  let d = `M${f(-420 * sx)} ${f(-tr.lo - 40)}`;
  for (let x = -420; x <= 420; x += 10)
    d += `L${f(x * sx)} ${f(-tr.lo + 12 + 7 * Math.sin(x / 23))}`;
  d += `L${f(420 * sx)} ${f(-tr.lo - 40)}Z`;
  return `<path d="${d}" fill="${color}"/>`;
}

/** A world's ground as SVG markup: fields, water, shores. Drawn once per world and kept. */
export function groundMarkup(tr: Terrain, sx: number): string {
  return `<g class="ground">${edge(tr, sx)}${fields(tr, sx)}${inland(tr, sx)}${sea(tr, sx)}</g>`;
}
