-- QCoach Studio v6.1 — Cloud Sync, Server-Side Drill Scorecards, Behavioral Insights & Song Request Pipeline
-- Safe to run / re-run in Supabase SQL Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  skill_level text default 'beginner' check (skill_level in ('beginner','intermediate','expert')),
  role text default 'user' check (role in ('user','admin')),
  subscription_tier text default 'free' check (subscription_tier in ('free','pro')),
  daily_streak int default 0,
  last_practice_date date,
  learning_state jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.profiles add column if not exists role text default 'user';
alter table public.profiles add column if not exists subscription_tier text default 'free';
alter table public.profiles add column if not exists learning_state jsonb default '{}'::jsonb;

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

create table if not exists public.song_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  song_norm_key text not null,
  best_listen_score int default 0,
  stars int default 0 check (stars between 0 and 3),
  loops_completed int default 0,
  max_clean_bpm int default 72,
  updated_at timestamptz default now(),
  unique (user_id, song_norm_key)
);

-- Centralized Server-Side Scorecard per (user, drill/exam) — Single Source of Truth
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
  first_attempted_at timestamptz default now(),
  passed_at timestamptz,
  updated_at timestamptz default now(),
  unique (user_id, instrument, drill_id)
);

-- Safe idempotent migration for existing databases upgrading from v6.1 -> v6.5
alter table public.drill_scorecards add column if not exists instrument text not null default 'ukulele';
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

-- Privacy-Safe Behavioral Telemetry (UUID only — zero PII, for product & progression insights)
create table if not exists public.practice_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  instrument text not null default 'ukulele',
  event_type text not null,
  entity_id text,
  entity_title text,
  grade_at_event int default 1,
  score_pct int,
  precision_pct int,
  timing_pct int,
  fluency_pct int,
  passed boolean,
  meta jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.practice_events add column if not exists instrument text not null default 'ukulele';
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
  status text default 'pending' check (status in ('pending','approved','published','rejected')),
  created_at timestamptz default now()
);

alter table public.community_song_submissions drop constraint if exists community_song_submissions_status_check;
alter table public.community_song_submissions
  add constraint community_song_submissions_status_check
  check (status in ('pending','approved','published','rejected'));

alter table public.profiles enable row level security;
alter table public.song_progress enable row level security;
alter table public.drill_scorecards enable row level security;
alter table public.practice_events enable row level security;
alter table public.community_song_submissions enable row level security;

drop policy if exists "Users manage own profile" on public.profiles;
create policy "Users manage own profile" on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Admins read all profiles" on public.profiles
  for select using (public.is_admin());

drop policy if exists "Users manage own progress" on public.song_progress;
create policy "Users manage own progress" on public.song_progress
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Admins read all song progress" on public.song_progress;
create policy "Admins read all song progress" on public.song_progress
  for select using (public.is_admin());

drop policy if exists "Users manage own drill scorecards" on public.drill_scorecards;
create policy "Users manage own drill scorecards" on public.drill_scorecards
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Admins read all drill scorecards" on public.drill_scorecards;
create policy "Admins read all drill scorecards" on public.drill_scorecards
  for select using (public.is_admin());

drop policy if exists "Users insert and read own practice events" on public.practice_events;
create policy "Users insert and read own practice events" on public.practice_events
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Admins read all practice events" on public.practice_events;
create policy "Admins read all practice events" on public.practice_events
  for select using (public.is_admin());

drop policy if exists "Users submit and read own submissions" on public.community_song_submissions;
create policy "Users submit and read own submissions" on public.community_song_submissions
  for all using (auth.uid() = submitted_by) with check (auth.uid() = submitted_by);

drop policy if exists "Admins manage all song submissions" on public.community_song_submissions;
create policy "Admins manage all song submissions" on public.community_song_submissions
  for all using (public.is_admin()) with check (public.is_admin());

-- Admin Product Insights Views (query anytime in Supabase SQL Editor or Table Editor)
create or replace view public.v_insights_grade_distribution as
select
  coalesce((learning_state->'proficiency'->>'verifiedGrade')::int, 1) as verified_grade,
  count(*) as learner_count,
  round(avg(daily_streak)::numeric, 1) as avg_streak_days
from public.profiles
group by 1
order by 1;

create or replace view public.v_insights_top_songs as
select
  entity_id as song_norm_key,
  max(entity_title) as song_title,
  count(*) as play_count,
  count(distinct user_id) as unique_players,
  round(avg(score_pct)::numeric, 1) as avg_score_pct
from public.practice_events
where event_type in ('song_complete', 'song_loaded') and entity_id is not null
group by entity_id
order by play_count desc;

create or replace view public.v_insights_drill_funnel as
select
  drill_id,
  max(unit_num) as unit_num,
  count(*) as learners_attempted,
  count(*) filter (where passed) as learners_passed,
  round(100.0 * count(*) filter (where passed) / nullif(count(*), 0), 1) as pass_rate_pct,
  round(avg(attempt_count)::numeric, 1) as avg_attempts,
  round(avg(best_score)::numeric, 1) as avg_best_score
from public.drill_scorecards
group by drill_id
order by unit_num, drill_id;

create or replace view public.v_insights_grade_progression as
select
  e.grade_at_event as reached_grade,
  count(distinct e.user_id) as learners_reached,
  round(avg(extract(epoch from (e.created_at - p.created_at)) / 86400.0)::numeric, 1) as avg_days_from_signup
from public.practice_events e
join public.profiles p on p.id = e.user_id
where e.event_type = 'grade_promoted'
group by e.grade_at_event
order by e.grade_at_event;

grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on public.profiles, public.song_progress, public.drill_scorecards, public.practice_events, public.community_song_submissions to authenticated, service_role;
grant select on public.v_insights_grade_distribution, public.v_insights_top_songs, public.v_insights_drill_funnel, public.v_insights_grade_progression to authenticated, service_role;
grant execute on function public.is_admin() to authenticated;

update public.profiles set role = 'admin' where lower(display_name) = 'joy.tuscano@gmail.com';
