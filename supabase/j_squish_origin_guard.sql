-- J-SQUISH origin guard. Paste the whole file into the Supabase SQL editor and run it; safe to run again.
-- The public (anon) key may add rows only from the sites listed below, and still nothing else.
-- An Origin header is set by browsers. It stops other sites and copies of the game, not a script
-- that forges it.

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

alter table public.j_squish_stats enable row level security;
drop policy if exists "anon can insert" on public.j_squish_stats;
create policy "anon can insert" on public.j_squish_stats
  for insert to anon
  with check (
    public.j_squish_from_allowed_origin()
    and pg_column_size(payload) < 8192
  );
revoke all on public.j_squish_stats from anon, authenticated;
grant insert on public.j_squish_stats to anon;

alter table public.j_squish_feedback enable row level security;
drop policy if exists "anon can insert" on public.j_squish_feedback;
create policy "anon can insert" on public.j_squish_feedback
  for insert to anon
  with check (
    public.j_squish_from_allowed_origin()
    and char_length(message) between 2 and 600
  );
revoke all on public.j_squish_feedback from anon, authenticated;
grant insert on public.j_squish_feedback to anon;
