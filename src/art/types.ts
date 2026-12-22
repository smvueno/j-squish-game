/** The six situations every fruit has a face for. `merge` = about to merge. */
export const SITUATIONS = ['idle', 'falling', 'squished', 'merge', 'danger', 'sleep'] as const;
export type Situation = (typeof SITUATIONS)[number];

/** Vector source of one fruit: a body group and one face group per situation. */
export interface FruitLayers {
  base: string;
  faces: Record<Situation, string>;
  /** The point of the body the face stays on and turns around, in svg units. Default: the body centre. */
  faceAt?: readonly [number, number];
}

/** data/art/cast.json, checked. */
export interface Cast {
  /** SVG viewBox shared by every layer: x, y, width, height. */
  viewBox: readonly [number, number, number, number];
  /** Body circle inside the viewBox. */
  body: { cx: number; cy: number; r: number };
  /** Filters, clips, masks and gradients the layers refer to. */
  shared: string;
  fruits: Record<string, FruitLayers>;
}

/** One fruit as pixels: the body and every face, all the same size, all in device pixels. */
export interface FruitTextures {
  base: HTMLCanvasElement;
  faces: Record<Situation, HTMLCanvasElement>;
}
