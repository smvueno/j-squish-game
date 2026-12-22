The daily challenge: one level per calendar day, the same for everyone, and its streak. Headless.

- index.ts: public interface (dayNumber, dailyLevel, completeDaily, dailyView, the pool for the verify tool)
- day.ts: the device's calendar day as a number; it changes at local midnight (day.test.ts)
- pool.ts: the bot-verified pool (`data/levels/daily-gen.json` how levels are made, `daily.json` which passed, written by `npm run daily:verify`); day number modulo pool size picks one, so it works offline (pool.test.ts fails when the pool needs verifying again); no survive days: they cannot be lost or played badly enough to matter for stars
- streak.ts: days in a row; one missed day is free when the last free one is 7 days or more before; a date going backwards never grows the streak; up to 2 days back is travel, further back starts counting from today; dates that turn without real time passing add one streak day at most (streak.test.ts)
