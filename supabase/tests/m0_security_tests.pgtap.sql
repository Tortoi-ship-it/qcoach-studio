-- QCoach Studio M0 — Automated PostgreSQL / pgTAP Security Test Suite
-- Verifies PostgreSQL catalog state, column/table privileges, RLS policies,
-- verification_status enforcement, append-only telemetry, admin-only
-- security_invoker analytics views, hardened is_admin(), and data preservation.

begin;

select plan(62);

-- Test identities (UUIDs seeded in auth.users by test runner)
-- User A (normal user):    11111111-1111-1111-1111-111111111111
-- User B (normal user):    22222222-2222-2222-2222-222222222222
-- Admin  (verified admin): 33333333-3333-3333-3333-333333333333

-- =============================================================================
-- 0. POSTGRESQL CATALOG, PRIVILEGE & DATA-SURVIVAL CHECKS
-- =============================================================================

-- Legacy broad FOR ALL policies are completely removed
select is(
  (select count(*)::int
   from pg_policies
   where schemaname = 'public'
     and policyname in (
       'Users manage own profile',
       'Users manage own progress',
       'Users manage own drill scorecards',
       'Users insert and read own practice events',
       'Users submit and read own submissions',
       'Admins manage all song submissions'
     )),
  0,
  'All 6 legacy v7.0.5 FOR ALL policies have been removed'
);

-- No FOR ALL policies remain on any of the 5 protected tables
select is(
  (select count(*)::int
   from pg_policies
   where schemaname = 'public'
     and tablename in ('profiles', 'song_progress', 'drill_scorecards', 'practice_events', 'community_song_submissions')
     and cmd = 'ALL'),
  0,
  'Zero FOR ALL policies remain on the 5 protected tables'
);

-- RLS is enabled on all 5 protected tables
select is(
  (select count(*)::int
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in ('profiles', 'song_progress', 'drill_scorecards', 'practice_events', 'community_song_submissions')
     and c.relrowsecurity = true),
  5,
  'RLS is enabled on all 5 protected tables in pg_class'
);

-- Column & table privilege catalog assertions for authenticated role
select is(
  has_column_privilege('authenticated', 'public.profiles', 'role', 'UPDATE')
  or has_column_privilege('authenticated', 'public.profiles', 'role', 'INSERT'),
  false,
  'Catalog check: authenticated cannot INSERT or UPDATE profiles.role'
);

select is(
  has_column_privilege('authenticated', 'public.profiles', 'subscription_tier', 'UPDATE')
  or has_column_privilege('authenticated', 'public.profiles', 'subscription_tier', 'INSERT'),
  false,
  'Catalog check: authenticated cannot INSERT or UPDATE profiles.subscription_tier'
);

select is(
  has_column_privilege('authenticated', 'public.profiles', 'created_at', 'UPDATE')
  or has_table_privilege('authenticated', 'public.profiles', 'DELETE'),
  false,
  'Catalog check: authenticated cannot UPDATE profiles.created_at or DELETE profiles'
);

select is(
  has_column_privilege('authenticated', 'public.drill_scorecards', 'verification_status', 'UPDATE')
  or has_column_privilege('authenticated', 'public.drill_scorecards', 'verification_status', 'INSERT'),
  false,
  'Catalog check: authenticated cannot INSERT or UPDATE drill_scorecards.verification_status'
);

select is(
  has_table_privilege('authenticated', 'public.practice_events', 'UPDATE')
  or has_table_privilege('authenticated', 'public.practice_events', 'DELETE'),
  false,
  'Catalog check: authenticated cannot UPDATE or DELETE practice_events'
);

select is(
  has_column_privilege('authenticated', 'public.community_song_submissions', 'status', 'INSERT')
  or has_table_privilege('authenticated', 'public.community_song_submissions', 'DELETE'),
  false,
  'Catalog check: authenticated cannot INSERT community_song_submissions.status or DELETE submissions'
);

-- Hardened is_admin() catalog configuration & execute privilege check
select is(
  (select ('search_path=""' = any(coalesce(p.proconfig, array[]::text[])) or 'search_path=' = any(coalesce(p.proconfig, array[]::text[])))
   from pg_proc p
   join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'is_admin'),
  true,
  'Catalog check: public.is_admin() has fixed SET search_path = empty string'
);

select is(
  has_function_privilege('anon', 'public.is_admin()', 'EXECUTE'),
  false,
  'Catalog check: anon does not have EXECUTE privilege on public.is_admin()'
);

