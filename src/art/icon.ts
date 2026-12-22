import type { BlockSkin } from '../content';
import { blockStage, type BlockArt } from './blocks';
import { layerSvg } from './cast';
import type { Cast, Situation } from './types';

const urls = new Map<string, string>();

/**
 * A fruit with its face as one picture for the menus (an image address for <img>). The sticker art is
 * the same vector the jar uses, so the picture matches the game. Made once per fruit and face.
 */
export function fruitIconUrl(cast: Cast, fruitId: string, face: Situation = 'idle'): string {
  const key = `${fruitId}/${face}`;
  const known = urls.get(key);
  if (known) return known;
  const layers = cast.fruits[fruitId];
  if (!layers) throw new Error(`No art for fruit ${fruitId}`);
  const [, , w, h] = cast.viewBox;
  const svg = layerSvg(cast, layers.base + layers.faces[face], w, h);
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  urls.set(key, url);
  return url;
}

/** A fruit trapped in a block with `left` hits to go, as one picture for menus and the Next capsule. */
export function blockIconUrl(
  cast: Cast,
  art: BlockArt,
  fruitId: string,
  skin: BlockSkin,
  left: number,
): string {
  const key = `${fruitId}/${skin}/${String(left)}`;
  const known = urls.get(key);
  if (known) return known;
  const layers = cast.fruits[fruitId];
  if (!layers) throw new Error(`No art for fruit ${fruitId}`);
  const { back, front } = blockStage(art[skin], left);
  const k = String(art[skin].fruitScale);
  const { cx, cy } = cast.body;
  const at = `${String(cx)} ${String(cy)}`;
  const inside = `<g transform="translate(${at}) scale(${k}) translate(${String(-cx)} ${String(-cy)})">${layers.base}${layers.faces.idle}</g>`;
  const [, , w, h] = cast.viewBox;
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(layerSvg(cast, back + inside + front, w, h))}`;
  urls.set(key, url);
  return url;
}
