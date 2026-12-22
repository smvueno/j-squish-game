/** The three faces of a power-up vegetable: in its slot, armed, and when it fires. */
export const VEG_FACES = ['idle', 'ready', 'acting'] as const;
export type VegFace = (typeof VEG_FACES)[number];

/** One part of a vegetable's acting effect, with the CSS class (and style) that animates it. */
export interface EffectPart {
  id: string;
  svg: string;
  cls: string;
  style: string;
}

export interface VegLayers {
  base: string;
  faces: Record<VegFace, string>;
  /** Svg y of the bottom of the body: the squash pivots here. */
  foot: number;
  /** The vegetable's own colour, for its slot and card. */
  tint: string;
  effect: EffectPart[];
}

/** data/art/veg.json, checked. */
export interface VegCast {
  viewBox: readonly number[];
  /** Room around the body for the effect. */
  wideViewBox: readonly number[];
  body: { cx: number; cy: number; r: number };
  /** Svg units from the body centre to the effect's outer edge. */
  effectRadius: number;
  shared: string;
  veg: Record<string, VegLayers>;
}

const WHERE = 'data/art/veg.json';
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, where: string): string {
  if (typeof v !== 'string') throw new Error(`${WHERE}: ${where} must be text`);
  return v;
}
function num(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v))
    throw new Error(`${WHERE}: ${where} must be a number`);
  return v;
}
function box(v: unknown, where: string): number[] {
  if (!Array.isArray(v) || v.length !== 4) throw new Error(`${WHERE}: bad ${where}`);
  return v.map((n, i) => num(n, `${where}[${String(i)}]`));
}

function parseOne(id: string, raw: unknown): VegLayers {
  if (!isRecord(raw) || !isRecord(raw.faces) || !Array.isArray(raw.effect))
    throw new Error(`${WHERE}: ${id} is broken`);
  const faces = {} as Record<VegFace, string>;
  for (const f of VEG_FACES) faces[f] = text(raw.faces[f], `${id}.faces.${f}`);
  const effect = raw.effect.map((p: unknown, i) => {
    const at = `${id}.effect[${String(i)}]`;
    if (!isRecord(p)) throw new Error(`${WHERE}: ${at} is broken`);
    return {
      id: text(p.id, `${at}.id`),
      svg: text(p.svg, `${at}.svg`),
      cls: text(p.cls, `${at}.cls`),
      style: text(p.style, `${at}.style`),
    };
  });
  if (effect.length === 0) throw new Error(`${WHERE}: ${id} has no effect`);
  return {
    base: text(raw.base, `${id}.base`),
    faces,
    foot: num(raw.foot, `${id}.foot`),
    tint: text(raw.tint, `${id}.tint`),
    effect,
  };
}

/** Check the vegetable art once at load. */
export function parseVeg(raw: unknown, ids: readonly string[]): VegCast {
  if (!isRecord(raw) || !isRecord(raw.veg) || !isRecord(raw.body))
    throw new Error(`${WHERE}: expected viewBox, body, shared and veg`);
  const veg: Record<string, VegLayers> = {};
  for (const id of ids) veg[id] = parseOne(id, raw.veg[id]);
  return {
    viewBox: box(raw.viewBox, 'viewBox'),
    wideViewBox: box(raw.wideViewBox, 'wideViewBox'),
    body: {
      cx: num(raw.body.cx, 'body.cx'),
      cy: num(raw.body.cy, 'body.cy'),
      r: num(raw.body.r, 'body.r'),
    },
    effectRadius: num(raw.effectRadius, 'effectRadius'),
    shared: text(raw.shared, 'shared'),
    veg,
  };
}

/** A hidden SVG with the filters, clips and masks every vegetable refers to; put it in the page once. */
export const vegDefs = (c: VegCast): string =>
  `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${c.shared}</defs></svg>`;

/**
 * One vegetable as inline SVG markup (CSS animates its parts: classes veg, f-<face>, sq, spin and
 * the effect's own). With effect, the wide frame holds the acting effect behind the body.
 */
export function vegSvg(c: VegCast, id: string, face: VegFace, effect = false): string {
  const v = c.veg[id];
  if (!v) throw new Error(`No art for vegetable ${id}`);
  const { cx, cy } = c.body;
  const fx = effect
    ? `<g class="effect">${v.effect
        .map(
          (p) =>
            `<g class="${p.cls}" style="transform-origin:${String(cx)}px ${String(cy)}px;${p.style}">${p.svg}</g>`,
        )
        .join('')}</g>`
    : '';
  const vb = (effect ? c.wideViewBox : c.viewBox).join(' ');
  return (
    `<svg class="veg f-${face}" viewBox="${vb}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `${fx}<g class="sq" style="transform-origin:${String(cx)}px ${String(v.foot)}px">${v.base}${v.faces[face]}</g></svg>`
  );
}
