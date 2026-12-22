import type { DailyLog } from '../storage';

/** One missed day is free if the last free one was at least this many days before it. */
const FREE_EVERY = 7;
/**
 * A clock set back by up to this many days (travel, a small correction) changes nothing until the
 * date catches up. Further back, the saved day was a wrong clock: the streak is kept as it is (not
 * grown) and days are counted on from today.
 */
const CLOCK_SLACK = 2;
const DAY_MS = 86_400_000;
/** How far streak days may run ahead of real time: midnight and travel turn dates early. */
const LEAD_MS = 1.5 * DAY_MS;

const canForgive = (log: DailyLog, missed: number): boolean =>
  log.free === 0 || missed - log.free >= FREE_EVERY;

/**
 * The daily of `day` was won at `now` (ms). A day that is not after the last one never grows
 * anything. Each streak day also uses up a real day (`at`), so dates that turn without time passing
 * (another time zone, a clock set back and forth) add one day at most. A clock set forward past the
 * last seen time cannot be told from real days without accounts.
 */
export function completeDaily(
  log: DailyLog,
  day: number,
  result: { score: number; stars: number },
  now: number,
): DailyLog {
  if (day === log.day)
    return {
      ...log,
      score: Math.max(log.score, result.score),
      stars: Math.max(log.stars, result.stars),
    };
  if (day < log.day)
    return log.day - day > CLOCK_SLACK ? { ...log, ...result, day, free: 0, at: now } : log;
  const missed = day - log.day - 1;
  const forgiven = missed === 1 && canForgive(log, day - 1);
  const goesOn = log.day > 0 && (missed === 0 || forgiven);
  const paid = log.at + DAY_MS;
  const grows = goesOn && paid <= now + LEAD_MS;
  const streak = !goesOn ? 1 : grows ? log.streak + 1 : log.streak;
  return {
    ...result,
    day,
    streak,
    best: Math.max(log.best, streak),
    total: log.total + 1,
    free: forgiven ? day - 1 : goesOn ? log.free : 0,
    at: !goesOn ? now : grows ? Math.max(paid, now) : log.at,
  };
}

/** Where the player stands today. */
export interface DailyView {
  /** Today's daily is won. */
  done: boolean;
  /** Days in a row that still count; 0 once the streak is over. */
  streak: number;
  /** Not done, and the streak ends if today is missed. */
  risk: boolean;
  /** Today's best score and stars; 0 when not done. */
  score: number;
  stars: number;
  best: number;
  total: number;
}

export function dailyView(log: DailyLog, today: number): DailyView {
  const base = { best: log.best, total: log.total, score: 0, stars: 0, risk: false };
  const ahead = log.day - today;
  if (log.day > 0 && ahead >= 0 && ahead <= CLOCK_SLACK)
    return { ...base, done: true, streak: log.streak, score: log.score, stars: log.stars };
  const open = { ...base, done: false };
  if (log.day === 0) return { ...open, streak: 0 };
  if (ahead > 0) return { ...open, streak: log.streak };
  const missed = today - log.day - 1;
  if (missed === 0) return { ...open, streak: log.streak, risk: !canForgive(log, today) };
  if (missed === 1 && canForgive(log, today - 1))
    return { ...open, streak: log.streak, risk: true };
  return { ...open, streak: 0 };
}
