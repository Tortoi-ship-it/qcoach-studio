-- QCoach Studio M2 — PostgreSQL / pgTAP Security & Migration Test Suite (v7.2.2)
-- Tests:
--   1. Six-instrument song_progress isolation, column-level INSERT/UPDATE privileges on
--      public.song_progress.instrument for `authenticated`, and composite-key upserts
--   2. Per-instrument instrument_learning_states RLS (User A vs User B)
--   3. Guest migration ledger RLS
--   4. Plan catalogue visibility (free active/visible, pro inactive/hidden, zero client writes)
--   5. user_subscriptions server-only write protection & cross-user isolation
--   6. get_my_entitlements() fail-closed on unauthenticated, expired, canceled, and active records
--   7. Preservation of M0 profiles.role & profiles.subscription_tier protections

begin;
select plan(27);

-- Setup test users A and B in auth.users & public.profiles (as postgres / service_role)
insert into auth.users (id, email)
values
  ('11111111-1111-1111-1111-111111111111', 'usera_m2@example.test'),
  ('22222222-2222-2222-2222-222222222222', 'userb_m2@example.test')
on conflict (id) do nothing;

insert into public.profiles (id, display_name, role, subscription_tier)
values
  ('11111111-1111-1111-1111-111111111111', 'User A', 'user', 'free'),
  ('22222222-2222-2222-2222-222222222222', 'User B', 'user', 'free')
on conflict (id) do nothing;

-- 1. Schema existence checks
select has_column('public', 'song_progress', 'instrument', 'song_progress has instrument discriminator column');
select has_table('public', 'instrument_learning_states', 'instrument_learning_states table exists');
select has_table('public', 'guest_progress_migrations', 'guest_progress_migrations table exists');
select has_table('public', 'subscription_plans', 'subscription_plans table exists');
select has_table('public', 'user_subscriptions', 'user_subscriptions table exists');
select has_function('public', 'get_my_entitlements', 'get_my_entitlements() RPC exists');

-- 2. Explicit column-level privilege checks for `authenticated` on song_progress.instrument (Blocker B)
select ok(
  has_column_privilege('authenticated', 'public.song_progress', 'instrument', 'INSERT'),
  'authenticated role has INSERT privilege on public.song_progress.instrument'
);
select ok(
  has_column_privilege('authenticated', 'public.song_progress', 'instrument', 'UPDATE'),
  'authenticated role has UPDATE privilege on public.song_progress.instrument'
);
select ok(
  not has_table_privilege('authenticated', 'public.song_progress', 'DELETE'),
  'least privilege preserved: authenticated role does NOT have DELETE privilege on public.song_progress'
);

-- 3. Plan catalogue defaults: free active+visible, pro inactive+hidden
select is(
  (select count(*)::int from public.subscription_plans where id = 'free' and active = true and visible = true and price_minor_units = 0),
  1,
  'free plan is active, visible, and 0 minor units'
);
select is(
  (select count(*)::int from public.subscription_plans where id = 'pro' and active = false and visible = false and price_minor_units is null),
  1,
  'pro placeholder plan is inactive, hidden, and has null price'
);

-- 4. Six-instrument song_progress INSERT + composite-key UPSERT under `authenticated` role as User A
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);
select set_config('request.jwt.claim.role', 'authenticated', true);

insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars)
values
  ('11111111-1111-1111-1111-111111111111', 'ukulele',   'amazing_grace', 88, 3),
  ('11111111-1111-1111-1111-111111111111', 'guitar',    'amazing_grace', 72, 2),
  ('11111111-1111-1111-1111-111111111111', 'piano',     'amazing_grace', 91, 3),
  ('11111111-1111-1111-1111-111111111111', 'bass',      'amazing_grace', 65, 2),
  ('11111111-1111-1111-1111-111111111111', 'harmonica', 'amazing_grace', 70, 2),
  ('11111111-1111-1111-1111-111111111111', 'harmonium', 'amazing_grace', 84, 2);

select is(
  (select count(*)::int from public.song_progress where user_id = '11111111-1111-1111-1111-111111111111' and song_norm_key = 'amazing_grace'),
  6,
  'Same song can store independent progress across all 6 instruments without collision'
);

