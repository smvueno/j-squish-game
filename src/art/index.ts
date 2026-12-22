import blocksJson from '../../data/art/blocks.json';
import castJson from '../../data/art/cast.json';
import { fruitChain } from '../content';
import vegJson from '../../data/art/veg.json';
import { POWERUP_IDS } from '../powerups';
import { parseBlocks } from './blocks';
import { parseCast } from './cast';
import { parseVeg } from './veg';

export { rasteriseFruit, faceAnchor, spriteFrame } from './raster';
export { blockIconUrl, fruitIconUrl } from './icon';
export { BLOCK_STAGES, blockStage, rasteriseBlock, type BlockArt } from './blocks';
export { vegDefs, vegSvg, VEG_FACES, type VegCast, type VegFace } from './veg';
export { SITUATIONS } from './types';
export type { Cast, FruitTextures, Situation } from './types';

/** The approved Bold Sticker Pop cast: vector layers for every fruit of the chain. */
export const cast = parseCast(
  castJson,
  fruitChain.map((f) => f.id),
);

/** The blocks round trapped fruit, one look per kind of world. */
export const blockArt = parseBlocks(blocksJson);

/** The approved power-up vegetables, in the same style. */
export const veg = parseVeg(vegJson, POWERUP_IDS);
