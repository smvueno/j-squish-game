# Counting players from `j_squish_stats`

No player number exists. The device works out flags itself when it makes a row and puts them in `payload`. Rows cannot be linked to each other.

| Field in `payload`                                             | Meaning                                                                                                                                                   |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `first_ever`                                                   | First row ever made on this device. A device that played before the flags existed never sends it.                                                         |
| `first_today`, `first_week`, `first_month`                     | First row made in that calendar day, ISO week, month (device local date). True on exactly one row per device and period, also for rows sent late offline. |
| `totals.highest_level`, `.stars`, `.sessions`, `.play_seconds` | The player's own totals when the row was made. `play_seconds` is time the game actually ran (not paused, not in the background, no menus).                |
| `level.daily.streak`                                           | Set only on a daily challenge (`level.n` is then its number in the daily pool, `level.gen` its own version): days in a row after this result.             |

Read the rows by `kind`: `result` rows are one finished level or endless game; `session` rows are visit summaries (use them for session counts only). A `session` row's `levels`/`endless`/`taps` hold only what is new since the previous part, but never add results up from them: take results from `result` rows. `level.seconds` and `endless.seconds` are play seconds as above; `session_seconds` is wall time since the page loaded, background included.

Use `created_at` for the day, as it is when the row arrived. An offline row arrives late; for the exact day it was made, the flags are right and `created_at` may be later.

```sql
-- Total players (a device that sends a row only counts from its first row)
select count(*) from j_squish_stats where (payload->>'first_ever')::boolean;

-- Players per day / week / month (players who played that period)
select created_at::date as day, count(*) from j_squish_stats
  where (payload->>'first_today')::boolean group by 1 order by 1;
select date_trunc('week', created_at)::date as week, count(*) from j_squish_stats
  where (payload->>'first_week')::boolean group by 1 order by 1;
select date_trunc('month', created_at)::date as month, count(*) from j_squish_stats
  where (payload->>'first_month')::boolean group by 1 order by 1;

-- New players per day
select created_at::date as day, count(*) from j_squish_stats
  where (payload->>'first_ever')::boolean group by 1 order by 1;

-- Day-1 / day-7 / day-30 return: of the players first seen N days ago, how many came back on that day
-- (a first_today row with days_since_first = N). Count by the day they came back:
select
  count(*) filter (where days_since_first = 1)  as day1_returns,
  count(*) filter (where days_since_first = 7)  as day7_returns,
  count(*) filter (where days_since_first = 30) as day30_returns
from j_squish_stats
where (payload->>'first_today')::boolean and kind in ('result', 'session');

-- Day-N return rate for one day of new players: players who started on D, divided into those who came back on D+N
select
  (select count(*) from j_squish_stats where (payload->>'first_ever')::boolean and created_at::date = date '2026-12-21') as new_players,
  (select count(*) from j_squish_stats where (payload->>'first_today')::boolean and days_since_first = 7 and created_at::date = date '2026-12-28') as back_on_day7;

-- Real players versus visits: a few players play many sessions
select max((payload->'totals'->>'sessions')::int) as sessions, count(*) from j_squish_stats group by (payload->'totals'->>'sessions')::int order by 1;
```

`days_since_first` counts days between the first and this visit by UTC day, so it can be off by one around midnight. Rows from before the flags existed (no `first_*` keys) count as false in these queries.
