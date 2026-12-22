import { describe, expect, it } from 'vitest';
import { BLOCK_SKINS } from '../content';
import { BLOCK_STAGES, blockArt, blockIconUrl, blockStage, cast } from './index';

describe('block art', () => {
  it('every look has a picture for each number of hits left, all different', () => {
    for (const id of BLOCK_SKINS) {
      const fronts = Array.from(
        { length: BLOCK_STAGES },
        (_, i) => blockStage(blockArt[id], i + 1).front,
      );
      expect(new Set(fronts).size).toBe(BLOCK_STAGES);
      // The sticker style: dark outline everywhere, white edge behind.
      for (let left = 1; left <= BLOCK_STAGES; left++) {
        const s = blockStage(blockArt[id], left);
        expect(s.front).toContain('#2A1A20');
        expect(s.back).toContain('stroke="#fff"');
      }
    }
  });

  it('more hits than there are pictures show the strongest one', () => {
    expect(blockStage(blockArt.crate, 9)).toBe(blockStage(blockArt.crate, BLOCK_STAGES));
  });

  it('the menu picture shows the fruit inside the block', () => {
    const a = decodeURIComponent(blockIconUrl(cast, blockArt, 'cherry', 'crate', 2));
    expect(a).toContain('cherry-base');
    expect(a).not.toBe(decodeURIComponent(blockIconUrl(cast, blockArt, 'cherry', 'sand', 2)));
  });
});