-- Analytics views catalog check: security_invoker=true and admin guard present
select is(
  (select count(*)::int
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   join pg_views v on v.schemaname = n.nspname and v.viewname = c.relname
   where n.nspname = 'public'
     and c.relname in (
       'v_insights_grade_distribution',
       'v_insights_top_songs',
       'v_insights_drill_funnel',
       'v_insights_grade_progression'
     )
     and 'security_invoker=true' = any(coalesce(c.reloptions, array[]::text[]))
     and v.definition like '%is_admin()%'),
  4,
  'Catalog check: all 4 analytics views enforce security_invoker=true and is_admin() guard'
);

-- Pre-existing user profiles, roles, subscriptions, scorecards, submissions, and events survived intact
select ok(
  exists (select 1 from public.profiles where id = '11111111-1111-1111-1111-111111111111' and display_name = 'Alice' and role = 'user' and subscription_tier = 'free' and daily_streak = 3)
  and exists (select 1 from public.profiles where id = '22222222-2222-2222-2222-222222222222' and display_name = 'Bob' and role = 'user' and subscription_tier = 'pro' and daily_streak = 5)
  and exists (select 1 from public.profiles where id = '33333333-3333-3333-3333-333333333333' and display_name = 'Admin' and role = 'admin' and subscription_tier = 'free' and daily_streak = 7),
  'Data survival: existing profiles, roles, subscriptions, and streaks survived migration intact'
);

select ok(
  exists (select 1 from public.drill_scorecards where user_id = '11111111-1111-1111-1111-111111111111' and drill_id = 'drill-ch-c' and best_score = 90 and verification_status = 'client_reported')
  and exists (select 1 from public.drill_scorecards where user_id = '22222222-2222-2222-2222-222222222222' and drill_id = 'drill-ch-c' and best_score = 78 and verification_status = 'client_reported')
  and exists (select 1 from public.community_song_submissions where submitted_by = '22222222-2222-2222-2222-222222222222' and title = 'Bob Existing Song' and status = 'pending')
  and exists (select 1 from public.practice_events where user_id = '22222222-2222-2222-2222-222222222222' and event_type = 'song_complete' and score_pct = 85),
  'Data survival: existing scorecards (classified client_reported), submissions, and practice events survived intact'
);

-- =============================================================================
-- 1. UNAUTHENTICATED (anon) ACCESS DENIED
-- =============================================================================
set local role anon;
select set_config('request.jwt.claim.sub', '', true);

select throws_ok(
  $$select * from public.profiles$$,
  '42501',
  null,
  'anon cannot select from public.profiles'
);

select throws_ok(
  $$select * from public.drill_scorecards$$,
  '42501',
  null,
  'anon cannot select from public.drill_scorecards'
);

select throws_ok(
  $$select * from public.community_song_submissions$$,
  '42501',
  null,
  'anon cannot select from public.community_song_submissions'
);

select throws_ok(
  $$select * from public.practice_events$$,
  '42501',
  null,
  'anon cannot select from public.practice_events'
);

select throws_ok(
  $$select * from public.v_insights_drill_funnel$$,
  '42501',
  null,
  'anon cannot select from admin analytics view v_insights_drill_funnel'
);

select throws_ok(
  $$select public.is_admin()$$,
  '42501',
  null,
  'anon cannot execute public.is_admin()'
);

reset role;

