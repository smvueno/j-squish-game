# Reading feedback

Run `j_squish_feedback.sql` once. Until then messages wait on the players' devices.

In the Supabase SQL editor, newest first:

```sql
select created_at, mood, message, play_seconds / 60 as minutes, sessions, highest_level, stars,
       days_since_first, place, installed, lang, screen, app_version
from public.j_squish_feedback
order by created_at desc;
```

Only players who have really played (they are worth more): add
`where play_seconds >= 600` (10 minutes) before `order by`.

The daily limit is on the player's device only; delete junk rows in the table editor.
