-- Zenith database schema for Supabase.
-- Run once: Supabase Dashboard → SQL Editor → New query → paste this file → Run.
-- Safe to re-run: every statement is idempotent.
--
-- Access model
--   * Users sign in with Supabase Auth (auth.users).
--   * Only the Zenith API (server, secret key = service_role) reads or writes these tables.
--   * Row-level security is ON with no policies, and anon/authenticated have no grants,
--     so the public Data API cannot touch Zenith data even with the publishable key.

create sequence if not exists public.zenith_sync_seq;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  prefs jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.habits (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  category text not null,
  kind text not null,
  target double precision not null,
  unit text,
  increment double precision,
  schedule_days integer not null,
  time_of_day text not null,
  reminder_time text,
  sort_order integer not null,
  created_day text not null,
  archived_day text,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null default nextval('public.zenith_sync_seq')
);
create index if not exists habits_user_seq_idx on public.habits (user_id, server_seq);

create table if not exists public.entries (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  day text not null,
  value double precision not null,
  source text not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null default nextval('public.zenith_sync_seq')
);
create index if not exists entries_user_seq_idx on public.entries (user_id, server_seq);

create table if not exists public.shield_events (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  day text not null,
  created_at bigint not null,
  updated_at bigint not null,
  deleted_at bigint,
  server_seq bigint not null default nextval('public.zenith_sync_seq')
);
create index if not exists shield_events_user_seq_idx on public.shield_events (user_id, server_seq);

-- Every applied write gets a new sync position.
create or replace function public.zenith_bump_seq() returns trigger
language plpgsql as $$
begin
  new.server_seq := nextval('public.zenith_sync_seq');
  return new;
end $$;

drop trigger if exists habits_bump_seq on public.habits;
create trigger habits_bump_seq before insert or update on public.habits for each row execute function public.zenith_bump_seq();
drop trigger if exists entries_bump_seq on public.entries;
create trigger entries_bump_seq before insert or update on public.entries for each row execute function public.zenith_bump_seq();
drop trigger if exists shield_events_bump_seq on public.shield_events;
create trigger shield_events_bump_seq before insert or update on public.shield_events for each row execute function public.zenith_bump_seq();

-- Push: last write wins by updated_at; rows owned by someone else are rejected.
create or replace function public.zenith_sync_push(p_user uuid, p_habits jsonb, p_entries jsonb, p_shields jsonb)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  r jsonb;
  owner uuid;
  rejected jsonb := '[]'::jsonb;
begin
  for r in select value from jsonb_array_elements(coalesce(p_habits, '[]'::jsonb)) loop
    select user_id into owner from habits where id = (r->>'id')::uuid;
    if owner is not null and owner <> p_user then
      rejected := rejected || jsonb_build_array(jsonb_build_object('table', 'habits', 'id', r->>'id', 'reason', 'not_owner'));
      continue;
    end if;
    insert into habits (id, user_id, name, category, kind, target, unit, increment, schedule_days, time_of_day,
                        reminder_time, sort_order, created_day, archived_day, updated_at, deleted_at)
    values ((r->>'id')::uuid, p_user, r->>'name', r->>'category', r->>'kind', (r->>'target')::float8, r->>'unit',
            (r->>'increment')::float8, (r->>'scheduleDays')::int, r->>'timeOfDay', r->>'reminderTime',
            (r->>'sortOrder')::int, r->>'createdDay', r->>'archivedDay', (r->>'updatedAt')::bigint, (r->>'deletedAt')::bigint)
    on conflict (id) do update set
      name = excluded.name, category = excluded.category, kind = excluded.kind, target = excluded.target,
      unit = excluded.unit, increment = excluded.increment, schedule_days = excluded.schedule_days,
      time_of_day = excluded.time_of_day, reminder_time = excluded.reminder_time, sort_order = excluded.sort_order,
      created_day = excluded.created_day, archived_day = excluded.archived_day,
      updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where habits.user_id = p_user and excluded.updated_at > habits.updated_at;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_entries, '[]'::jsonb)) loop
    select user_id into owner from entries where id = r->>'id';
    if owner is not null and owner <> p_user then
      rejected := rejected || jsonb_build_array(jsonb_build_object('table', 'entries', 'id', r->>'id', 'reason', 'not_owner'));
      continue;
    end if;
    if not exists (select 1 from habits where id = (r->>'habitId')::uuid and user_id = p_user) then
      rejected := rejected || jsonb_build_array(jsonb_build_object('table', 'entries', 'id', r->>'id', 'reason', 'unknown_habit'));
      continue;
    end if;
    insert into entries (id, user_id, habit_id, day, value, source, updated_at, deleted_at)
    values (r->>'id', p_user, (r->>'habitId')::uuid, r->>'day', (r->>'value')::float8, r->>'source',
            (r->>'updatedAt')::bigint, (r->>'deletedAt')::bigint)
    on conflict (id) do update set
      value = excluded.value, source = excluded.source, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where entries.user_id = p_user and excluded.updated_at > entries.updated_at;
  end loop;

  for r in select value from jsonb_array_elements(coalesce(p_shields, '[]'::jsonb)) loop
    select user_id into owner from shield_events where id = (r->>'id')::uuid;
    if owner is not null and owner <> p_user then
      rejected := rejected || jsonb_build_array(jsonb_build_object('table', 'shieldEvents', 'id', r->>'id', 'reason', 'not_owner'));
      continue;
    end if;
    insert into shield_events (id, user_id, day, created_at, updated_at, deleted_at)
    values ((r->>'id')::uuid, p_user, r->>'day', (r->>'createdAt')::bigint, (r->>'updatedAt')::bigint, (r->>'deletedAt')::bigint)
    on conflict (id) do update set
      day = excluded.day, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
    where shield_events.user_id = p_user and excluded.updated_at > shield_events.updated_at;
  end loop;

  return rejected;
