-- J-SQUISH player feedback. Run once in the Supabase SQL editor (not run automatically).
-- Rows hold no identifier: only the message and how much this player has played.

create table if not exists public.j_squish_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  app_version text not null,
  lang text,
  screen text,
  days_since_first int,
  sessions int,
  play_seconds int,
  highest_level int,
  stars int,
  -- Where the player was: home, trail, 'level 12', endless or finale.
  place text,
  installed boolean,
  mood text check (mood in ('love', 'okay', 'not_fun')),
  message text not null check (char_length(message) between 2 and 600),
  -- A row must stay small, so nobody can stuff the table.
  constraint j_squish_feedback_small check (
    length(app_version) < 32 and length(lang) < 16 and length(screen) < 16 and length(place) < 32
  )
);

create index if not exists j_squish_feedback_created_idx on public.j_squish_feedback (created_at);

alter table public.j_squish_feedback enable row level security;

-- The public (anon) key may add rows and nothing else: no select, update or delete.
-- ALLOWED ORIGINS: the only sites whose pages may add rows. To add another (a custom domain, say),
-- add it to the list, exactly as the browser sends it: in ('https://smvueno.github.io', 'https://example.com').
-- The same block is in j_squish_stats.sql, j_squish_feedback.sql and j_squish_origin_guard.sql.
create or replace function public.j_squish_from_allowed_origin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    nullif(current_setting('request.headers', true), '')::json ->> 'origin'
      in ('https://smvueno.github.io'),
    false
  )
$$;
grant execute on function public.j_squish_from_allowed_origin() to anon;

drop policy if exists "anon can insert" on public.j_squish_feedback;
create policy "anon can insert" on public.j_squish_feedback
  for insert to anon
  with check (
    public.j_squish_from_allowed_origin()
    and char_length(message) between 2 and 600
  );

revoke all on public.j_squish_feedback from anon, authenticated;
grant insert on public.j_squish_feedback to anon;
