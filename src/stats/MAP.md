Anonymous play statistics. No identifier, name, cookie or precise device data: only the app version, this device's visit number and days since the first visit, screen size class, language, and results.

- index.ts: public interface
- feedback.ts: createFeedback (the player's message and mood with how long they have played, no identifier; 600 characters, a few a day; its own queue key; table in `supabase/j_squish_feedback.sql`, reading it in `supabase/FEEDBACK.md`); feedback.test.ts
- stats.ts: createStats (one row per finished level or endless game, one summary per session holding only what is new since the previous part; `level.seconds` = play seconds counted by `tick`, not wall time; nothing when url or key is empty)
- player.ts: local day, ISO week and month keys; claimFlags (first_ever, first_today, first_week, first_month, decided when the row is made)
- queue.ts: createStatsQueue, the small bounded queue in local storage (at most 100 requests and 120,000 characters, the oldest dropped first) that holds results and summaries until there is a connection; sent oldest first on launch, on the `online` event and after each new one; a request leaves the queue when handed to the network and returns only on a reported failure; fetchTransport (fetch, failures mean try later, never thrown; an automated or headless browser sends nothing, `isAutomated`)
- automated.test.ts: no tool or test run can add rows to the real statistics or feedback tables
- queue.test.ts: cap, order, survives a reload, nothing sent while offline, retry after failure, no duplicates
- stats.test.ts: row shapes, one request per result, empty config sends nothing, no identifier fields

The table and its insert-only rule are in `supabase/j_squish_stats.sql`; `supabase/j_squish_origin_guard.sql` limits inserts to the official site (sql.test.ts).
Player counting (flags and totals in `payload`, no identifier): `supabase/COUNTING_PLAYERS.md`; the device-side log is `player.ts` plus `PlayerLog` in storage.
