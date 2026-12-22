import { fail, isRecord, rec } from './validate';

/** Where anonymous play statistics go (a Supabase table). While url or anonKey is empty nothing is sent. */
export interface StatsConfig {
  url: string;
  /** The public (anon) key. Safe to ship: the table only lets it insert. */
  anonKey: string;
  table: string;
}

/** What the owner sets for a public launch (data/config/launch.json). Empty text means "off". */
export interface Launch {
  /** The "Support the game" link. */
  supportUrl: string;
  stats: StatsConfig;
}

const where = 'data/config/launch.json';

function text(raw: Record<string, unknown>, key: string, https: boolean): string {
  const v = raw[key];
  if (typeof v !== 'string') return fail(where, `${key} must be text (empty for off)`);
  if (https && v !== '' && !/^https:\/\//.test(v))
    return fail(where, `${key} must start with https://`);
  return v;
}

export function parseLaunch(raw: unknown): Launch {
  if (!isRecord(raw)) return fail(where, 'must be an object');
  const s = rec(raw, 'stats', where);
  return {
    supportUrl: text(raw, 'supportUrl', true),
    stats: {
      url: text(s, 'url', true),
      anonKey: text(s, 'anonKey', false),
      table: text(s, 'table', false),
    },
  };
}
