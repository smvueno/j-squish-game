import { describe, expect, it } from 'vitest';
import { emptyDaily, type DailyLog } from '../storage';
import { completeDaily, dailyView } from './streak';

const DAY = 86_400_000;
const noon = (day: number) => (day + 0.5) * DAY;
const win = (log: DailyLog, day: number, score = 100, now = noon(day)) =>
  completeDaily(log, day, { score, stars: 1 }, now);
const played = (...days: number[]) => days.reduce((log, d) => win(log, d), emptyDaily());

describe('completing a daily', () => {
  it('counts days in a row and keeps the longest run', () => {
    expect(played(100)).toMatchObject({ streak: 1, best: 1, total: 1 });
    expect(played(100, 101, 102)).toMatchObject({ streak: 3, best: 3, total: 3 });
    expect(played(100, 101, 102, 110)).toMatchObject({ streak: 1, best: 3, total: 4 });
  });

  it('a replay the same day only raises the best score and stars', () => {
    const log = completeDaily(
      win(emptyDaily(), 100, 500),
      100,
      { score: 300, stars: 3 },
      noon(100),
    );
    expect(log).toMatchObject({ score: 500, stars: 3, streak: 1, total: 1 });
    expect(win(log, 100, 900).score).toBe(900);
    expect(win(log, 101, 50).score).toBe(50);
  });

  it('forgives one missed day in 7, not two', () => {
    expect(played(100, 102)).toMatchObject({ streak: 2, free: 101 });
    // The next free day is 7 days after the last one at the soonest.
    expect(played(100, 102, 103, 104, 105, 106, 107, 109).streak).toBe(8);
    expect(played(100, 102, 103, 104, 105, 106, 108).streak).toBe(1);
    expect(played(100, 102, 104).streak).toBe(1);
    expect(played(100, 103).streak).toBe(1);
  });

  it('a clock set back never grows the streak, and the date catching up goes on as before', () => {
    const log = played(100, 101);
    expect(win(log, 100)).toBe(log);
    expect(win(log, 99)).toBe(log);
    expect(win(win(log, 99), 102).streak).toBe(3);
  });

  it('up to 2 days back is travel, 3 is a wrong clock', () => {
    const log = played(100, 101, 102);
    expect(win(log, 100)).toBe(log);
    expect(dailyView(log, 100).done).toBe(true);
    expect(dailyView(log, 99).done).toBe(false);
    expect(win(log, 99)).toMatchObject({ day: 99, streak: 3 });
  });

  it('dates that turn without time passing add one streak day at most', () => {
    const now = noon(100);
    let log = win(emptyDaily(), 100, 100, now);
    log = win(log, 101, 100, now + 60_000);
    expect(log.streak).toBe(2);
    log = win(log, 102, 100, now + 120_000);
    expect(log).toMatchObject({ day: 102, streak: 2, total: 3 });
    expect(win(log, 103, 100, now + DAY).streak).toBe(3);
  });

  it('winning either side of midnight, day after day, always counts', () => {
    let log = emptyDaily();
    for (let d = 100; d < 130; d++)
      log = win(log, d, 100, d % 2 ? d * DAY + 60_000 : (d + 1) * DAY - 60_000);
    expect(log.streak).toBe(30);
  });

  it('a long way back keeps the streak as it is and counts on from there', () => {
    const log = played(100, 101, 102);
    const back = win(log, 90);
    expect(back).toMatchObject({ day: 90, streak: 3, total: 3 });
    expect(win(back, 91).streak).toBe(4);
  });

  it('after a clock far ahead is corrected, counting starts again from the real day', () => {
    const wrong = played(100, 101, 500);
    const back = win(wrong, 102);
    expect(back).toMatchObject({ day: 102, streak: 1, total: 3 });
    expect(win(back, 103).streak).toBe(2);
    // Going back and forth between two far dates never builds a streak.
    expect(win(win(back, 500), 103).streak).toBe(1);
  });
});

describe('the streak seen from today', () => {
  const log = played(100, 101, 102);

  it('is done on the day, with that day’s score', () => {
    expect(dailyView(log, 102)).toMatchObject({ done: true, streak: 3, score: 100, risk: false });
    expect(dailyView(log, 101).done).toBe(true);
  });

  it('is open the day after, and at risk only when missing today would end it', () => {
    expect(dailyView(log, 103)).toMatchObject({ done: false, streak: 3, risk: false, score: 0 });
    expect(dailyView(log, 104)).toMatchObject({ streak: 3, risk: true });
    expect(dailyView(log, 105)).toMatchObject({ streak: 0, risk: false, best: 3, total: 3 });
    // The free day is used up: the next day cannot be missed.
    const used = played(100, 101, 103);
    expect(dailyView(used, 104).risk).toBe(true);
    expect(dailyView(used, 105).streak).toBe(0);
  });

  it('starts empty, and a far wrong clock does not lock the daily', () => {
    expect(dailyView(emptyDaily(), 100)).toMatchObject({ done: false, streak: 0, risk: false });
    expect(dailyView(played(500), 100)).toMatchObject({ done: false, streak: 1 });
  });
});
