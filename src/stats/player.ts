import type { PlayerLog } from '../storage';

/** The calendar day, ISO week and month of a date on the device's own clock. */
export function periodKeys(date: Date): { day: string; week: string; month: string } {
  const pad = (n: number, w = 2) => String(n).padStart(w, '0');
  const y = date.getFullYear();
  const m = date.getMonth();
  const d = date.getDate();
  // ISO week: the week belongs to the year that holds its Thursday.
  const thursday = new Date(Date.UTC(y, m, d));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const weekYear = thursday.getUTCFullYear();
  const jan1 = Date.UTC(weekYear, 0, 1);
  const week = Math.ceil(((thursday.getTime() - jan1) / 86_400_000 + 1) / 7);
  return {
    day: `${pad(y, 4)}-${pad(m + 1)}-${pad(d)}`,
    week: `${pad(weekYear, 4)}-W${pad(week)}`,
    month: `${pad(y, 4)}-${pad(m + 1)}`,
  };
}

export interface FirstFlags {
  first_ever: boolean;
  first_today: boolean;
  first_week: boolean;
  first_month: boolean;
}

/**
 * Decides the "first row" flags for a row made now and returns the log with this row recorded.
 * Each flag is true for exactly one row per period, because the log is saved when the row is made
 * (before it is queued or sent), so the queue's order and delay do not matter.
 */
export function claimFlags(log: PlayerLog, date: Date): { flags: FirstFlags; log: PlayerLog } {
  const k = periodKeys(date);
  return {
    flags: {
      first_ever: !log.sent,
      first_today: k.day !== log.day,
      first_week: k.week !== log.week,
      first_month: k.month !== log.month,
    },
    log: { ...log, sent: true, day: k.day, week: k.week, month: k.month },
  };
}
