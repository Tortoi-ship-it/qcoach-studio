-- QCoach Studio clean-start baseline migration.
-- Source: canonical M0 schema in supabase/schema.sql (same repository revision).
-- This migration is intentionally ordered before the dated M0 follow-up migrations.
-- It bootstraps the application-owned schema for a disposable clean Supabase database.
-- Existing hosted projects must NOT apply this file manually: this is source-history
-- reconstruction for clean-start migration replay, not an instruction to mutate production.
--
-- Keep supabase/schema.sql and this migration aligned when the canonical baseline changes.

-- QCoach Studio v7.0.5 (M0 Hardened) — Canonical Supabase Schema
-- Security, Data Integrity & Technical Stability Baseline
-- Safe to run / re-run in Supabase SQL Editor.
--
-- IMPORTANT:
--   * Do NOT add automatic identity/email-based admin promotion to this file.
--   * Provision administrators manually via supabase/admin_bootstrap_example.sql
--     using a verified auth.users UUID.
--   * For existing installations upgrading to M0, apply:
--     supabase/migrations/20261201120000_m0_security_hardening.sql

-- =============================================================================
-- 1. TABLES
-- =============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  skill_level text default 'beginner' check (skill_level in ('beginner','intermediate','expert')),
  role text not null default 'user' check (role in ('user','admin')),
  subscription_tier text not null default 'free' check (subscription_tier in ('free','pro')),
  daily_streak int default 0,
  last_practice_date date,
  learning_state jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.profiles add column if not exists role text not null default 'user';
alter table public.profiles add column if not exists subscription_tier text not null default 'free';
alter table public.profiles add column if not exists learning_state jsonb default '{}'::jsonb;
alter table public.profiles alter column role set default 'user';
alter table public.profiles alter column subscription_tier set default 'free';

create table if not exists public.song_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  song_norm_key text not null,
  best_listen_score int default 0,
  stars int default 0 check (stars between 0 and 3),
  loops_completed int default 0,
  max_clean_bpm int default 72,
  updated_at timestamptz default now(),
  unique (user_id, song_norm_key)
);

-- Cloud-synced Drill Scorecards per (user, instrument, drill_id).
-- NOTE: Results calculated in the browser are stored with verification_status = 'client_reported'.
-- 'server_verified' is strictly reserved for future trusted server-side assessment processes.
create table if not exists public.drill_scorecards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  instrument text not null default 'ukulele',
  drill_id text not null,
  unit_num int default 0,
  drill_type text default 'drill' check (drill_type in ('drill','milestone','sight_reading','jump_exam')),
  best_score int default 0,
  precision_pct int default 0,
  timing_pct int default 0,
  fluency_pct int default 0,
  grade_award text default 'Practice',
  passed boolean default false,
  attempt_count int default 1,
  verification_status text not null default 'client_reported' check (verification_status in ('client_reported','server_verified')),
  first_attempted_at timestamptz default now(),
  passed_at timestamptz,
  updated_at timestamptz default now(),
  unique (user_id, instrument, drill_id)
);

-- Idempotent upgrades for existing installations
alter table public.drill_scorecards add column if not exists instrument text not null default 'ukulele';
alter table public.drill_scorecards add column if not exists verification_status text not null default 'client_reported';
alter table public.drill_scorecards alter column verification_status set default 'client_reported';
alter table public.drill_scorecards drop constraint if exists drill_scorecards_verification_status_check;
alter table public.drill_scorecards
  add constraint drill_scorecards_verification_status_check
  check (verification_status in ('client_reported','server_verified'));

alter table public.drill_scorecards drop constraint if exists drill_scorecards_user_id_drill_id_key;
do $$ begin
  if not exists (
    select 1 from pg_constraint where conname = 'drill_scorecards_user_id_instrument_drill_id_key'
  ) then
    alter table public.drill_scorecards add constraint drill_scorecards_user_id_instrument_drill_id_key unique (user_id, instrument, drill_id);
  end if;
end $$;

create index if not exists idx_drill_scorecards_user on public.drill_scorecards(user_id);
create index if not exists idx_drill_scorecards_drill on public.drill_scorecards(drill_id);

