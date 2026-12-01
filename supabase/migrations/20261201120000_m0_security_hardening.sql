-- QCoach Studio M0 Forward Migration
-- Migration: 20261201120000_m0_security_hardening.sql
-- Purpose:
--   1. Secure public.profiles with granular RLS and column-level privileges (protect role, subscription_tier, created_at).
--   2. Harden public.is_admin() with SET search_path = '' and schema-qualified objects.
--   3. Add verification_status ('client_reported' | 'server_verified') to public.drill_scorecards,
--      classify all existing rows as 'client_reported', and block client modification of verification_status
--      and of any 'server_verified' rows.
--   4. Secure public.community_song_submissions so ordinary users can only insert 'pending' rows and read own rows.
--   5. Make public.practice_events append-only for authenticated users and validate percentage columns (0..100).
--   6. Restrict all four v_insights_* analytics views to administrators using security_invoker = true + admin guard.
--   7. Preserve all existing user accounts, roles, subscriptions, scorecards, songs, and practice history.
--
-- Safe to rerun (idempotent). Do NOT execute automatically against production without running pre-migration checks.

begin;

-- =============================================================================
-- 1. PROFILES DEFAULTS (preserve existing legitimate admin/pro rows)
-- =============================================================================

alter table public.profiles add column if not exists role text default 'user';
alter table public.profiles add column if not exists subscription_tier text default 'free';
alter table public.profiles add column if not exists learning_state jsonb default '{}'::jsonb;

update public.profiles set role = 'user' where role is null;
update public.profiles set subscription_tier = 'free' where subscription_tier is null;
update public.profiles set created_at = now() where created_at is null;

alter table public.profiles alter column role set default 'user';
alter table public.profiles alter column role set not null;
alter table public.profiles alter column subscription_tier set default 'free';
alter table public.profiles alter column subscription_tier set not null;
alter table public.profiles alter column created_at set default now();
alter table public.profiles alter column created_at set not null;

-- =============================================================================
-- 2. DRILL SCORECARDS: VERIFICATION_STATUS CLASSIFICATION
-- =============================================================================

alter table public.drill_scorecards
  add column if not exists verification_status text not null default 'client_reported';

-- All existing pre-M0 scorecards were calculated client-side and must be classified as client_reported.
update public.drill_scorecards
set verification_status = 'client_reported'
where verification_status is null
   or verification_status not in ('client_reported', 'server_verified');

alter table public.drill_scorecards alter column verification_status set default 'client_reported';
alter table public.drill_scorecards alter column verification_status set not null;

alter table public.drill_scorecards drop constraint if exists drill_scorecards_verification_status_check;
alter table public.drill_scorecards
  add constraint drill_scorecards_verification_status_check
  check (verification_status in ('client_reported', 'server_verified'));

-- =============================================================================
-- 3. PRACTICE EVENTS: PERCENTAGE VALIDATION
-- =============================================================================
-- Clamp any legacy out-of-range percentage rows safely only if present (never delete rows),
-- then enforce 0..100 bounds on all future inserts.
update public.practice_events
set score_pct = least(100, greatest(0, score_pct))
where score_pct is not null and (score_pct < 0 or score_pct > 100);

update public.practice_events
set precision_pct = least(100, greatest(0, precision_pct))
where precision_pct is not null and (precision_pct < 0 or precision_pct > 100);

update public.practice_events
set timing_pct = least(100, greatest(0, timing_pct))
where timing_pct is not null and (timing_pct < 0 or timing_pct > 100);

update public.practice_events
set fluency_pct = least(100, greatest(0, fluency_pct))
where fluency_pct is not null and (fluency_pct < 0 or fluency_pct > 100);

alter table public.practice_events drop constraint if exists practice_events_score_pct_check;
alter table public.practice_events
  add constraint practice_events_score_pct_check
  check (score_pct is null or (score_pct between 0 and 100));

alter table public.practice_events drop constraint if exists practice_events_precision_pct_check;
alter table public.practice_events
  add constraint practice_events_precision_pct_check
  check (precision_pct is null or (precision_pct between 0 and 100));

alter table public.practice_events drop constraint if exists practice_events_timing_pct_check;
alter table public.practice_events
  add constraint practice_events_timing_pct_check
  check (timing_pct is null or (timing_pct between 0 and 100));

