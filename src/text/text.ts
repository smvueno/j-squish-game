import textJson from '../../data/text/en.json';

type Vars = Record<string, string | number>;

function flatten(raw: unknown, prefix: string, out: Map<string, string>): void {
  if (typeof raw === 'string') {
    out.set(prefix, raw);
    return;
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new Error(`data/text/en.json: ${prefix || 'root'} must be text or a group of texts`);
  for (const [key, value] of Object.entries(raw))
    flatten(value, prefix ? `${prefix}.${key}` : key, out);
}

/** Every player-facing text, by dotted key ("result.winTitle"). */
export function parseTexts(raw: unknown): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  flatten(raw, '', out);
  return out;
}

const texts = parseTexts(textJson);

/** The text for a key, with {name} places filled from `vars`. A missing key or value is a bug, so it throws. */
export function t(key: string, vars: Vars = {}): string {
  const text = texts.get(key);
  if (text === undefined) throw new Error(`No text for "${key}" in data/text/en.json`);
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = vars[name];
    if (v === undefined) throw new Error(`Text "${key}" needs {${name}}`);
    return String(v);
  });
}

const BIG = ['M', 'B', 'T'];

/**
 * THE number format of the game: whole, with thousands commas ("1,303"), and short from a million
 * ("1.2M", cut off rather than rounded up). Every number a player reads that can pass 999 goes
 * through it.
 */
export const num = (n: number): string => {
  let v = Math.round(n);
  if (v < 1e6) return v.toLocaleString('en');
  v /= 1e6;
  let unit = 0;
  for (; v >= 1000 && unit < BIG.length - 1; unit++) v /= 1000;
  return `${(Math.floor(v * 10) / 10).toLocaleString('en')}${BIG[unit] ?? ''}`;
};

/** Whether a key has a text (for the data checks). */
export const hasText = (key: string): boolean => texts.has(key);