-- Append-only client-reported behavioral telemetry (UUID only — zero PII).
-- Do not use client-submitted telemetry as proof of payment, entitlement, or independently verified competency.
create table if not exists public.practice_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  instrument text not null default 'ukulele',
  event_type text not null,
  entity_id text,
  entity_title text,
  grade_at_event int default 1,
  score_pct int check (score_pct is null or (score_pct between 0 and 100)),
  precision_pct int check (precision_pct is null or (precision_pct between 0 and 100)),
  timing_pct int check (timing_pct is null or (timing_pct between 0 and 100)),
  fluency_pct int check (fluency_pct is null or (fluency_pct between 0 and 100)),
  passed boolean,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.practice_events add column if not exists instrument text not null default 'ukulele';
alter table public.practice_events drop constraint if exists practice_events_score_pct_check;
alter table public.practice_events add constraint practice_events_score_pct_check check (score_pct is null or (score_pct between 0 and 100));
alter table public.practice_events drop constraint if exists practice_events_precision_pct_check;
alter table public.practice_events add constraint practice_events_precision_pct_check check (precision_pct is null or (precision_pct between 0 and 100));
alter table public.practice_events drop constraint if exists practice_events_timing_pct_check;
alter table public.practice_events add constraint practice_events_timing_pct_check check (timing_pct is null or (timing_pct between 0 and 100));
alter table public.practice_events drop constraint if exists practice_events_fluency_pct_check;
alter table public.practice_events add constraint practice_events_fluency_pct_check check (fluency_pct is null or (fluency_pct between 0 and 100));

create index if not exists idx_practice_events_type_time on public.practice_events(event_type, created_at desc);
create index if not exists idx_practice_events_user_time on public.practice_events(user_id, created_at desc);

create table if not exists public.community_song_submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references public.profiles(id) on delete set null,
  title text not null,
  artist text,
  language text default 'en',
  youtube_url text,
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending','approved','published','rejected')),
  created_at timestamptz not null default now()
);

alter table public.community_song_submissions alter column status set default 'pending';
alter table public.community_song_submissions drop constraint if exists community_song_submissions_status_check;
alter table public.community_song_submissions
  add constraint community_song_submissions_status_check
  check (status in ('pending','approved','published','rejected'));

-- =============================================================================
-- 2. HARDENED ADMINISTRATOR CHECK FUNCTION
-- =============================================================================

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;

-- =============================================================================
-- 3. ROW LEVEL SECURITY & GRANULAR POLICIES
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.song_progress enable row level security;
alter table public.drill_scorecards enable row level security;
alter table public.practice_events enable row level security;
alter table public.community_song_submissions enable row level security;

-- 3.1 profiles
drop policy if exists "Users manage own profile" on public.profiles;
drop policy if exists "Users read own profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Admins read all profiles" on public.profiles;

create policy "Users read own profile" on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check (
    (select auth.uid()) = id
    and role = 'user'
    and subscription_tier = 'free'
  );

create policy "Users update own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "Admins read all profiles" on public.profiles
  for select to authenticated
  using ((select public.is_admin()));

-- 3.2 song_progress
drop policy if exists "Users manage own progress" on public.song_progress;
drop policy if exists "Users read own song progress" on public.song_progress;
drop policy if exists "Users insert own song progress" on public.song_progress;
drop policy if exists "Users update own song progress" on public.song_progress;
drop policy if exists "Admins read all song progress" on public.song_progress;

create policy "Users read own song progress" on public.song_progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own song progress" on public.song_progress
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own song progress" on public.song_progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Admins read all song progress" on public.song_progress
  for select to authenticated
  using ((select public.is_admin()));

-- 3.3 drill_scorecards
drop policy if exists "Users manage own drill scorecards" on public.drill_scorecards;
drop policy if exists "Users read own drill scorecards" on public.drill_scorecards;
drop policy if exists "Users insert own client_reported scorecards" on public.drill_scorecards;
drop policy if exists "Users update own client_reported scorecards" on public.drill_scorecards;
drop policy if exists "Admins read all drill scorecards" on public.drill_scorecards;