end $$;

-- Pull: up to p_limit rows per table changed after p_cursor, in the app's camelCase shape.
create or replace function public.zenith_sync_pull(p_user uuid, p_cursor bigint, p_limit int)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'habits', coalesce((
      select jsonb_agg(x order by (x->>'serverSeq')::bigint) from (
        select jsonb_build_object(
          'id', id, 'name', name, 'category', category, 'kind', kind, 'target', target, 'unit', unit,
          'increment', increment, 'scheduleDays', schedule_days, 'timeOfDay', time_of_day,
          'reminderTime', reminder_time, 'sortOrder', sort_order, 'createdDay', created_day,
          'archivedDay', archived_day, 'updatedAt', updated_at, 'deletedAt', deleted_at, 'serverSeq', server_seq) as x
        from habits where user_id = p_user and server_seq > p_cursor order by server_seq limit p_limit) h), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(x order by (x->>'serverSeq')::bigint) from (
        select jsonb_build_object(
          'id', id, 'habitId', habit_id, 'day', day, 'value', value, 'source', source,
          'updatedAt', updated_at, 'deletedAt', deleted_at, 'serverSeq', server_seq) as x
        from entries where user_id = p_user and server_seq > p_cursor order by server_seq limit p_limit) e), '[]'::jsonb),
    'shieldEvents', coalesce((
      select jsonb_agg(x order by (x->>'serverSeq')::bigint) from (
        select jsonb_build_object(
          'id', id, 'day', day, 'createdAt', created_at, 'updatedAt', updated_at,
          'deletedAt', deleted_at, 'serverSeq', server_seq) as x
        from shield_events where user_id = p_user and server_seq > p_cursor order by server_seq limit p_limit) s), '[]'::jsonb)
  )
$$;

-- Lock everything down: only the server (service_role) may use these.
alter table public.profiles enable row level security;
alter table public.habits enable row level security;
alter table public.entries enable row level security;
alter table public.shield_events enable row level security;

revoke all on public.profiles, public.habits, public.entries, public.shield_events from anon, authenticated;
revoke all on sequence public.zenith_sync_seq from anon, authenticated;
revoke all on function public.zenith_sync_push(uuid, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.zenith_sync_pull(uuid, bigint, int) from public, anon, authenticated;
revoke all on function public.zenith_bump_seq() from public, anon, authenticated;

grant all on public.profiles, public.habits, public.entries, public.shield_events to service_role;
grant usage, select on sequence public.zenith_sync_seq to service_role;
grant execute on function public.zenith_sync_push(uuid, jsonb, jsonb, jsonb) to service_role;
grant execute on function public.zenith_sync_pull(uuid, bigint, int) to service_role;