-- =============================================================================
-- 2. PROFILES SECURITY TESTS
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select is(
  (select count(*)::int from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  1,
  'User A can read their own profile'
);

select is(
  (select count(*)::int from public.profiles where id = '22222222-2222-2222-2222-222222222222'),
  0,
  'User A cannot read User B profile'
);

select throws_ok(
  $$update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot escalate own role to admin'
);

select throws_ok(
  $$update public.profiles set subscription_tier = 'pro' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot escalate own subscription_tier to pro'
);

select throws_ok(
  $$update public.profiles set created_at = now() - interval '30 days' where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot modify system-managed created_at'
);

select throws_ok(
  $$delete from public.profiles where id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot delete own profile'
);

select lives_ok(
  $$insert into public.profiles (id, display_name, skill_level, daily_streak, last_practice_date, learning_state)
    values ('11111111-1111-1111-1111-111111111111', 'Alice Updated', 'intermediate', 4, current_date, '{"activeInstrument":"guitar"}'::jsonb)
    on conflict (id) do update set
      id = excluded.id,
      display_name = excluded.display_name,
      skill_level = excluded.skill_level,
      daily_streak = excluded.daily_streak,
      last_practice_date = excluded.last_practice_date,
      learning_state = excluded.learning_state$$,
  'User A can upsert permitted profile fields (syncCloudProgressQuietly pattern)'
);

select is(
  (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'Alice Updated',
  'User A permitted profile update persisted'
);

-- Attempt to update User B profile affects 0 rows
with upd as (
  update public.profiles set display_name = 'Hacked'
  where id = '22222222-2222-2222-2222-222222222222'
  returning id
)
select is((select count(*)::int from upd), 0, 'User A cannot update User B profile');

-- Admin can read all profiles and update own permitted fields
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

select ok(
  (select count(*)::int from public.profiles) >= 3,
  'Admin can read all profiles'
);

select lives_ok(
  $$update public.profiles set daily_streak = 10 where id = '33333333-3333-3333-3333-333333333333'$$,
  'Admin can update own permitted profile fields without losing admin role'
);

reset role;

-- =============================================================================
-- 3. DRILL SCORECARDS SECURITY & VERIFICATION_STATUS TESTS
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select ok(
  (select count(*)::int from public.drill_scorecards where user_id = '11111111-1111-1111-1111-111111111111') >= 1,
  'User A can read own existing scorecards'
);

select is(
  (select count(*)::int from public.drill_scorecards where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'User A cannot read User B scorecards'
);

select is(
  (select verification_status from public.drill_scorecards where user_id = '11111111-1111-1111-1111-111111111111' and drill_id = 'drill-ch-c' and instrument = 'ukulele'),
  'client_reported',
  'Pre-existing legacy scorecard is retained and classified as client_reported'
);

select lives_ok(
  $$insert into public.drill_scorecards (user_id, instrument, drill_id, unit_num, drill_type, best_score, precision_pct, timing_pct, fluency_pct, grade_award, passed, attempt_count)
    values ('11111111-1111-1111-1111-111111111111', 'piano', 'drill-ch-am', 1, 'drill', 84, 86, 82, 84, 'Pass', true, 1)
    on conflict (user_id, instrument, drill_id) do update set best_score = excluded.best_score$$,
  'User A can submit new client_reported drill scorecard'
);

select is(
  (select verification_status from public.drill_scorecards where user_id = '11111111-1111-1111-1111-111111111111' and drill_id = 'drill-ch-am' and instrument = 'piano'),
  'client_reported',
  'New client scorecard automatically receives verification_status = client_reported'
);

select throws_ok(
  $$insert into public.drill_scorecards (user_id, instrument, drill_id, best_score, verification_status)
    values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill-fake-ver', 100, 'server_verified')$$,
  '42501',
  null,
  'User A cannot insert a scorecard with verification_status = server_verified'
);

select throws_ok(
  $$update public.drill_scorecards set verification_status = 'server_verified'
    where user_id = '11111111-1111-1111-1111-111111111111' and drill_id = 'drill-ch-c'$$,
  '42501',
  null,
  'User A cannot update verification_status to server_verified'
);

-- User A cannot modify a server_verified scorecard (seeded for User A on mile-1-verified)
with upd as (
  update public.drill_scorecards set best_score = 100
  where user_id = '11111111-1111-1111-1111-111111111111' and drill_id = 'mile-1-verified'
  returning id
)
select is((select count(*)::int from upd), 0, 'User A cannot modify an existing server_verified scorecard');

-- User A cannot modify User B scorecard
with upd as (
  update public.drill_scorecards set best_score = 1
  where user_id = '22222222-2222-2222-2222-222222222222'
  returning id
)
select is((select count(*)::int from upd), 0, 'User A cannot modify User B scorecards');

-- Admin can read all scorecards
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select ok(
  (select count(distinct user_id)::int from public.drill_scorecards) >= 2,
  'Admin can read scorecards across users'
);

reset role;

-- =============================================================================
-- 4. COMMUNITY SONG SUBMISSIONS SECURITY TESTS
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select lives_ok(
  $$insert into public.community_song_submissions (submitted_by, title, artist, language, youtube_url, payload)
    values ('11111111-1111-1111-1111-111111111111', 'Amazing Grace Test', 'John Newton', 'en', '', '{"requestedVia":"test"}'::jsonb)$$,
  'User A can submit a new pending song request'
);

select is(
  (select status from public.community_song_submissions where submitted_by = '11111111-1111-1111-1111-111111111111' and title = 'Amazing Grace Test' limit 1),
  'pending',
  'New community song submission defaults to status = pending'
);

select throws_ok(
  $$insert into public.community_song_submissions (submitted_by, title, status)
    values ('11111111-1111-1111-1111-111111111111', 'Self Approved Song', 'approved')$$,
  '42501',
  null,
  'User A cannot submit a song request with status = approved'
);

with upd as (
  update public.community_song_submissions set status = 'approved'
  where submitted_by = '11111111-1111-1111-1111-111111111111' and title = 'Amazing Grace Test'
  returning id
)
select is((select count(*)::int from upd), 0, 'User A cannot approve their own pending submission');

with upd as (
  update public.community_song_submissions set status = 'published'
  where submitted_by = '11111111-1111-1111-1111-111111111111' and title = 'Amazing Grace Test'
  returning id
)
select is((select count(*)::int from upd), 0, 'User A cannot change submission status to published');

select throws_ok(
  $$delete from public.community_song_submissions where submitted_by = '22222222-2222-2222-2222-222222222222'$$,
  '42501',
  null,
  'User A cannot delete submissions'
);

-- Admin can approve and reject submissions
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);

with upd as (
  update public.community_song_submissions set status = 'approved'
  where submitted_by = '11111111-1111-1111-1111-111111111111' and title = 'Amazing Grace Test'
  returning status
)
select is((select status from upd limit 1), 'approved', 'Admin can approve a pending song submission');

reset role;

-- Service role (GitHub Actions pipeline) can publish approved submissions
set local role service_role;
with upd as (
  update public.community_song_submissions set status = 'published'
  where title = 'Amazing Grace Test' and status = 'approved'
  returning status
)
select is((select status from upd limit 1), 'published', 'service_role publishing pipeline can mark approved song as published');
reset role;

-- =============================================================================
-- 5. PRACTICE EVENTS TELEMETRY SECURITY TESTS
-- =============================================================================
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select lives_ok(
  $$insert into public.practice_events (user_id, instrument, event_type, entity_id, entity_title, grade_at_event, score_pct, precision_pct, timing_pct, fluency_pct, passed)
    values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'song_complete', 'amazing grace', 'Amazing Grace', 1, 88, 90, 85, 89, true)$$,
  'User A can insert their own valid practice event'
);

select throws_ok(
  $$insert into public.practice_events (user_id, instrument, event_type, score_pct)
    values ('11111111-1111-1111-1111-111111111111', 'ukulele', 'drill_complete', 150)$$,
  '23514',
  null,
  'Out-of-range percentage (>100) in practice_events is rejected by check constraint'
);

select is(
  (select count(*)::int from public.practice_events where user_id = '22222222-2222-2222-2222-222222222222'),
  0,
  'User A cannot read User B practice events'
);

select throws_ok(
  $$update public.practice_events set score_pct = 100 where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot update practice events (append-only)'
);

select throws_ok(
  $$delete from public.practice_events where user_id = '11111111-1111-1111-1111-111111111111'$$,
  '42501',
  null,
  'User A cannot delete practice events (append-only)'
);

-- =============================================================================
-- 6. ANALYTICS VIEWS & HARDENED is_admin() TESTS
-- =============================================================================
-- User A (non-admin) receives 0 rows from all 4 analytics views
select is(
  (select count(*)::int from public.v_insights_grade_distribution)
  + (select count(*)::int from public.v_insights_top_songs)
  + (select count(*)::int from public.v_insights_drill_funnel)
  + (select count(*)::int from public.v_insights_grade_progression),
  0,
  'Non-admin authenticated user cannot retrieve data from any of the 4 admin analytics views'
);

-- Normal user gets false from is_admin()
select is(public.is_admin(), false, 'public.is_admin() returns false for normal user');

-- Search-path shadowing attack against public.is_admin()
create temp table profiles (id uuid, role text);
insert into profiles values ('11111111-1111-1111-1111-111111111111', 'admin');
set local search_path = pg_temp, public;
select is(public.is_admin(), false, 'Search-path shadowing via pg_temp.profiles cannot trick public.is_admin()');
set local search_path = public;

-- Admin gets true from is_admin() and can read analytics views
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', true);
select is(public.is_admin(), true, 'public.is_admin() returns true for verified administrator');

select ok(
  (select count(*)::int from public.v_insights_grade_distribution) > 0
  and (select count(*)::int from public.v_insights_drill_funnel) > 0
  and (select count(*)::int from public.v_insights_top_songs) > 0
  and (select count(*)::int from public.v_insights_grade_progression) > 0,
  'Verified administrator can retrieve analytics from all 4 v_insights_* views'
);

-- Admin can also reject a community song submission
with upd as (
  update public.community_song_submissions set status = 'rejected'
  where submitted_by = '22222222-2222-2222-2222-222222222222' and title = 'Bob Existing Song'
  returning status
)
select is((select status from upd limit 1), 'rejected', 'Admin can reject a pending song submission');

-- Admin can read practice events across users
select ok(
  (select count(distinct user_id)::int from public.practice_events) >= 2,
  'Admin can read practice events across users for analytics'
);

reset role;

select is(
  (select count(*)::int
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in (
       'v_insights_grade_distribution',
       'v_insights_top_songs',
       'v_insights_drill_funnel',
       'v_insights_grade_progression'
     )
     and 'security_invoker=true' = any(coalesce(c.reloptions, array[]::text[]))),
  4,
  'All 4 administrative analytics views enforce security_invoker = true'
);

select * from finish();
rollback;