create policy "Users read own drill scorecards" on public.drill_scorecards
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own client_reported scorecards" on public.drill_scorecards
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  );

create policy "Users update own client_reported scorecards" on public.drill_scorecards
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  )
  with check (
    (select auth.uid()) = user_id
    and verification_status = 'client_reported'
  );

create policy "Admins read all drill scorecards" on public.drill_scorecards
  for select to authenticated
  using ((select public.is_admin()));

-- 3.4 practice_events (append-only for ordinary users)
drop policy if exists "Users insert and read own practice events" on public.practice_events;
drop policy if exists "Users insert own practice events" on public.practice_events;
drop policy if exists "Users read own practice events" on public.practice_events;
drop policy if exists "Admins read all practice events" on public.practice_events;

create policy "Users insert own practice events" on public.practice_events
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users read own practice events" on public.practice_events
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Admins read all practice events" on public.practice_events
  for select to authenticated
  using ((select public.is_admin()));

-- 3.5 community_song_submissions
drop policy if exists "Users submit and read own submissions" on public.community_song_submissions;
drop policy if exists "Users read own submissions" on public.community_song_submissions;
drop policy if exists "Users insert own pending submissions" on public.community_song_submissions;
drop policy if exists "Admins manage all song submissions" on public.community_song_submissions;
drop policy if exists "Admins read all song submissions" on public.community_song_submissions;
drop policy if exists "Admins update all song submissions" on public.community_song_submissions;

create policy "Users read own submissions" on public.community_song_submissions
  for select to authenticated
  using ((select auth.uid()) = submitted_by);

create policy "Users insert own pending submissions" on public.community_song_submissions
  for insert to authenticated
  with check (
    (select auth.uid()) = submitted_by
    and status = 'pending'
  );

create policy "Admins read all song submissions" on public.community_song_submissions
  for select to authenticated
  using ((select public.is_admin()));

create policy "Admins update all song submissions" on public.community_song_submissions
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- =============================================================================
-- 4. ADMINISTRATIVE ANALYTICS VIEWS (ADMIN-ONLY, SECURITY INVOKER)
-- =============================================================================
-- NOTE: Metrics derived from drill_scorecards (client_reported) and practice_events
-- reflect client-reported practice activity, not independently verified competency.
-- All views use security_invoker = true (PostgreSQL 15+) AND an explicit admin guard.

create or replace view public.v_insights_grade_distribution
with (security_invoker = true) as
select
  coalesce((learning_state->'proficiency'->>'verifiedGrade')::int, 1) as recorded_grade,
  count(*) as learner_count,
  round(avg(daily_streak)::numeric, 1) as avg_streak_days
from public.profiles
where public.is_admin()
   or current_user in ('postgres', 'service_role', 'supabase_admin')
group by 1
order by 1;

create or replace view public.v_insights_top_songs
with (security_invoker = true) as
select
  entity_id as song_norm_key,
  max(entity_title) as song_title,
  count(*) as play_count,
  count(distinct user_id) as unique_players,
  round(avg(score_pct)::numeric, 1) as avg_client_reported_score_pct
