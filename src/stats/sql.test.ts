import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const sql = (name: string) => readFileSync(`supabase/j_squish_${name}.sql`, 'utf8');
const block = (text: string) =>
  text.slice(text.indexOf('-- ALLOWED ORIGINS'), text.indexOf('() to anon;'));

describe('origin guard', () => {
  it('is the same in all three files and used by every insert rule', () => {
    const guard = sql('origin_guard');
    expect(block(guard)).toContain("in ('https://smvueno.github.io')");
    expect(block(sql('stats'))).toBe(block(guard));
    expect(block(sql('feedback'))).toBe(block(guard));
    for (const [text, rules] of [
      [guard, 2],
      [sql('stats'), 1],
      [sql('feedback'), 1],
    ] as const) {
      expect(text.split('public.j_squish_from_allowed_origin()\n    and ').length - 1).toBe(rules);
    }
  });
});
