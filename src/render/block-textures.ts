import { Texture } from 'pixi.js';
import { BLOCK_STAGES, blockStage, rasteriseBlock, type BlockArt, type Cast } from '../art';
import type { BlockSkin, FruitDef } from '../content';

export interface BlockTextures {
  back: Texture;
  front: Texture;
}

/** Biggest fruit a block is drawn for at full sharpness; a bigger one would get this picture enlarged. */
const TOP_TIER = 6;

/**
 * The pictures of one look of block at the current pixel size, one pair per fruit size and stage.
 * Only the look of the level on screen is kept. A set is swapped in whole when it is ready.
 */
export function createBlockTextures(cast: Cast, art: BlockArt, chain: readonly FruitDef[]) {
  let skin: BlockSkin | null = null;
  let ppu = 0;
  let made: BlockTextures[][] = [];
  /** Counts requests, so a slow one that was overtaken is thrown away. */
  let turn = 0;

  const drop = (set: BlockTextures[][]) => {
    for (const t of set.flat()) {
      t.back.destroy(true);
      t.front.destroy(true);
    }
  };

  async function build() {
    const mine = ++turn;
    const look = skin;
    const next = look
      ? await Promise.all(
          chain.slice(0, TOP_TIER + 1).map((f) =>
            Promise.all(
              Array.from({ length: BLOCK_STAGES }, async (_, i) => {
                const c = await rasteriseBlock(cast, blockStage(art[look], i + 1), f.radius, ppu);
                return { back: Texture.from(c.back), front: Texture.from(c.front) };
              }),
            ),
          ),
        )
      : [];
    if (mine !== turn) {
      drop(next);
      return;
    }
    const old = made;
    made = next;
    drop(old);
  }

  return {
    /** The look to keep ready, at this many device pixels per world unit. */
    use(nextSkin: BlockSkin | null, pixelsPerUnit: number) {
      if (nextSkin === skin && Math.abs(pixelsPerUnit - ppu) <= ppu * 0.02) return;
      // Another look must not show the old one while it is being drawn.
      if (nextSkin !== skin) {
        drop(made);
        made = [];
      }
      skin = nextSkin;
      ppu = pixelsPerUnit;
      void build();
    },
    /** Null while the pictures are being drawn. */
    get: (tier: number, left: number): BlockTextures | null =>
      made[Math.min(tier, TOP_TIER)]?.[Math.min(Math.max(left, 1), BLOCK_STAGES) - 1] ?? null,
    /** Size of the fruit inside, against a free one. */
    fruitScale: () => (skin ? art[skin].fruitScale : 1),
    destroy() {
      turn++;
      drop(made);
      made = [];
    },
  };
}
