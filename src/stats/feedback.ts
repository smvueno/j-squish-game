import type { StatsConfig } from '../content';
import { periodKeys } from './player';
import type { DeviceCounters, Stats, StatsDeps } from './stats';

export type Mood = 'love' | 'okay' | 'not_fun';
/** `sent` means kept in the queue: it goes out now, or when there is a connection. */
export type FeedbackResult = 'sent' | 'short' | 'limit';

export const FEEDBACK_TABLE = 'j_squish_feedback';
export const FEEDBACK_QUEUE_KEY = 'j-squish.feedback-queue';
const SENT_KEY = 'j-squish.feedback-sent';
/** The database checks the same length (supabase/j_squish_feedback.sql). */
export const FEEDBACK_MAX_CHARS = 600;
const MIN_CHARS = 2;
export const FEEDBACK_PER_DAY = 3;

export interface FeedbackDeps {
  config: StatsConfig;
  version: string;
  device: DeviceCounters;
  stats: Pick<Stats, 'totals'>;
  screen: string;
  lang: string;
  /** The game runs as an installed app. */
  installed: () => boolean;
  /** Where the player is: "home", "trail", "level 12", "endless" or "finale". */
  place: () => string;
  date: () => Date;
  /** For the daily limit; null keeps the count for this visit only. */
  store: Pick<Storage, 'getItem' | 'setItem'> | null;
  send: StatsDeps['send'];
}

export interface Feedback {
  /** False while statistics are not configured: no button then. */
  on: boolean;
  submit: (message: string, mood: Mood | null) => FeedbackResult;
}

/**
 * The player's own words, with how much they are worth (how long they have played) and no
 * identifier. A few a day per device.
 */
export function createFeedback(d: FeedbackDeps): Feedback {
  let memory = '';
  /** Messages already sent on this local day. */
  const sentOn = (day: string): number => {
    let raw = memory;
    try {
      raw = d.store?.getItem(SENT_KEY) ?? memory;
    } catch {
      // Storage refused: this visit's memory counts.
    }
    const [when, n] = raw.split(' ');
    return when === day ? Number(n) || 0 : 0;
  };
  const count = (day: string, n: number) => {
    memory = `${day} ${String(n)}`;
    try {
      d.store?.setItem(SENT_KEY, memory);
    } catch {
      // Kept in memory.
    }
  };
  const on = d.config.url !== '' && d.config.anonKey !== '';
  return {
    on,
    submit(message, mood) {
      // Cut by whole characters, as the database counts them.
      const chars = Array.from(message.replaceAll('\0', '').trim());
      if (!on || chars.length < MIN_CHARS) return 'short';
      const day = periodKeys(d.date()).day;
      const n = sentOn(day);
      if (n >= FEEDBACK_PER_DAY) return 'limit';
      count(day, n + 1);
      const row = {
        app_version: d.version,
        lang: d.lang,
        screen: d.screen,
        days_since_first: d.device.daysSinceFirst,
        ...d.stats.totals(),
        place: d.place(),
        installed: d.installed(),
        mood,
        message: chars.slice(0, FEEDBACK_MAX_CHARS).join(''),
      };
      d.send(`${d.config.url.replace(/\/$/, '')}/rest/v1/${FEEDBACK_TABLE}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: d.config.anonKey,
          Authorization: `Bearer ${d.config.anonKey}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(row),
        keepalive: true,
      });
      return 'sent';
    },
  };
}