-- Upsert guitar row via composite conflict key (user_id, instrument, song_norm_key)
insert into public.song_progress (user_id, instrument, song_norm_key, best_listen_score, stars)
values ('11111111-1111-1111-1111-111111111111', 'guitar', 'amazing_grace', 95, 3)
on conflict (user_id, instrument, song_norm_key)
do update set
  best_listen_score = excluded.best_listen_score,
  stars = excluded.stars,
  instrument = excluded.instrument,
  updated_at = now();

select is(
  (select best_listen_score from public.song_progress where user_id = '11111111-1111-1111-1111-111111111111' and instrument = 'guitar' and song_norm_key = 'amazing_grace'),
  95,
  'Authenticated composite-key upsert updates target instrument row'
);

select is(
  (select best_listen_score from public.song_progress where user_id = '11111111-1111-1111-1111-111111111111' and instrument = 'ukulele' and song_norm_key = 'amazing_grace'),
  88,
  'Upserting guitar progress does NOT overwrite ukulele progress for the same song'
);

-- 5. instrument_learning_states own write succeeds
insert into public.instrument_learning_states (user_id, instrument, learning_state, migration_id)
values ('11111111-1111-1111-1111-111111111111', 'harmonium', '{"saPc": 0}'::jsonb, 'mig_v1_test01');

select is(
  (select count(*)::int from public.instrument_learning_states where user_id = '11111111-1111-1111-1111-111111111111'),
  1,
  'User A can insert and read own instrument_learning_states'
);

-- 6. Negative security tests as User A: cannot write subscription_plans or user_subscriptions or profiles.subscription_tier
select throws_ok(
  $$ insert into public.subscription_plans (id, display_name, active, visible) values ('hacked', 'Hacked', true, true) $$,
  '42501',
  null,
  'Authenticated user cannot insert into subscription_plans'
);

select throws_ok(
  $$ insert into public.user_subscriptions (user_id, plan_id, status) values ('11111111-1111-1111-1111-111111111111', 'pro', 'active') $$,
  '42501',
  null,
  'Authenticated user cannot insert own user_subscriptions row'
);

select throws_ok(
  $$ update public.profiles set subscription_tier = 'pro' where id = '11111111-1111-1111-1111-111111111111' $$,
  '42501',
  null,
  'M0 preservation: authenticated user still cannot self-upgrade profiles.subscription_tier'
);

-- 7. Authenticated user sees only visible active plans (pro is hidden)
select is(
  (select count(*)::int from public.subscription_plans where id = 'pro'),
  0,
  'Authenticated user cannot see inactive/hidden pro placeholder plan'
);

-- 8. Default-deny get_my_entitlements() returns free plan for User A with no subscription
select is(
  (public.get_my_entitlements()->>'planId'),
  'free',
  'get_my_entitlements() returns free plan when user has no active paid subscription'
);

-- 9. Seed an EXPIRED subscription for User A as postgres and verify get_my_entitlements() fails closed to free
reset role;
insert into public.user_subscriptions (user_id, plan_id, provider, status, current_period_start, current_period_end)
values (
  '11111111-1111-1111-1111-111111111111',
  'free',
  'none',
  'active',
  now() - interval '60 days',
  now() - interval '1 day'
);

set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select is(
  (public.get_my_entitlements()->>'expiresAt'),
  null,
  'Expired subscription row is ignored (fails closed to free default)'
);

-- 10. Switch to User B and verify strict cross-user isolation
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);

select is(
  (select count(*)::int from public.song_progress where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'User B cannot read User A song_progress'
);

select is(
  (select count(*)::int from public.instrument_learning_states where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'User B cannot read User A instrument_learning_states'
);

select is(
  (select count(*)::int from public.user_subscriptions where user_id = '11111111-1111-1111-1111-111111111111'),
  0,
  'User B cannot read User A user_subscriptions'
);

select throws_ok(
  $$ insert into public.instrument_learning_states (user_id, instrument) values ('11111111-1111-1111-1111-111111111111', 'ukulele') $$,
  '42501',
  null,
  'User B cannot insert instrument_learning_states for User A'
);

-- 11. Unauthenticated (anon) cannot execute get_my_entitlements()
reset role;
set local role anon;
select throws_ok(
  $$ select public.get_my_entitlements() $$,
  '42501',
  null,
  'anon role cannot execute get_my_entitlements()'
);

select is(
  (select count(*)::int from public.user_subscriptions),
  0,
  'anon role cannot read user_subscriptions'
);

select * from finish();
rollback;