alter table public.practice_events drop constraint if exists practice_events_fluency_pct_check;
alter table public.practice_events
  add constraint practice_events_fluency_pct_check
  check (fluency_pct is null or (fluency_pct between 0 and 100));

-- =============================================================================
-- 4. COMMUNITY SONG SUBMISSIONS: STATUS DEFAULT & CONSTRAINT
-- =============================================================================

update public.community_song_submissions set status = 'pending' where status is null;
alter table public.community_song_submissions alter column status set default 'pending';
alter table public.community_song_submissions alter column status set not null;

alter table public.community_song_submissions drop constraint if exists community_song_submissions_status_check;
alter table public.community_song_submissions
  add constraint community_song_submissions_status_check
  check (status in ('pending', 'approved', 'published', 'rejected'));

-- =============================================================================
-- 5. HARDEN public.is_admin()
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
-- 6. ENABLE RLS & REPLACE BROAD POLICIES WITH GRANULAR POLICIES
-- =============================================================================

alter table public.profiles enable row level security;
alter table public.song_progress enable row level security;
alter table public.drill_scorecards enable row level security;
alter table public.practice_events enable row level security;
alter table public.community_song_submissions enable row level security;

-- profiles
drop policy if exists "Users manage own profile" on public.profiles;
drop policy if exists "Users read own profile" on public.profiles;
drop policy if exists "Users insert own profile" on public.profiles;
drop policy if exists "Users update own profile" on public.profiles;
drop policy if exists "Admins read all profiles" on public.profiles;

create policy "Users read own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

create policy "Users insert own profile" on public.profiles
  for insert to authenticated
  with check (
    auth.uid() = id
    and role = 'user'
    and subscription_tier = 'free'
  );

create policy "Users update own profile" on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "Admins read all profiles" on public.profiles
  for select to authenticated
  using (public.is_admin());

-- song_progress
drop policy if exists "Users manage own progress" on public.song_progress;
drop policy if exists "Users read own song progress" on public.song_progress;
drop policy if exists "Users insert own song progress" on public.song_progress;
drop policy if exists "Users update own song progress" on public.song_progress;
drop policy if exists "Admins read all song progress" on public.song_progress;

create policy "Users read own song progress" on public.song_progress
  for select to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own song progress" on public.song_progress
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users update own song progress" on public.song_progress
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Admins read all song progress" on public.song_progress
  for select to authenticated
  using (public.is_admin());

-- drill_scorecards
drop policy if exists "Users manage own drill scorecards" on public.drill_scorecards;
drop policy if exists "Users read own drill scorecards" on public.drill_scorecards;
drop policy if exists "Users insert own client_reported scorecards" on public.drill_scorecards;
drop policy if exists "Users update own client_reported scorecards" on public.drill_scorecards;
drop policy if exists "Admins read all drill scorecards" on public.drill_scorecards;

create policy "Users read own drill scorecards" on public.drill_scorecards
  for select to authenticated
  using (auth.uid() = user_id);

create policy "Users insert own client_reported scorecards" on public.drill_scorecards
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and verification_status = 'client_reported'
  );

create policy "Users update own client_reported scorecards" on public.drill_scorecards
  for update to authenticated
  using (
    auth.uid() = user_id
    and verification_status = 'client_reported'
  )
  with check (
    auth.uid() = user_id
    and verification_status = 'client_reported'
  );

create policy "Admins read all drill scorecards" on public.drill_scorecards
  for select to authenticated
  using (public.is_admin());

-- practice_events (append-only for authenticated users)
drop policy if exists "Users insert and read own practice events" on public.practice_events;
drop policy if exists "Users insert own practice events" on public.practice_events;
drop policy if exists "Users read own practice events" on public.practice_events;
drop policy if exists "Admins read all practice events" on public.practice_events;

create policy "Users insert own practice events" on public.practice_events
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy "Users read own practice events" on public.practice_events
  for select to authenticated
  using (auth.uid() = user_id);

create policy "Admins read all practice events" on public.practice_events
  for select to authenticated
  using (public.is_admin());

