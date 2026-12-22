import { SITUATIONS, type Cast, type FruitLayers } from './types';

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function text(v: unknown, where: string): string {
  if (typeof v !== 'string' || v === '')
    throw new Error(`data/art/cast.json: ${where} must be text`);
  return v;
}

function num(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`data/art/cast.json: ${where} must be a number`);
  }
  return v;
}

function parseFruit(id: string, raw: unknown): FruitLayers {
  if (!isRecord(raw) || !isRecord(raw.faces))
    throw new Error(`data/art/cast.json: ${id} is broken`);
  const faces = {} as FruitLayers['faces'];
  for (const s of SITUATIONS) faces[s] = text(raw.faces[s], `${id}.faces.${s}`);
  const layers: FruitLayers = { base: text(raw.base, `${id}.base`), faces };
  if (raw.faceAt !== undefined) {
    if (!Array.isArray(raw.faceAt)) throw new Error(`data/art/cast.json: ${id}.faceAt is broken`);
    layers.faceAt = [num(raw.faceAt[0], `${id}.faceAt`), num(raw.faceAt[1], `${id}.faceAt`)];
  }
  return layers;
}

/** Check the art file once at load, so a missing face fails here and not mid-game. */
export function parseCast(raw: unknown, fruitIds: readonly string[]): Cast {
  if (!isRecord(raw) || !isRecord(raw.fruits) || !isRecord(raw.body)) {
    throw new Error('data/art/cast.json: expected viewBox, body, shared and fruits');
  }
  const vb = raw.viewBox;
  if (!Array.isArray(vb) || vb.length !== 4) throw new Error('data/art/cast.json: bad viewBox');
  const fruits: Cast['fruits'] = {};
  for (const id of fruitIds) fruits[id] = parseFruit(id, raw.fruits[id]);
  return {
    viewBox: [
      num(vb[0], 'viewBox'),
      num(vb[1], 'viewBox'),
      num(vb[2], 'viewBox'),
      num(vb[3], 'viewBox'),
    ],
    body: {
      cx: num(raw.body.cx, 'body.cx'),
      cy: num(raw.body.cy, 'body.cy'),
      r: num(raw.body.r, 'body.r'),
    },
    shared: text(raw.shared, 'shared'),
    fruits,
  };
}

/** A stand-alone SVG document for one layer group, `width` x `height` device pixels. */
export function layerSvg(cast: Cast, group: string, width: number, height: number): string {
  const [x, y, w, h] = cast.viewBox;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" ` +
    `viewBox="${String(x)} ${String(y)} ${String(w)} ${String(h)}"><defs>${cast.shared}</defs>${group}</svg>`
  );
}
