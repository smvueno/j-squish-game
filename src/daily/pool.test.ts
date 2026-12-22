import { describe, expect, it } from 'vitest';
import dailyJson from '../../data/levels/daily.json';
import { tuningHash } from '../content';
import { dailyDef, dailyLevel, dailyTables, defsHash, poolSize } from './pool';

const defs = dailyJson.levels.map((l) => dailyDef(l.number, l.attempt));

describe('daily pool', () => {
  it('was verified on what it is built from now', () => {
    // Fails after a change to the tuning, the generator, the rules or daily-gen.json:
    // run `npm run daily:verify` and commit data/levels/daily.json.
    expect(dailyJson.tuningHash, 'tuning changed: run npm run daily:verify').toBe(tuningHash);
    expect(dailyJson.generatorVersion).toBe(dailyTables.version);
    expect(dailyJson.defsHash, 'levels changed: run npm run daily:verify').toBe(defsHash(defs));
  });

  it('holds half a year of short, cleared, varied levels', () => {
    expect(poolSize).toBeGreaterThanOrEqual(180);
    expect(dailyJson.levels.map((l) => l.number)).toEqual(
      Array.from({ length: poolSize }, (_, i) => i + 1),
    );
    const [length] = dailyTables.length.points;
    for (const l of dailyJson.levels) {
      expect(l.clearRate).toBeGreaterThanOrEqual(dailyTables.verify.minClearRate);
      expect(l.seconds).toBeGreaterThanOrEqual(
        (length?.min ?? 0) * dailyTables.length.breakShare - 0.1,
      );
      expect(l.seconds).toBeLessThanOrEqual(length?.max ?? 0);
    }
    // No survive day: it cannot be lost by dropping in one spot, which also earned its stars.
    expect(new Set(defs.map((d) => d.goal.kind))).toEqual(new Set(['make', 'score', 'break']));
    const feel = defs.map(
      (d) =>
        `${d.goal.kind}+${d.rules
          .map((r) => r.id)
          .sort()
          .join()}`,
    );
    feel.forEach((f, i) => {
      expect(f, `day ${String(i + 1)}`).not.toBe(feel[(i || feel.length) - 1]);
    });
  });

  it('the date picks the level: the same all day, another the next, repeating after the pool', () => {
    expect(dailyLevel(20443).def).toEqual(dailyLevel(20443).def);
    expect(dailyLevel(20444).def.seed).not.toBe(dailyLevel(20443).def.seed);
    expect(dailyLevel(20443 + poolSize).def).toEqual(dailyLevel(20443).def);
    expect(dailyLevel(20443)).toMatchObject({ verified: true });
  });
});
