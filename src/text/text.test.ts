import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BLOCK_SKINS, fruitChain } from '../content';
import { POWERUP_IDS } from '../powerups';
import { RULE_IDS } from '../rules';
import { hasText, num, parseTexts, t } from '.';

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [path] : [];
  });
}

describe('texts', () => {
  it('writes numbers one way: whole, with commas', () => {
    expect([0, 999, 1303, 1302.6, 234567].map(num)).toEqual([
      '0',
      '999',
      '1,303',
      '1,303',
      '234,567',
    ]);
  });

  it('writes big scores short, never rounded up', () => {
    expect([999999, 1e6, 1234567, 99_990_000, 2.5e9, 3e12, 4e15].map(num)).toEqual([
      '999,999',
      '1M',
      '1.2M',
      '99.9M',
      '2.5B',
      '3T',
      '4,000T',
    ]);
  });

  it('fills places and refuses missing keys or values', () => {
    expect(t('card.title', { n: 7 })).toBe('Level 7');
    expect(() => t('nope.nothing')).toThrow(/No text/);
    expect(() => t('card.title')).toThrow(/needs \{n\}/);
  });

  it('flattens groups and rejects numbers', () => {
    expect([...parseTexts({ a: { b: 'x' }, c: 'y' }).keys()]).toEqual(['a.b', 'c']);
    expect(() => parseTexts({ a: 3 })).toThrow();
  });

  it('has a text for every fruit, rule and power-up', () => {
    for (const f of fruitChain) {
      expect(hasText(`fruitPlural.${f.id}`)).toBe(true);
      expect(hasText(`fruitSingular.${f.id}`)).toBe(true);
    }
    for (const id of RULE_IDS)
      expect(hasText(`rule.${id}.text`) && hasText(`rule.${id}.name`)).toBe(true);
    for (const id of BLOCK_SKINS)
      expect(hasText(`block.${id}.name`) && hasText(`block.${id}.many`)).toBe(true);
    for (const id of POWERUP_IDS)
      expect(hasText(`powerup.${id}.text`) && hasText(`powerup.${id}.name`)).toBe(true);
  });

  it('has every key the code asks for', () => {
    const missing: string[] = [];
    for (const file of sources('src')) {
      for (const m of readFileSync(file, 'utf8').matchAll(/\bt\('([\w.-]+)'/g)) {
        const key = m[1];
        if (key && !hasText(key)) missing.push(`${file}: ${key}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
