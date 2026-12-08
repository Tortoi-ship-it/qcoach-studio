-- QCoach Studio — M6.4-R1 Comprehensive PostgreSQL 15 + pgTAP Security & Contract Tests
-- Executed in a disposable local PostgreSQL 15 instance (NEVER production).
-- Covers F-01, F-02, F-04, F-05, RLS, actual-role execution, and DEC-01..DEC-08.

begin;
select plan(24);

-- 1. Tables & RLS enabled
select ok((select relrowsecurity from pg_class where oid = 'public.experiment_definitions'::regclass), 'A03: experiment_definitions has RLS enabled');
select ok((select relrowsecurity from pg_class where oid = 'public.experiment_assignments'::regclass), 'A03: experiment_assignments has RLS enabled');

-- 2. Direct client writes to experiment_assignments are revoked (A03)
select ok(not has_table_privilege('anon', 'public.experiment_assignments', 'INSERT'), 'A03: anon cannot INSERT experiment_assignments');
select ok(not has_table_privilege('authenticated', 'public.experiment_assignments', 'INSERT'), 'A03: authenticated cannot INSERT experiment_assignments');
select ok(not has_table_privilege('authenticated', 'public.experiment_assignments', 'UPDATE'), 'A03: authenticated cannot UPDATE experiment_assignments');
select ok(not has_table_privilege('authenticated', 'public.experiment_assignments', 'DELETE'), 'A03: authenticated cannot DELETE experiment_assignments');

-- 3. Service-role-only execute grant on refresh_analytics_daily_rollups (A12 / DEC-05)
select ok(not has_function_privilege('public', 'public.refresh_analytics_daily_rollups(date, date)', 'EXECUTE'), 'A12: public CANNOT execute refresh_analytics_daily_rollups');
select ok(not has_function_privilege('anon', 'public.refresh_analytics_daily_rollups(date, date)', 'EXECUTE'), 'A12: anon CANNOT execute refresh_analytics_daily_rollups');
select ok(not has_function_privilege('authenticated', 'public.refresh_analytics_daily_rollups(date, date)', 'EXECUTE'), 'A12: authenticated CANNOT execute refresh_analytics_daily_rollups');
select ok(has_function_privilege('service_role', 'public.refresh_analytics_daily_rollups(date, date)', 'EXECUTE'), 'A12: service_role CAN execute refresh_analytics_daily_rollups');

-- 4. Monetisation/billing experiment keys rejected (DEC-08)
select throws_ok(
  $$insert into public.experiment_definitions (experiment_key, layer, status) values ('pricing_paywall_test', 'learn_surface', 'draft')$$,
  '23514', null, 'DEC-08: monetisation experiment key rejected'
);

-- 5. Bounded date range validation on rollup RPC
select throws_ok(
  $$select public.refresh_analytics_daily_rollups(current_date, current_date - 2)$$,
  '22023', null, 'F-05: inverted date range rejected'
);
select throws_ok(
  $$select public.refresh_analytics_daily_rollups(current_date - 45, current_date)$$,
  '22023', null, 'F-05: >31-day date range rejected'
);

-- Seed test definitions (as service_role / superuser)
insert into public.experiment_definitions (experiment_key, layer, status, version, variants, traffic_allocation_bps, exposure_rule)
values
  ('learn_welcome_copy_v1', 'learn_surface', 'active', 1, '["control","treatment"]'::jsonb, 10000, 'variant_rendered_visible'),
  ('learn_second_same_layer', 'learn_surface', 'active', 1, '["control","treatment"]'::jsonb, 10000, 'variant_rendered_visible'),
  ('coach_prompt_tone_v1', 'coach_prompts', 'active', 1, '["control","brief"]'::jsonb, 10000, 'variant_rendered_visible'),
  ('paused_exp_v1', 'stage_hud', 'paused', 1, '["control","alt"]'::jsonb, 10000, 'variant_rendered_visible');

-- Seed adult consent for Alice (11111111-1111-1111-1111-111111111111) and unknown age for Bob (22222222-2222-2222-2222-222222222222)
insert into public.account_analytics_preferences (user_id, analytics_consent, experiment_consent, age_band_flag, eligibility_epoch)
values
  ('11111111-1111-1111-1111-111111111111', true, true, 'adult', 1),
  ('22222222-2222-2222-2222-222222222222', true, true, 'unknown', 1)
on conflict (user_id) do update set
  analytics_consent = excluded.analytics_consent,
  experiment_consent = excluded.experiment_consent,
  age_band_flag = excluded.age_band_flag,
  eligibility_epoch = excluded.eligibility_epoch;

