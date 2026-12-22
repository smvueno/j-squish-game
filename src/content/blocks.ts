/** The looks a block round a trapped fruit can have. A world picks one in data/trail/themes.json; each needs its art, texts, effect recipes and sounds. */
export const BLOCK_SKINS = ['crate', 'sand'] as const;
export type BlockSkin = (typeof BLOCK_SKINS)[number];