from public.practice_events
where (public.is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin'))
  and event_type in ('song_complete', 'song_loaded')
  and entity_id is not null
group by entity_id
order by play_count desc;

create or replace view public.v_insights_drill_funnel
with (security_invoker = true) as
select
  drill_id,
  verification_status,
  max(unit_num) as unit_num,
  count(*) as learners_attempted,
  count(*) filter (where passed) as learners_passed,
  round(100.0 * count(*) filter (where passed) / nullif(count(*), 0), 1) as pass_rate_pct,
  round(avg(attempt_count)::numeric, 1) as avg_attempts,
  round(avg(best_score)::numeric, 1) as avg_best_score
from public.drill_scorecards
where public.is_admin()
   or current_user in ('postgres', 'service_role', 'supabase_admin')
group by drill_id, verification_status
order by unit_num, drill_id, verification_status;

create or replace view public.v_insights_grade_progression
with (security_invoker = true) as
select
  e.grade_at_event as reached_grade,
  count(distinct e.user_id) as learners_reached,
  round(avg(extract(epoch from (e.created_at - p.created_at)) / 86400.0)::numeric, 1) as avg_days_from_signup
from public.practice_events e
join public.profiles p on p.id = e.user_id
where (public.is_admin() or current_user in ('postgres', 'service_role', 'supabase_admin'))
  and e.event_type = 'grade_promoted'
group by e.grade_at_event
order by e.grade_at_event;

-- =============================================================================
-- 5. LEAST-PRIVILEGE TABLE, COLUMN & VIEW GRANTS
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Revoke broad privileges before granting exact least-privilege permissions
revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.song_progress from public, anon, authenticated;
revoke all on table public.drill_scorecards from public, anon, authenticated;
revoke all on table public.practice_events from public, anon, authenticated;
revoke all on table public.community_song_submissions from public, anon, authenticated;

revoke all on public.v_insights_grade_distribution from public, anon, authenticated;
revoke all on public.v_insights_top_songs from public, anon, authenticated;
revoke all on public.v_insights_drill_funnel from public, anon, authenticated;
revoke all on public.v_insights_grade_progression from public, anon, authenticated;

-- Service role retains full backend/pipeline access
grant all on table public.profiles, public.song_progress, public.drill_scorecards, public.practice_events, public.community_song_submissions to service_role;
grant select on public.v_insights_grade_distribution, public.v_insights_top_songs, public.v_insights_drill_funnel, public.v_insights_grade_progression to service_role;

-- profiles: authenticated users may read, insert, and update ONLY permitted non-privileged columns
-- (role, subscription_tier, and created_at are excluded from INSERT/UPDATE; DELETE is revoked)
grant select on table public.profiles to authenticated;
grant insert (id, display_name, skill_level, daily_streak, last_practice_date, learning_state) on table public.profiles to authenticated;
grant update (id, display_name, skill_level, daily_streak, last_practice_date, learning_state) on table public.profiles to authenticated;

-- song_progress: authenticated users may read, insert, and update their own progress (no DELETE)
grant select on table public.song_progress to authenticated;
grant insert (user_id, song_norm_key, best_listen_score, stars, loops_completed, max_clean_bpm, updated_at) on table public.song_progress to authenticated;
grant update (user_id, song_norm_key, best_listen_score, stars, loops_completed, max_clean_bpm, updated_at) on table public.song_progress to authenticated;

-- drill_scorecards: authenticated users cannot specify or modify verification_status or id; no DELETE
grant select on table public.drill_scorecards to authenticated;
grant insert (user_id, instrument, drill_id, unit_num, drill_type, best_score, precision_pct, timing_pct, fluency_pct, grade_award, passed, attempt_count, first_attempted_at, passed_at, updated_at) on table public.drill_scorecards to authenticated;
grant update (user_id, instrument, drill_id, unit_num, drill_type, best_score, precision_pct, timing_pct, fluency_pct, grade_award, passed, attempt_count, first_attempted_at, passed_at, updated_at) on table public.drill_scorecards to authenticated;

-- practice_events: append-only (SELECT + INSERT only; no UPDATE or DELETE for authenticated)
grant select on table public.practice_events to authenticated;
grant insert (user_id, instrument, event_type, entity_id, entity_title, grade_at_event, score_pct, precision_pct, timing_pct, fluency_pct, passed, meta) on table public.practice_events to authenticated;

-- community_song_submissions: INSERT excludes status/created_at (DB enforces 'pending');
-- UPDATE on (status, payload) is gated by RLS strictly to public.is_admin(); no DELETE for authenticated.
grant select on table public.community_song_submissions to authenticated;
grant insert (submitted_by, title, artist, language, youtube_url, payload) on table public.community_song_submissions to authenticated;
grant update (status, payload) on table public.community_song_submissions to authenticated;

-- Analytics views: SELECT granted to authenticated so admin JWT sessions can query,
-- while security_invoker = true + explicit public.is_admin() guard ensures non-admins receive 0 rows.
grant select on public.v_insights_grade_distribution, public.v_insights_top_songs, public.v_insights_drill_funnel, public.v_insights_grade_progression to authenticated;
