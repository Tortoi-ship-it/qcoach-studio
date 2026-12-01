-- QCoach Studio M0 — Pre-Migration v7.0.5 Baseline Verification (pgTAP)
-- Proves that the exact unmodified v7.0.5 schema fixture contains the original
-- insecure FOR ALL policies, broad authenticated grants, and owner-executed
-- analytics views BEFORE the M0 forward migration is applied.

begin;

select plan(12);

-- 1. All 6 original broad FOR ALL policies exist on the v7.0.5 baseline
select is(
  (select count(*)::int
   from pg_policies
   where schemaname = 'public'
     and cmd = 'ALL'
     and policyname in (
       'Users manage own profile',
       'Users manage own progress',
       'Users manage own drill scorecards',
       'Users insert and read own practice events',
       'Users submit and read own submissions',
       'Admins manage all song submissions'
     )),
  6,
  'Baseline v7.0.5 has all 6 original FOR ALL policies'
);

-- 2. Broad authenticated privileges exist on protected columns/tables before migration
select is(
  has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE'),
  true,
  'Baseline v7.0.5 allows authenticated UPDATE on profiles.role'
);

select is(
  has_column_privilege('authenticated', 'public.profiles', 'subscription_tier', 'UPDATE'),
  true,
  'Baseline v7.0.5 allows authenticated UPDATE on profiles.subscription_tier'
);

select is(
  has_table_privilege('authenticated', 'public.practice_events', 'UPDATE'),
  true,
  'Baseline v7.0.5 allows authenticated UPDATE on practice_events'
);

select is(
  has_table_privilege('authenticated', 'public.practice_events', 'DELETE'),
  true,
  'Baseline v7.0.5 allows authenticated DELETE on practice_events'
);

select is(
  has_column_privilege('authenticated', 'public.community_song_submissions', 'status', 'INSERT'),
  true,
  'Baseline v7.0.5 allows authenticated INSERT on community_song_submissions.status'
);

-- 3. drill_scorecards does NOT yet have verification_status in v7.0.5
select is(
  (select count(*)::int
   from information_schema.columns
   where table_schema = 'public'
     and table_name = 'drill_scorecards'
     and column_name = 'verification_status'),
  0,
  'Baseline v7.0.5 drill_scorecards does not yet have verification_status column'
);

-- 4. Original is_admin() lacks fixed search_path in v7.0.5
select is(
  (select coalesce(array_length(p.proconfig, 1), 0)
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'is_admin'),
  0,
  'Baseline v7.0.5 public.is_admin() has no fixed search_path configuration'
);

-- 5. All 4 original analytics views exist and lack security_invoker=true
select is(
  (select count(*)::int
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relkind = 'v'
     and c.relname in (
       'v_insights_grade_distribution',
       'v_insights_top_songs',
       'v_insights_drill_funnel',
       'v_insights_grade_progression'
     )
     and not ('security_invoker=true' = any(coalesce(c.reloptions, array[]::text[])))),
  4,
  'Baseline v7.0.5 has all 4 owner-executed analytics views without security_invoker'
);

-- 6. Non-admin authenticated user CAN read analytics views before M0 migration
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select ok(
  (select count(*)::int from public.v_insights_grade_distribution) > 0,
  'Baseline v7.0.5 exposes v_insights_grade_distribution to non-admin authenticated users'
);

select ok(
  (select count(*)::int from public.v_insights_drill_funnel) > 0,
  'Baseline v7.0.5 exposes v_insights_drill_funnel to non-admin authenticated users'
);

reset role;

-- 7. Seeded pre-migration test records are present before migration
select ok(
  (select count(*)::int from public.profiles) = 3
  and (select count(*)::int from public.drill_scorecards) = 2
  and (select count(*)::int from public.community_song_submissions) = 1
  and (select count(*)::int from public.practice_events) = 2,
  'Pre-migration seeded profiles, scorecards, submissions, and practice events are present'
);

select * from finish();
rollback;
