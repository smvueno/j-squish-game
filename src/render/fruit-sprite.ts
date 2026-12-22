import { Container, Sprite, type Texture } from 'pixi.js';
import type { TierTextures } from './textures';

/** One fruit on screen: body and face sprites inside a container that carries the squash. */
export interface FruitSprite {
  container: Container;
  base: Sprite;
  face: Sprite;
  /** The block round a trapped fruit: a part behind it and a part over it. Hidden while it is free. */
  back: Sprite;
  front: Sprite;
}

export function createFruitSprite(anchorX: number, anchorY: number): FruitSprite {
  const [back, base, face, front] = [new Sprite(), new Sprite(), new Sprite(), new Sprite()];
  for (const s of [back, base, face, front]) s.anchor.set(anchorX, anchorY);
  back.visible = false;
  front.visible = false;
  const container = new Container();
  container.addChild(back, base, face, front);
  return { container, base, face, back, front };
}

/** Point both sprites at a tier's textures and size them to `widthPx` x `heightPx`. */
export function setLook(
  s: FruitSprite,
  t: TierTextures,
  situation: keyof TierTextures['faces'],
  widthPx: number,
  heightPx: number,
) {
  const face = t.faces[situation];
  if (s.base.texture !== t.base) s.base.texture = t.base;
  if (s.face.texture !== face) s.face.texture = face;
  s.base.width = widthPx;
  s.base.height = heightPx;
  s.face.width = widthPx;
  s.face.height = heightPx;
  s.face.anchor.set(t.faceAnchor.x, t.faceAnchor.y);
}

/** Turn the body and the face, each by its own angle. The face stays on its point of the body. Call after setLook. */
export function setTurn(s: FruitSprite, body: number, face: number) {
  s.base.rotation = body;
  s.face.rotation = face;
  const x = (s.face.anchor.x - s.base.anchor.x) * s.base.width;
  const y = (s.face.anchor.y - s.base.anchor.y) * s.base.height;
  const [cos, sin] = [Math.cos(body), Math.sin(body)];
  s.face.position.set(x * cos - y * sin, x * sin + y * cos);
}

/**
 * Put the fruit in a block (null = free): the fruit shrinks to `fruitScale` and all of it leans by
 * `lean` together, so its face stays in the block's window. Call after setLook and setTurn.
 */
export function setBlock(
  s: FruitSprite,
  t: { back: Texture; front: Texture } | null,
  fruitScale: number,
  lean: number,
) {
  s.back.visible = t !== null;
  s.front.visible = t !== null;
  if (!t) return;
  const { width, height } = s.base;
  for (const [part, texture] of [
    [s.back, t.back],
    [s.front, t.front],
  ] as const) {
    if (part.texture !== texture) part.texture = texture;
    part.width = width;
    part.height = height;
    part.rotation = lean;
  }
  for (const part of [s.base, s.face]) {
    part.width = width * fruitScale;
    part.height = height * fruitScale;
  }
  setTurn(s, lean, lean);
}
