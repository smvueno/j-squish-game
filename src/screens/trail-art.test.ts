import { describe, expect, it } from 'vitest';
import { SCENERY_KINDS, themeFor, worldCount } from '../trail';
import { sceneryMarkup } from './scenery-art';

describe('trail art', () => {
  it('draws every scenery kind; every piece has its sticker edge and ink outline', () => {
    const marks = new Set(['tuft', 'wave', 'ripple']);
    for (const kind of SCENERY_KINDS) {
      const svg = sceneryMarkup(kind);
      expect(svg, kind).toContain('<');
      if (marks.has(kind)) continue;
      expect(svg, kind).toContain('sc-st');
      expect(svg, kind).toContain('sc-out');
    }
  });

  it('draws every piece and landmark each world uses', () => {
    for (let w = 1; w <= worldCount(); w++) {
      const s = themeFor(w).scenery;
      const kinds = [...Object.keys(s.items), ...s.landmarks.map((l) => l.kind), s.mark];
      for (const k of kinds) expect(SCENERY_KINDS).toContain(k);
    }
  });
});
