import { layerSvg } from './cast';
import { SITUATIONS, type Cast, type FruitTextures, type Situation } from './types';

/** Svg units from the body centre to the edge of the sticker border; this maps onto the physics radius. */
const FIT_UNITS = 84;

/** Texture size in device pixels for a fruit of this world radius. */
export function textureSize(cast: Cast, radius: number, pixelsPerUnit: number) {
  const s = (radius * pixelsPerUnit) / FIT_UNITS;
  return { width: Math.ceil(cast.viewBox[2] * s), height: Math.ceil(cast.viewBox[3] * s) };
}

/** Sprite size in world units and the anchor (body centre) for a fruit of this radius. */
export function spriteFrame(cast: Cast, radius: number) {
  const k = radius / FIT_UNITS;
  const [vx, vy, vw, vh] = cast.viewBox;
  return {
    width: vw * k,
    height: vh * k,
    anchorX: (cast.body.cx - vx) / vw,
    anchorY: (cast.body.cy - vy) / vh,
  };
}

/** The point this fruit's face stays on and turns around, as an anchor of the sprite. */
export function faceAnchor(cast: Cast, fruitId: string) {
  const [x, y] = cast.fruits[fruitId]?.faceAt ?? [cast.body.cx, cast.body.cy];
  const [vx, vy, vw, vh] = cast.viewBox;
  return { x: (x - vx) / vw, y: (y - vy) / vh };
}

/** Draws an SVG document to a canvas. */
export async function draw(svg: string, width: number, height: number): Promise<HTMLCanvasElement> {
  const img = new Image(width, height);
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas is not available');
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

/**
 * Rasterise one fruit from its vector layers at the device's real pixel size.
 * `pixelsPerUnit` is device pixels per world unit, so a phone at 3x gets 3x the pixels.
 */
export async function rasteriseFruit(
  cast: Cast,
  fruitId: string,
  radius: number,
  pixelsPerUnit: number,
): Promise<FruitTextures> {
  const layers = cast.fruits[fruitId];
  if (!layers) throw new Error(`No art for fruit ${fruitId}`);
  const { width, height } = textureSize(cast, radius, pixelsPerUnit);
  const [base, ...faces] = await Promise.all([
    draw(layerSvg(cast, layers.base, width, height), width, height),
    ...SITUATIONS.map((s) => draw(layerSvg(cast, layers.faces[s], width, height), width, height)),
  ]);
  const byName = {} as Record<Situation, HTMLCanvasElement>;
  SITUATIONS.forEach((s, i) => {
    const canvas = faces[i];
    if (!canvas) throw new Error(`Face ${s} of ${fruitId} did not draw`);
    byName[s] = canvas;
  });
  return { base, faces: byName };
}
