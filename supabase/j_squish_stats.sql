-- J-SQUISH anonymous play statistics. Run once in the Supabase SQL editor (not run automatically).
-- Rows hold no identifier: only the app version, this device's visit number and day count, and results.

create table if not exists public.j_squish_stats (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  app_version text not null,
  -- 'result' = one finished level or endless game; 'session' = summary of a visit (use it for session counts).
  kind text not null check (kind in ('result', 'session')),
  session_number int,
  days_since_first int,
  session_seconds int,
  payload jsonb not null,
  -- A row must stay small, so nobody can stuff the table.
  constraint j_squish_stats_small check (pg_column_size(payload) < 8192 and length(app_version) < 32)
);

create index if not exists j_squish_stats_created_idx on public.j_squish_stats (created_at);

alter table public.j_squish_stats enable row level security;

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

drop policy if exists "anon can insert" on public.j_squish_stats;
create policy "anon can insert" on public.j_squish_stats
  for insert to anon
  with check (
    public.j_squish_from_allowed_origin()
    and pg_column_size(payload) < 8192
  );

revoke all on public.j_squish_stats from anon, authenticated;
grant insert on public.j_squish_stats to anon;

-- Example monthly roll-up (adapt, then run it by hand or on a schedule):
-- create table if not exists public.j_squish_daily (
--   day date not null, app_version text not null, sessions int not null, play_seconds bigint not null,
--   primary key (day, app_version)
-- );
-- insert into public.j_squish_daily
--   select created_at::date, app_version, count(*), sum(session_seconds)
--   from public.j_squish_stats
--   where kind = 'session' and created_at < date_trunc('month', now())
--   group by 1, 2
--   on conflict (day, app_version) do nothing;
-- delete from public.j_squish_stats where created_at < date_trunc('month', now()) - interval '1 month';