-- community_song_submissions
drop policy if exists "Users submit and read own submissions" on public.community_song_submissions;
drop policy if exists "Users read own submissions" on public.community_song_submissions;
drop policy if exists "Users insert own pending submissions" on public.community_song_submissions;
drop policy if exists "Admins manage all song submissions" on public.community_song_submissions;
drop policy if exists "Admins read all song submissions" on public.community_song_submissions;
drop policy if exists "Admins update all song submissions" on public.community_song_submissions;

create policy "Users read own submissions" on public.community_song_submissions
  for select to authenticated
  using (auth.uid() = submitted_by);

create policy "Users insert own pending submissions" on public.community_song_submissions
  for insert to authenticated
  with check (
    auth.uid() = submitted_by
    and status = 'pending'
  );

create policy "Admins read all song submissions" on public.community_song_submissions
  for select to authenticated
  using (public.is_admin());

create policy "Admins update all song submissions" on public.community_song_submissions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- =============================================================================
-- 7. RECREATE ADMINISTRATIVE ANALYTICS VIEWS (SECURITY INVOKER + ADMIN GUARD)
-- =============================================================================

drop view if exists public.v_insights_grade_distribution;
create view public.v_insights_grade_distribution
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

drop view if exists public.v_insights_top_songs;
create view public.v_insights_top_songs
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

drop view if exists public.v_insights_drill_funnel;
create view public.v_insights_drill_funnel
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

drop view if exists public.v_insights_grade_progression;
create view public.v_insights_grade_progression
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
-- 8. REVOKE BROAD GRANTS & APPLY LEAST-PRIVILEGE COLUMN GRANTS
-- =============================================================================

grant usage on schema public to anon, authenticated, service_role;

revoke all on table public.profiles from public, anon, authenticated;
revoke all on table public.song_progress from public, anon, authenticated;
revoke all on table public.drill_scorecards from public, anon, authenticated;
revoke all on table public.practice_events from public, anon, authenticated;
revoke all on table public.community_song_submissions from public, anon, authenticated;

revoke all on public.v_insights_grade_distribution from public, anon, authenticated;
revoke all on public.v_insights_top_songs from public, anon, authenticated;
revoke all on public.v_insights_drill_funnel from public, anon, authenticated;
revoke all on public.v_insights_grade_progression from public, anon, authenticated;

grant all on table public.profiles, public.song_progress, public.drill_scorecards, public.practice_events, public.community_song_submissions to service_role;
grant select on public.v_insights_grade_distribution, public.v_insights_top_songs, public.v_insights_drill_funnel, public.v_insights_grade_progression to service_role;

grant select on table public.profiles to authenticated;
grant insert (id, display_name, skill_level, daily_streak, last_practice_date, learning_state) on table public.profiles to authenticated;
grant update (id, display_name, skill_level, daily_streak, last_practice_date, learning_state) on table public.profiles to authenticated;

grant select on table public.song_progress to authenticated;
grant insert (user_id, song_norm_key, best_listen_score, stars, loops_completed, max_clean_bpm, updated_at) on table public.song_progress to authenticated;
grant update (user_id, song_norm_key, best_listen_score, stars, loops_completed, max_clean_bpm, updated_at) on table public.song_progress to authenticated;

grant select on table public.drill_scorecards to authenticated;
grant insert (user_id, instrument, drill_id, unit_num, drill_type, best_score, precision_pct, timing_pct, fluency_pct, grade_award, passed, attempt_count, first_attempted_at, passed_at, updated_at) on table public.drill_scorecards to authenticated;
grant update (user_id, instrument, drill_id, unit_num, drill_type, best_score, precision_pct, timing_pct, fluency_pct, grade_award, passed, attempt_count, first_attempted_at, passed_at, updated_at) on table public.drill_scorecards to authenticated;

grant select on table public.practice_events to authenticated;
grant insert (user_id, instrument, event_type, entity_id, entity_title, grade_at_event, score_pct, precision_pct, timing_pct, fluency_pct, passed, meta) on table public.practice_events to authenticated;

grant select on table public.community_song_submissions to authenticated;
grant insert (submitted_by, title, artist, language, youtube_url, payload) on table public.community_song_submissions to authenticated;
grant update (status, payload) on table public.community_song_submissions to authenticated;

grant select on public.v_insights_grade_distribution, public.v_insights_top_songs, public.v_insights_drill_funnel, public.v_insights_grade_progression to authenticated;

commit;