-- 6. F-01: Actual authenticated role execution for Alice (durable, idempotent, layer-exclusive)
set local role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', true);

select is(
  (public.get_or_create_experiment_assignment('learn_welcome_copy_v1')->>'assigned')::boolean,
  true,
  'F-01: authenticated eligible adult receives durable assignment'
);
select is(
  (public.get_or_create_experiment_assignment('learn_welcome_copy_v1')->>'reused_existing')::boolean,
  true,
  'F-01: repeat call reuses immutable persisted assignment'
);
select is(
  (public.get_or_create_experiment_assignment('learn_second_same_layer')->>'reason'),
  'LAYER_OVERLAP_BLOCKED',
  'F-01/A04: second active experiment in same layer is blocked'
);
select is(
  (public.get_or_create_experiment_assignment('coach_prompt_tone_v1')->>'assigned')::boolean,
  true,
  'F-01: orthogonal layer experiment coexists cleanly'
);
select is(
  (public.get_or_create_experiment_assignment('paused_exp_v1')->>'reason'),
  'EXPERIMENT_NOT_ACTIVE',
  'F-01: paused experiment rejected'
);

-- 7. F-02: Server-authoritative exposure validation (rejects fabricated/wrong-variant; accepts matched rendered_visible)
select is(
  (public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'exp_fake_0001',
    'event_name', 'experiment.exposed',
    'session_id', 'sess_0001',
    'app_surface', 'learn',
    'instrument_id', 'ukulele',
    'client_occurred_at', now()::text,
    'metadata', jsonb_build_object(
      'experiment_key', 'fabricated_exp_999',
      'layer', 'learn_surface',
      'variant_key', 'control',
      'experiment_version', 1,
      'exposure_rule', 'variant_rendered_visible',
      'rendered_visible', true
    )
  )))->>'rejected')::int,
  1,
  'F-02: fabricated experiment_key rejected at server ingestion'
);

select is(
  (public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'exp_wrong_var_0001',
    'event_name', 'experiment.exposed',
    'session_id', 'sess_0001',
    'app_surface', 'learn',
    'instrument_id', 'ukulele',
    'client_occurred_at', now()::text,
    'metadata', jsonb_build_object(
      'experiment_key', 'learn_welcome_copy_v1',
      'layer', 'learn_surface',
      'variant_key', 'nonexistent_variant',
      'experiment_version', 1,
      'exposure_rule', 'variant_rendered_visible',
      'rendered_visible', true
    )
  )))->>'rejected')::int,
  1,
  'F-02: wrong variant_key rejected against persisted assignment'
);

select is(
  (public.ingest_analytics_events(jsonb_build_array(jsonb_build_object(
    'client_event_id', 'exp_valid_0001',
    'event_name', 'experiment.exposed',
    'session_id', 'sess_0001',
    'app_surface', 'learn',
    'instrument_id', 'ukulele',
    'client_occurred_at', now()::text,
    'metadata', jsonb_build_object(
      'experiment_key', 'learn_welcome_copy_v1',
      'layer', 'learn_surface',
      'variant_key', (select variant_key from public.experiment_assignments where user_id = '11111111-1111-1111-1111-111111111111' and experiment_key = 'learn_welcome_copy_v1'),
      'experiment_version', 1,
      'exposure_rule', 'variant_rendered_visible',
      'rendered_visible', true
    )
  )))->>'accepted')::int,
  1,
  'F-02: valid rendered_visible exposure matching persisted assignment accepted'
);

-- 8. F-04: Experiment opt-out purges assignments & experiment.exposed events and advances eligibility_epoch
select is(
  (public.set_analytics_consent(true, false, '2026-12.v1')->>'deleted_assignments')::int,
  2,
  'F-04: experiment opt-out atomically purges caller assignments'
);
select is(
  (select count(*)::int from public.analytics_events where user_id = '11111111-1111-1111-1111-111111111111' and event_name = 'experiment.exposed'),
  0,
  'F-04: experiment opt-out purges caller experiment.exposed events'
);

-- 9. AGE-01: Unknown age_band_flag fails closed for Bob
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', true);
select is(
  (public.get_or_create_experiment_assignment('learn_welcome_copy_v1')->>'reason'),
  'AGE_BAND_UNKNOWN_FAIL_CLOSED',
  'AGE-01: unknown age_band_flag fails closed at assignment RPC'
);

reset role;

select * from finish();
rollback;
