import { describe, expect, it } from 'vitest';
import { parsePowerups, powerupData, POWERUP_IDS } from './index';

describe('data', () => {
  it('every power-up has an aim, three slots are held', () => {
    expect(powerupData.slots).toBe(3);
    for (const id of POWERUP_IDS) expect(['spot', 'fruit']).toContain(powerupData.byId[id].aim);
  });

  it('refuses a power-up without its numbers', () => {
    const raw = structuredClone(powerupData) as unknown as Record<string, unknown>;
    const bad = {
      slots: 3,
      offer: raw.offer,
      powerups: POWERUP_IDS.map((id) => ({ id, aim: powerupData.byId[id].aim, tune: {} })),
    };
    expect(() => parsePowerups(bad)).toThrow(/radius/);
  });
});
