import { BLOCK_SKINS, type BlockSkin } from '../content';
import { draw, textureSize } from './raster';
import { layerSvg } from './cast';
import type { Cast } from './types';

/** Pictures per look: one for each number of hits left, 1 to this. More hits show the last one. */
export const BLOCK_STAGES = 3;

export interface BlockStage {
  /** Drawn behind the fruit. */
  back: string;
  /** Drawn over it, with a hole for its face. */
  front: string;
}
export interface BlockLayers {
  /** Size of the fruit inside, against a free one. */
  fruitScale: number;
  /** Colours of the pieces that fly off (#rrggbb). */
  chips: string[];
  /** Index 0 = one hit left. */
  stages: BlockStage[];
}
export type BlockArt = Record<BlockSkin, BlockLayers>;

const WHERE = 'data/art/blocks.json';
const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function parseOne(raw: unknown, id: string): BlockLayers {
  const bad = (what: string): never => {
    throw new Error(`${WHERE}: ${id} ${what}`);
  };
  if (!isRecord(raw)) return bad('is missing');
  const { fruitScale, chips, stages } = raw;
  if (typeof fruitScale !== 'number' || fruitScale <= 0 || fruitScale > 1)
    return bad('fruitScale must be above 0 and at most 1');
  if (!Array.isArray(chips) || chips.length === 0) return bad('needs chips');
  if (!Array.isArray(stages) || stages.length !== BLOCK_STAGES)
    return bad(`needs ${String(BLOCK_STAGES)} stages`);
  return {
    fruitScale,
    chips: chips.map((c: unknown) =>
      typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : bad('chips must be #rrggbb'),
    ),
    stages: stages.map((s: unknown) =>
      isRecord(s) && typeof s.back === 'string' && typeof s.front === 'string' && s.front !== ''
        ? { back: s.back, front: s.front }
        : bad('stages need back and front'),
    ),
  };
}

/** Check the block art once at load. */
export function parseBlocks(raw: unknown): BlockArt {
  if (!isRecord(raw) || !isRecord(raw.blocks)) throw new Error(`${WHERE}: expected blocks`);
  const { blocks } = raw;
  return Object.fromEntries(BLOCK_SKINS.map((id) => [id, parseOne(blocks[id], id)])) as BlockArt;
}

/** The stage to draw for `left` hits. */
export function blockStage(art: BlockLayers, left: number): BlockStage {
  const s = art.stages[Math.min(art.stages.length, Math.max(1, left)) - 1];
  if (!s) throw new Error(`${WHERE}: no stage for ${String(left)} hits`);
  return s;
}

/** One stage as two pictures at the device's pixel size, in the same frame as a fruit of this radius. */
export async function rasteriseBlock(
  cast: Cast,
  stage: BlockStage,
  radius: number,
  pixelsPerUnit: number,
): Promise<{ back: HTMLCanvasElement; front: HTMLCanvasElement }> {
  const { width, height } = textureSize(cast, radius, pixelsPerUnit);
  const [back, front] = await Promise.all(
    [stage.back, stage.front].map((g) => draw(layerSvg(cast, g, width, height), width, height)),
  );
  if (!back || !front) throw new Error('A block did not draw');
  return { back, front };
}
