import { describe, expect, it } from 'vitest';
import { veg, vegSvg, VEG_FACES } from './index';
import { POWERUP_IDS } from '../powerups';

describe('vegetable art', () => {
  it('every power-up has a body, three faces and an acting effect, without a ground shadow', () => {
    for (const id of POWERUP_IDS) {
      const v = veg.veg[id];
      expect(v?.effect.length).toBeGreaterThan(0);
      for (const f of VEG_FACES) expect(v?.faces[f]).toContain(`face-${id}-${f}`);
      expect(v?.base).not.toContain('ground-shadow');
      expect(v?.base).toContain(`${id}-outline`);
    }
  });

  it('builds the wide frame with the effect behind the body only when asked', () => {
    const plain = vegSvg(veg, 'radish', 'idle');
    expect(plain).not.toContain('class="effect"');
    const wide = vegSvg(veg, 'radish', 'acting', true);
    expect(wide.indexOf('class="effect"')).toBeLessThan(wide.indexOf('class="sq"'));
    expect(wide).toContain(veg.wideViewBox.join(' '));
  });
});
