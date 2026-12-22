import { Texture } from 'pixi.js';
import { faceAnchor, rasteriseFruit, type Cast, type Situation } from '../art';
import type { FruitDef } from '../content';

export interface TierTextures {
  base: Texture;
  faces: Record<Situation, Texture>;
  /** The point the face stays on and turns around. */
  faceAnchor: { x: number; y: number };
}

/** Rasterise every fruit from its vector art at `pixelsPerUnit` device pixels per world unit. */
export async function buildTextures(
  cast: Cast,
  chain: readonly FruitDef[],
  pixelsPerUnit: number,
): Promise<TierTextures[]> {
  const all = await Promise.all(
    chain.map((f) => rasteriseFruit(cast, f.id, f.radius, pixelsPerUnit)),
  );
  return all.map((t, i) => ({
    faceAnchor: faceAnchor(cast, chain[i]?.id ?? ''),
    base: Texture.from(t.base),
    faces: {
      idle: Texture.from(t.faces.idle),
      falling: Texture.from(t.faces.falling),
      squished: Texture.from(t.faces.squished),
      merge: Texture.from(t.faces.merge),
      danger: Texture.from(t.faces.danger),
      sleep: Texture.from(t.faces.sleep),
    },
  }));
}

export function destroyTextures(set: readonly TierTextures[]) {
  for (const t of set) {
    t.base.destroy(true);
    for (const face of Object.values(t.faces)) face.destroy(true);
  }
}
