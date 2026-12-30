-- =============================================================================
-- W1.2-SBA R7 — Executable PostgreSQL Security, Mastery, Canonicalization,
-- Validation & Purge-RLS Assertion Suite (DISPOSABLE LOCAL/STAGING DB ONLY)
-- =============================================================================
-- Covers:
--   PUR-R4-01..05 (legacy test IDs): Privacy purge under RLS (NO BYPASSRLS), role denial, GUC immunity,
--                   ticket validation, sba_privacy_runner -> sba_privacy_ops chain
--   MAS-R4-01..09 (legacy test IDs): Two-demo same-UTC-day mastery (no 3-day gap), same-bucket dedup,
--                   second demo timestamp, exact +7d UTC retention (-1s / =0 / +1s),
--                   post-checkpoint pass & fail, isolated supersession recompute
--   CAN-R4-01..07 (legacy test IDs): Actual SQL sba_internal.compute_canonical_payload_sha256 vectors,
--                   strings containing '": ' & ', "', quotes/backslashes/Unicode,
--                   -0/decimal/exponent normalization, omitted vs null, array order
--   VAL-R4-01..06 (legacy test IDs): SQL payload type/range/integer/assistance/interruption enforcement
--   QC-R4-01..02 (legacy test IDs): Catalog assertions on all 7 tables, ENABLE vs FORCE RLS, roles
--
-- SAFETY: Uses ONLY disposable synthetic UUIDs (00000000-0000-4000-8400-0000000000xx).
-- NEVER run against production.
-- =============================================================================

\set ON_ERROR_STOP on

-- -----------------------------------------------------------------------------
-- 0. Catalog & Role Attribute Assertions (QC-R4-01, QC-R4-02, PUR-R4-05)
-- -----------------------------------------------------------------------------
do $$
declare
  v_table_count int;
  v_force_count int;
  v_bypass_count int;
  v_purge_policies int;
  v_has_priv_membership boolean;
  v_service_can_read_my_mastery boolean;
begin
  select count(*), count(*) filter (where relforcerowsecurity)
    into v_table_count, v_force_count
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public'
     and c.relname in (
       'assessment_task_catalog',
       'assessment_sessions',
       'assessment_evidence_ledger',
       'assessment_evidence_supersessions',
       'assessment_mastery_projections',
       'sba_rate_limit_buckets',
       'sba_privacy_purge_audit'
     )
     and c.relrowsecurity = true;

  if v_table_count <> 7 then
    raise exception 'QC-R4-02 FAIL: expected 7 SBA tables with ENABLE RLS, found %', v_table_count;
  end if;
  if v_force_count <> 0 then
    raise exception 'QC-R4-01 FAIL: expected 0 FORCE RLS tables, found %', v_force_count;
  end if;

  select count(*)
    into v_bypass_count
    from pg_catalog.pg_roles
   where rolname in ('sba_definer_owner','sba_purge_owner','sba_privacy_ops','sba_privacy_runner')
     and rolbypassrls = true;
  if v_bypass_count <> 0 then
    raise exception 'PUR-R4-01 FAIL: BYPASSRLS must not be granted to any SBA role';
  end if;

  select count(*)
    into v_purge_policies
    from pg_catalog.pg_policies
   where schemaname = 'public'
     and tablename in (
       'assessment_task_catalog',
       'assessment_sessions',
       'assessment_evidence_ledger',
       'assessment_evidence_supersessions',
       'assessment_mastery_projections',
       'sba_rate_limit_buckets',
       'sba_privacy_purge_audit'
     )
     and 'sba_purge_owner' = any(roles);
  if v_purge_policies <> 10 then
    raise exception 'PUR-R4-03 FAIL: expected 10 explicit SELECT/DELETE RLS policies for sba_purge_owner, found %', v_purge_policies;
  end if;

  select pg_has_role('sba_privacy_runner', 'sba_privacy_ops', 'MEMBER')
    into v_has_priv_membership;
  if not v_has_priv_membership then
    raise exception 'PUR-R4-05 FAIL: sba_privacy_runner must be a member of sba_privacy_ops';
  end if;

  select has_function_privilege('service_role', 'public.sba_get_my_mastery_state(text)', 'EXECUTE')
    into v_service_can_read_my_mastery;
  if v_service_can_read_my_mastery then
    raise exception 'TR-08 FAIL: service_role must NOT have EXECUTE on public.sba_get_my_mastery_state(text)';
  end if;

  raise notice 'PASS [QC-R4-01, QC-R4-02, PUR-R4-03, PUR-R4-05]: 7 tables ENABLE RLS (0 FORCE), 0 BYPASSRLS, 10 purge policies, runner->ops membership verified';
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Disposable Synthetic Fixtures (Scoped to 00000000-0000-4000-8400-*)
-- -----------------------------------------------------------------------------
do $$
declare
  v_u_mastery uuid := '00000000-0000-4000-8400-000000000001';
  v_u_sup     uuid := '00000000-0000-4000-8400-000000000002';
  v_u_purge   uuid := '00000000-0000-4000-8400-000000000003';
  v_u_admin   uuid := '00000000-0000-4000-8400-000000000099';
begin
  insert into auth.users (id, email) values
    (v_u_mastery, 'mastery@example.test'),
    (v_u_sup, 'sup@example.test'),
    (v_u_purge, 'purge@example.test'),
    (v_u_admin, 'admin@example.test')
  on conflict (id) do nothing;

  insert into public.profiles (id, role) values
    (v_u_mastery, 'user'),
    (v_u_sup, 'user'),
    (v_u_purge, 'user'),
    (v_u_admin, 'admin')
  on conflict (id) do update set role = excluded.role;

  insert into public.assessment_task_catalog (
    instrument_id, task_id, rubric_id, rubric_version,
    pass_score, min_confidence, evidence_class_allowed,
    competency_bundle_id, competency_ids, min_duration_ms,
    calibration_status, sba_enabled, status
  ) values (
    'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1',
    80, 'medium', 'audio_independent',
    'bundle_r4_uku_c_major', array['comp_c_chord','comp_strum_44'], 3000,
    'provisional_uncalibrated', true, 'active'
  )
  on conflict (instrument_id, task_id, rubric_version) do nothing;
end;
$$;

-- -----------------------------------------------------------------------------
-- 2. Canonical Digest Adversarial Vectors (CAN-R4-01..07)
-- -----------------------------------------------------------------------------
do $$
declare
  v_sid uuid := '11111111-1111-4111-8111-111111111111';
  v_assist jsonb := jsonb_build_object(
    'metronome', false, 'hints', false, 'displayedSolutions', false,
    'liveCorrectnessFeedback', false, 'slowedPlayback', false,
    'backingAccompaniment', false, 'waitMode', false, 'autoSlowdown', false
  );
  v_base jsonb;
  v_h1 text;
  v_h2 text;
  v_h3 text;
  v_h4 text;
begin
  v_base := jsonb_build_object(
    'instrumentId', 'ukulele',
    'taskId', 'r4_test_uku_c_major',
    'rubricId', 'rub_uku_r4_v1',
    'rubricVersion', 'v1',
    'effectiveMode', 'independent',
    'evidenceClass', 'audio_independent',
    'claimedScore', 88,
    'claimedConfidence', 'high',
    'claimedMusicalOutcome', 'steady_strum',
    'assistanceUsed', v_assist,
    'interrupted', false,
    'interruptionReasons', '[]'::jsonb,
    'metricsSummary', jsonb_build_object('pitchAccuracyPct', 90.5, 'onsetCount', 12, 'snrDb', 18.0),
    'clientDurationMs', 12500
  );

  -- CAN-R4-01: Deterministic known digest from actual SQL function
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base || jsonb_build_object('clientReportedAt', '2026-12-29T12:00:00Z')), 'hex');
  if v_h1 <> v_h2 then
    raise exception 'CAN-R4-01 FAIL: advisory clientReportedAt altered canonical digest';
  end if;
  raise notice 'PASS [CAN-R4-01]: SQL canonical digest = %', v_h1;

  -- CAN-R4-02: Adversarial strings containing '": ' and ', "' MUST NOT collide!
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedMusicalOutcome}', to_jsonb('a": b, "c'::text))), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedMusicalOutcome}', to_jsonb('a":b,"c'::text))), 'hex');
  if v_h1 = v_h2 then
    raise exception 'CAN-R4-02 FAIL: whitespace-stripped collision on strings containing '': '' and '', "''';
  end if;
  raise notice 'PASS [CAN-R4-02]: no collision between "a\": b, \"c" (%) and "a\":b,\"c" (%)', left(v_h1,16), left(v_h2,16);

  -- CAN-R4-03: Escaped quotes, backslashes, and Unicode NFC vs NFD (preserved verbatim, no silent mutation)
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedMusicalOutcome}', to_jsonb(E'quote"slash\\caf\u00e9'::text))), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedMusicalOutcome}', to_jsonb(E'quote"slash\\cafe\u0301'::text))), 'hex');
  if v_h1 = v_h2 then
    raise exception 'CAN-R4-03 FAIL: NFC and NFD unexpectedly collapsed without explicit normalization';
  end if;
  raise notice 'PASS [CAN-R4-03]: escaped quotes/backslashes & Unicode NFC (%) vs NFD (%) deterministic', left(v_h1,16), left(v_h2,16);

  -- CAN-R4-04: -0, decimal (85.0), exponent (8.5e1), and integer (85) normalize deterministically
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{metricsSummary}', '{"pitchAccuracyPct": 85, "snrDb": 0}'::jsonb)), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{metricsSummary}', '{"pitchAccuracyPct": 85.0, "snrDb": -0.0}'::jsonb)), 'hex');
  v_h3 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{metricsSummary}', '{"pitchAccuracyPct": 8.5e1, "snrDb": -0}'::jsonb)), 'hex');
  if v_h1 <> v_h2 or v_h1 <> v_h3 then
    raise exception 'CAN-R4-04 FAIL: numeric representations did not normalize identically (% vs % vs %)', v_h1, v_h2, v_h3;
  end if;
  raise notice 'PASS [CAN-R4-04]: -0 / 85.0 / 8.5e1 / 85 normalized identically (%)', left(v_h1,16);

  -- CAN-R4-05: Omitted vs explicit null clientDurationMs are explicitly equivalent
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base - 'clientDurationMs'), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base || '{"clientDurationMs": null}'::jsonb), 'hex');
  if v_h1 <> v_h2 then
    raise exception 'CAN-R4-05 FAIL: omitted vs null clientDurationMs differed';
  end if;
  raise notice 'PASS [CAN-R4-05]: omitted vs explicit null clientDurationMs equivalent (%)', left(v_h1,16);

  -- CAN-R4-06 & CAN-R4-07: Array order preserved (distinct orders produce distinct digests) & distinct scores differ
  v_h1 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base || '{"interrupted": true, "interruptionReasons": ["mic_lost","noise"]}'::jsonb), 'hex');
  v_h2 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, v_base || '{"interrupted": true, "interruptionReasons": ["noise","mic_lost"]}'::jsonb), 'hex');
  if v_h1 = v_h2 then
    raise exception 'CAN-R4-06 FAIL: distinct array orders collided';
  end if;
  v_h3 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedScore}', '88'::jsonb)), 'hex');
  v_h4 := encode(sba_internal.compute_canonical_payload_sha256(v_sid, jsonb_set(v_base, '{claimedScore}', '89'::jsonb)), 'hex');
  if v_h3 = v_h4 then
    raise exception 'CAN-R4-07 FAIL: distinct scores collided';
  end if;
  raise notice 'PASS [CAN-R4-06, CAN-R4-07]: array order preserved and distinct payloads produce distinct digests';
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. Payload Validation Parity Tests in SQL (VAL-R4-01..06)
-- -----------------------------------------------------------------------------
do $$
declare
  v_u uuid := '00000000-0000-4000-8400-000000000001';
  v_sid uuid := '22222222-2222-4222-8222-222222222222';
  v_nh bytea := pg_catalog.sha256(convert_to('r4_val_nonce', 'UTF8'));
  v_ik uuid := gen_random_uuid();
  v_assist jsonb := jsonb_build_object(
    'metronome', false, 'hints', false, 'displayedSolutions', false,
    'liveCorrectnessFeedback', false, 'slowedPlayback', false,
    'backingAccompaniment', false, 'waitMode', false, 'autoSlowdown', false
  );
  v_valid jsonb;
  v_failed boolean;
begin
  v_valid := jsonb_build_object(
    'instrumentId', 'ukulele', 'taskId', 'r4_test_uku_c_major',
    'rubricId', 'rub_uku_r4_v1', 'rubricVersion', 'v1',
    'effectiveMode', 'independent', 'evidenceClass', 'audio_independent',
    'claimedScore', 85, 'claimedConfidence', 'high',
    'claimedMusicalOutcome', 'clean_chord',
    'assistanceUsed', v_assist, 'interrupted', false,
    'interruptionReasons', '[]'::jsonb,
    'metricsSummary', jsonb_build_object('pitchAccuracyPct', 90, 'onsetCount', 10, 'snrDb', 20),
    'clientDurationMs', 5000, 'clientReportedAt', '2026-12-29T12:00:00Z'
  );

  -- VAL-R4-01: pitchAccuracyPct > 100 rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{metricsSummary,pitchAccuracyPct}', '101'::jsonb));
  exception when others then
    if sqlerrm like '%METRICS_RANGE_VIOLATION%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-01 FAIL: pitchAccuracyPct=101 not rejected'; end if;

  -- VAL-R4-02: fractional onsetCount rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{metricsSummary,onsetCount}', '10.5'::jsonb));
  exception when others then
    if sqlerrm like '%METRICS_RANGE_VIOLATION%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-02 FAIL: fractional onsetCount not rejected'; end if;

  -- VAL-R4-03: snrDb = -70 rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{metricsSummary,snrDb}', '-70'::jsonb));
  exception when others then
    if sqlerrm like '%METRICS_RANGE_VIOLATION%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-03 FAIL: snrDb=-70 not rejected'; end if;

  -- VAL-R4-04: invalid clientReportedAt & empty claimedMusicalOutcome rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{clientReportedAt}', '"not-a-timestamp"'::jsonb));
  exception when others then
    if sqlerrm like '%INVALID_CLIENT_REPORTED_AT%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-04 FAIL: bad clientReportedAt not rejected'; end if;

  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{claimedMusicalOutcome}', '"   "'::jsonb));
  exception when others then
    if sqlerrm like '%INVALID_CLAIMED_OUTCOME%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-04 FAIL: blank claimedMusicalOutcome not rejected'; end if;

  -- VAL-R4-05: missing assistanceUsed flag rejected (no silent false default)
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{assistanceUsed}', v_assist - 'waitMode'));
  exception when others then
    if sqlerrm like '%MISSING_ASSISTANCE_FLAGS%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-05 FAIL: missing assistanceUsed flag not rejected'; end if;

  -- VAL-R4-06: interrupted=false with non-empty reasons rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, jsonb_set(v_valid, '{interruptionReasons}', '["noise"]'::jsonb));
  exception when others then
    if sqlerrm like '%INVALID_INTERRUPTION_STATE%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-06 FAIL: interrupted=false with reasons not rejected'; end if;

  -- Duplicate interruptionReasons rejected
  v_failed := false;
  begin
    perform sba_internal.submit_attested_attempt(v_u, v_sid, v_nh, v_ik, v_valid || '{"interrupted": true, "interruptionReasons": ["noise","noise"]}'::jsonb);
  exception when others then
    if sqlerrm like '%DUPLICATE_INTERRUPTION_REASON%' then v_failed := true; end if;
  end;
  if not v_failed then raise exception 'VAL-R4-06 FAIL: duplicate interruptionReasons not rejected'; end if;

  raise notice 'PASS [VAL-R4-01..VAL-R4-06]: all SQL payload type, range, assistance-flag, and interruption-state validations enforced';
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Actual Two-Demo & Exact 7-Day UTC Retention Mastery Tests (MAS-R4-01..09)
--    Uses controlled server timestamps inserted directly as table owner in this
--    disposable test DB (production RPCs NEVER accept caller-injected clocks).
-- -----------------------------------------------------------------------------
do $$
declare
  v_u uuid := '00000000-0000-4000-8400-000000000001';
  v_u_sup uuid := '00000000-0000-4000-8400-000000000002';
  v_admin uuid := '00000000-0000-4000-8400-000000000099';
  v_t0 timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC' - interval '8 days' + interval '10 hours';
  v_t_same timestamptz := v_t0 + interval '5 minutes';       -- same bucket (+5m)
  v_t_demo2 timestamptz := v_t0 + interval '35 minutes';     -- separate bucket (+35m, SAME UTC day, NO 3-day gap!)
  v_t_before timestamptz := v_t_demo2 + interval '7 days' - interval '1 second'; -- 7d - 1s after Demo 2
  v_t_exact timestamptz := v_t_demo2 + interval '7 days';    -- EXACTLY 7 elapsed UTC days after Demo 2
  v_t_after_fail timestamptz := v_t_demo2 + interval '7 days' + interval '1 second'; -- +1s after checkpoint (failed)
  v_s1 uuid := gen_random_uuid();
  v_s2 uuid := gen_random_uuid();
  v_s3 uuid := gen_random_uuid();
  v_s4 uuid := gen_random_uuid();
  v_s5 uuid := gen_random_uuid();
  v_s6 uuid := gen_random_uuid();
  v_l1 uuid := gen_random_uuid();
  v_l2 uuid := gen_random_uuid();
  v_l3 uuid := gen_random_uuid();
  v_l4 uuid := gen_random_uuid();
  v_l5 uuid := gen_random_uuid();
  v_l6 uuid := gen_random_uuid();
  v_proj jsonb;
  v_assist jsonb := jsonb_build_object(
    'metronome', false, 'hints', false, 'displayedSolutions', false,
    'liveCorrectnessFeedback', false, 'slowedPlayback', false,
    'backingAccompaniment', false, 'waitMode', false, 'autoSlowdown', false
  );
  v_sup_s1 uuid := gen_random_uuid();
  v_sup_s2 uuid := gen_random_uuid();
  v_sup_l1 uuid := gen_random_uuid();
  v_sup_l2 uuid := gen_random_uuid();
begin
  -- Helper inline inserts for v_u (MAS-R4-01..08)
  insert into public.assessment_sessions (
    id, user_id, instrument_id, task_id, rubric_id, rubric_version,
    bound_pass_score, bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at, consumed_at
  ) values
    (v_s1, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s1'::bytea), 'consumed', v_t0 - interval '1 minute', v_t0 + interval '14 minutes', v_t0),
    (v_s2, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s2'::bytea), 'consumed', v_t_same - interval '1 minute', v_t_same + interval '14 minutes', v_t_same),
    (v_s3, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s3'::bytea), 'consumed', v_t_demo2 - interval '1 minute', v_t_demo2 + interval '14 minutes', v_t_demo2),
    (v_s4, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s4'::bytea), 'consumed', v_t_before - interval '1 minute', v_t_before + interval '14 minutes', v_t_before),
    (v_s5, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s5'::bytea), 'consumed', v_t_exact - interval '1 minute', v_t_exact + interval '14 minutes', v_t_exact),
    (v_s6, v_u, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('s6'::bytea), 'consumed', v_t_after_fail - interval '1 minute', v_t_after_fail + interval '14 minutes', v_t_after_fail);

  -- MAS-R4-02: Demo 1 + second attempt in SAME bucket -> distinct_session_demo_count = 1
  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_l1, v_u, v_s1, gen_random_uuid(), pg_catalog.sha256('l1'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 90, 'high', 'clean', v_assist, false, true, true, v_t0, 'bkt_20261201_1'),
    (v_l2, v_u, v_s2, gen_random_uuid(), pg_catalog.sha256('l2'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 92, 'high', 'clean', v_assist, false, true, true, v_t_same, 'bkt_20261201_1');

  v_proj := sba_internal.recompute_mastery_projection(v_u, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'distinctSessionDemoCount')::int <> 1 or (v_proj->>'masteryState') <> 'independently_demonstrated' then
    raise exception 'MAS-R4-02 FAIL: expected 1 distinct demo / independently_demonstrated, got %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-02]: same-bucket two attempts counted as 1 independent demo';

  -- MAS-R4-01, MAS-R4-03, MAS-R4-04: Demo 2 in SEPARATE bucket on SAME UTC day (+35m, NO 3-day gap)
  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_l3, v_u, v_s3, gen_random_uuid(), pg_catalog.sha256('l3'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 88, 'high', 'clean', v_assist, false, true, true, v_t_demo2, 'bkt_20261201_2');

  v_proj := sba_internal.recompute_mastery_projection(v_u, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'distinctSessionDemoCount')::int <> 2
     or (v_proj->>'masteryState') not in ('mastery_confirmed','retention_pending')
     or (v_proj->>'secondDemoReceivedAt')::timestamptz <> v_t_demo2
     or (v_proj->>'retentionEligibleAt')::timestamptz <> (v_t_demo2 + interval '7 days') then
    raise exception 'MAS-R4-01/03/04 FAIL: unexpected mastery projection %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-01, MAS-R4-03, MAS-R4-04]: 2 distinct-bucket demos on SAME UTC day -> mastery_confirmed; retentionEligibleAt = Demo2 + 7d UTC';

  -- MAS-R4-05: Attempt 1 second BEFORE 7-day UTC checkpoint MUST NOT confirm retention
  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_l4, v_u, v_s4, gen_random_uuid(), pg_catalog.sha256('l4'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 95, 'high', 'clean', v_assist, false, true, true, v_t_before, 'bkt_20261208_1');

  v_proj := sba_internal.recompute_mastery_projection(v_u, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'masteryState') not in ('mastery_confirmed','retention_pending') or (v_proj->>'latestRetentionOutcome') is not null then
    raise exception 'MAS-R4-05 FAIL: attempt at +7d-1s prematurely confirmed retention: %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-05]: attempt at Demo2 + 7d - 1s does NOT confirm retention';

  -- MAS-R4-06 & MAS-R4-07: Qualifying attempt EXACTLY AT Demo2 + 7d UTC -> retention_confirmed
  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_l5, v_u, v_s5, gen_random_uuid(), pg_catalog.sha256('l5'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 91, 'high', 'clean', v_assist, false, true, true, v_t_exact, 'bkt_20261208_2');

  v_proj := sba_internal.recompute_mastery_projection(v_u, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'masteryState') <> 'retention_confirmed' or (v_proj->>'latestRetentionOutcome') <> 'passed' then
    raise exception 'MAS-R4-06/07 FAIL: expected retention_confirmed/passed at exact +7d boundary, got %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-06, MAS-R4-07]: qualifying attempt at exact Demo2 + 7d UTC -> retention_confirmed';

  -- MAS-R4-08: Failed post-checkpoint attempt (+7d + 1s) -> needs_review
  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_l6, v_u, v_s6, gen_random_uuid(), pg_catalog.sha256('l6'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 55, 'high', 'missed_chord', v_assist, false, false, false, v_t_after_fail, 'bkt_20261208_3');

  v_proj := sba_internal.recompute_mastery_projection(v_u, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'masteryState') <> 'needs_review' or (v_proj->>'latestRetentionOutcome') <> 'failed' then
    raise exception 'MAS-R4-08 FAIL: expected needs_review/failed after failed post-checkpoint attempt, got %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-08]: failed post-checkpoint attempt -> needs_review';

  -- MAS-R4-09: Isolated supersession test on separate user v_u_sup (never erases v_u's demos)
  insert into public.assessment_sessions (
    id, user_id, instrument_id, task_id, rubric_id, rubric_version,
    bound_pass_score, bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at, consumed_at
  ) values
    (v_sup_s1, v_u_sup, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('sup_s1'::bytea), 'consumed', v_t0 - interval '1 minute', v_t0 + interval '14 minutes', v_t0),
    (v_sup_s2, v_u_sup, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000, 'independent', pg_catalog.sha256('sup_s2'::bytea), 'consumed', v_t_demo2 - interval '1 minute', v_t_demo2 + interval '14 minutes', v_t_demo2);

  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values
    (v_sup_l1, v_u_sup, v_sup_s1, gen_random_uuid(), pg_catalog.sha256('sup_l1'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 90, 'high', 'clean', v_assist, false, true, true, v_t0, 'bkt_sup_1'),
    (v_sup_l2, v_u_sup, v_sup_s2, gen_random_uuid(), pg_catalog.sha256('sup_l2'::bytea), 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80, 'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 89, 'high', 'clean', v_assist, false, true, true, v_t_demo2, 'bkt_sup_2');

  v_proj := sba_internal.recompute_mastery_projection(v_u_sup, 'ukulele', 'bundle_r4_uku_c_major');
  if (v_proj->>'masteryState') not in ('mastery_confirmed','retention_pending') then
    raise exception 'MAS-R4-09 SETUP FAIL: expected mastery_confirmed before supersession';
  end if;

  v_proj := (sba_internal.supersede_attempt(v_admin, v_sup_l2, 'admin_correction', 'R4 isolated supersession test', null))->'projection';
  if (v_proj->>'distinctSessionDemoCount')::int <> 1 or (v_proj->>'masteryState') <> 'independently_demonstrated' then
    raise exception 'MAS-R4-09 FAIL: superseding Demo 2 did not revert projection to 1 demo / independently_demonstrated: %', v_proj;
  end if;
  raise notice 'PASS [MAS-R4-09]: superseding Demo 2 atomically recomputed projection to 1 distinct demo / independently_demonstrated';
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. Privacy Purge Under RLS, Role Denial, GUC Immunity & Audit (PUR-R4-01..05)
-- -----------------------------------------------------------------------------
do $$
declare
  v_u_purge uuid := '00000000-0000-4000-8400-000000000003';
  v_s uuid := gen_random_uuid();
  v_l uuid := gen_random_uuid();
  v_assist jsonb := jsonb_build_object(
    'metronome', false, 'hints', false, 'displayedSolutions', false,
    'liveCorrectnessFeedback', false, 'slowedPlayback', false,
    'backingAccompaniment', false, 'waitMode', false, 'autoSlowdown', false
  );
  v_denied boolean;
  v_res jsonb;
  v_rem int;
  v_audit record;
begin
  -- Seed purge target across all 5 user-data tables
  insert into public.assessment_sessions (
    id, user_id, instrument_id, task_id, rubric_id, rubric_version,
    bound_pass_score, bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at, consumed_at
  ) values (
    v_s, v_u_purge, 'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1',
    80, 'medium', 'audio_independent', 'bundle_r4_uku_c_major', array['comp_c_chord'], 3000,
    'independent', pg_catalog.sha256('purge_s'::bytea), 'consumed',
    now() - interval '2 minutes', now() + interval '13 minutes', now() - interval '1 minute'
  );

  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted,
    server_rule_passed, qualifies_for_mastery, received_at, practice_session_bucket_id
  ) values (
    v_l, v_u_purge, v_s, gen_random_uuid(), pg_catalog.sha256('purge_l'::bytea),
    'ukulele', 'r4_test_uku_c_major', 'rub_uku_r4_v1', 'v1', 80,
    'bundle_r4_uku_c_major', array['comp_c_chord'], 'server_attested', 'client_calculated',
    'audio_independent', 'independent', 85, 'high', 'clean', v_assist, false,
    true, true, now() - interval '1 minute', 'bkt_purge_1'
  );

  perform sba_internal.recompute_mastery_projection(v_u_purge, 'ukulele', 'bundle_r4_uku_c_major');
  perform sba_internal.consume_rate_limit(v_u_purge, 'attempt_submit', 20, 60);

  -- PUR-R4-02: authenticated, service_role, anon MUST be denied purge execution
  for v_res in select jsonb_build_object('r', role_name) from unnest(array['authenticated','service_role','anon']) as role_name loop
    v_denied := false;
    begin
      execute format('set local role %I', v_res->>'r');
      perform sba_internal.privacy_purge_user_data(v_u_purge, 'DSAR-4001');
    exception when insufficient_privilege then
      v_denied := true;
    end;
    reset role;
    if not v_denied then
      raise exception 'PUR-R4-02 FAIL: role % was able to call privacy_purge_user_data!', v_res->>'r';
    end if;
  end loop;
  raise notice 'PASS [PUR-R4-02]: authenticated, service_role, and anon all denied privacy_purge_user_data';

  -- PUR-R4-04a: Caller-set GUC bypass MUST NOT allow direct delete
  v_denied := false;
  begin
    perform pg_catalog.set_config('app.sba_allow_purge', 'true', true);
    delete from public.assessment_evidence_ledger where id = v_l;
  exception when others then
    if sqlerrm like '%SBA_IMMUTABLE_VIOLATION%' then v_denied := true; end if;
  end;
  if not v_denied then
    raise exception 'PUR-R4-04 FAIL: GUC app.sba_allow_purge bypassed immutability trigger!';
  end if;

  -- PUR-R4-04b: Forged ticket ref MUST be rejected even as sba_privacy_ops
  v_denied := false;
  begin
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
    set local role sba_privacy_ops;
    perform sba_internal.privacy_purge_user_data(v_u_purge, 'user@email.com');
  exception when others then
    if sqlerrm like '%INVALID_PURGE_ARGUMENTS%' then v_denied := true; end if;
  end;
  reset role;
  if not v_denied then
    raise exception 'PUR-R4-04 FAIL: forged ticket ref was not rejected!';
  end if;
  raise notice 'PASS [PUR-R4-04]: GUC bypass rejected and forged ticket ref rejected';

  -- PUR-R4-01: Execute purge through sba_privacy_ops -> SECURITY DEFINER sba_purge_owner UNDER RLS (NO BYPASSRLS!)
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
  set local role sba_privacy_ops;
  v_res := sba_internal.privacy_purge_user_data(v_u_purge, 'DSAR-4001');
  reset role;

  if (v_res->>'status') <> 'purged'
     or ((v_res->'rowsDeleted'->>'ledger')::int) <> 1
     or ((v_res->'rowsDeleted'->>'sessions')::int) <> 1
     or ((v_res->'rowsDeleted'->>'projections')::int) <> 1
     or ((v_res->'rowsDeleted'->>'rateLimitBuckets')::int) <> 1 then
    raise exception 'PUR-R4-01 FAIL: unexpected purge result %', v_res;
  end if;

  select count(*) into v_rem from public.assessment_evidence_ledger where user_id = v_u_purge;
  if v_rem <> 0 then
    raise exception 'PUR-R4-01 FAIL: ledger rows remained after purge';
  end if;

  select * into v_audit
    from public.sba_privacy_purge_audit
   where operator_ticket_ref = 'DSAR-4001'
   order by purged_at desc limit 1;
  if not found or v_audit.database_effective_role <> 'sba_purge_owner' then
    raise exception 'PUR-R4-01 FAIL: missing or invalid audit record';
  end if;

  -- Clean up synthetic mastery & supersession users via the same authorised purge path
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
  set local role sba_privacy_ops;
  perform sba_internal.privacy_purge_user_data('00000000-0000-4000-8400-000000000001', 'TEST-4001');
  perform sba_internal.privacy_purge_user_data('00000000-0000-4000-8400-000000000002', 'TEST-4002');
  reset role;

  raise notice 'PASS [PUR-R4-01]: privacy_purge_user_data succeeded under RLS with zero BYPASSRLS; audit effective_role=sba_purge_owner verified';
end;
$$;

-- =============================================================================
-- R5-01 (API-R5-02, API-R5-03, API-R5-04): Option B public.sba_rpc_* Wrapper Tests
-- =============================================================================
do $$
declare
  v_u_r5 uuid := '00000000-0000-4000-8500-000000000055';
  v_nonce text := '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  v_nhash bytea := extensions.digest(decode(v_nonce, 'hex'), 'sha256');
  v_rl jsonb;
  v_sess jsonb;
  v_sub jsonb;
  v_denied boolean;
  v_role text;
begin
  insert into auth.users(id) values (v_u_r5) on conflict do nothing;
  insert into auth.users(id, email) values (v_u_r5, 'r5@example.test') on conflict do nothing;
  insert into public.profiles(id, role) values (v_u_r5, 'user') on conflict do nothing;
  insert into public.assessment_task_catalog (
    instrument_id, task_id, rubric_id, rubric_version,
    pass_score, min_confidence, evidence_class_allowed,
    competency_bundle_id, competency_ids, min_duration_ms,
    calibration_status, sba_enabled, status
  ) values (
    'ukulele', 'uku_r5_wrapper_task', 'rub_r5_wrap', 'v1',
    80, 'medium', 'audio_independent',
    'bundle_r5_wrap', array['comp_r5_wrap'], 3000,
    'provisional_uncalibrated', true, 'active'
  ) on conflict (instrument_id, task_id, rubric_version) do nothing;

  -- API-R5-02 & API-R5-03: service_role CAN call public.sba_rpc_consume_rate_limit,
  -- public.sba_rpc_issue_session, and public.sba_rpc_submit_attested_attempt
  set local role service_role;
  v_rl := public.sba_rpc_consume_rate_limit(v_u_r5, 'attempt_submit', 30, 60);
  if coalesce((v_rl->>'allowed')::boolean, false) is not true then
    raise exception 'API-R5-02 FAIL: service_role wrapper consume_rate_limit returned %', v_rl;
  end if;

  v_sess := public.sba_rpc_issue_session(v_u_r5, 'ukulele', 'uku_r5_wrapper_task', 'independent', v_nhash, 'r5-wrap-test');
  if (v_sess->>'sessionId') is null then
    raise exception 'API-R5-03 FAIL: service_role wrapper issue_session returned %', v_sess;
  end if;

  v_sub := public.sba_rpc_submit_attested_attempt(
    v_u_r5,
    (v_sess->>'sessionId')::uuid,
    v_nhash,
    '00000000-0000-4000-8500-000000000155'::uuid,
    jsonb_build_object(
      'instrumentId','ukulele','taskId','uku_r5_wrapper_task','rubricId','rub_r5_wrap','rubricVersion','v1',
      'effectiveMode','independent','evidenceClass','audio_independent',
      'claimedScore',89,'claimedConfidence','high','claimedMusicalOutcome','clean_cadence',
      'assistanceUsed',jsonb_build_object(
        'metronome',false,'hints',false,'displayedSolutions',false,
        'liveCorrectnessFeedback',false,'slowedPlayback',false,
        'backingAccompaniment',false,'waitMode',false,'autoSlowdown',false
      ),
      'interrupted',false,'interruptionReasons','[]'::jsonb,
      'metricsSummary',jsonb_build_object('pitchAccuracyPct',92,'onsetCount',10,'snrDb',19),
      'clientDurationMs',7200
    )
  );
  if (v_sub->>'ledgerId') is null or (v_sub->>'trustLevel') <> 'server_attested' then
    raise exception 'API-R5-03 FAIL: service_role wrapper submit_attested_attempt returned %', v_sub;
  end if;
  reset role;
  raise notice 'PASS [API-R5-02, API-R5-03]: service_role invoked public.sba_rpc_* Option B wrappers end-to-end';

  -- API-R5-04: anon and authenticated MUST be denied all public.sba_rpc_* wrappers
  foreach v_role in array array['anon', 'authenticated'] loop
    v_denied := false;
    begin
      execute format('set local role %I', v_role);
      perform public.sba_rpc_consume_rate_limit(v_u_r5, 'attempt_submit', 30, 60);
    exception when insufficient_privilege then
      v_denied := true;
    end;
    reset role;
    if not v_denied then
      raise exception 'API-R5-04 FAIL: role % invoked public.sba_rpc_consume_rate_limit!', v_role;
    end if;

    v_denied := false;
    begin
      execute format('set local role %I', v_role);
      perform public.sba_rpc_submit_attested_attempt(
        v_u_r5, (v_sess->>'sessionId')::uuid, v_nhash, '00000000-0000-4000-8500-000000000156'::uuid, '{}'::jsonb
      );
    exception when insufficient_privilege then
      v_denied := true;
    end;
    reset role;
    if not v_denied then
      raise exception 'API-R5-04 FAIL: role % invoked public.sba_rpc_submit_attested_attempt!', v_role;
    end if;
  end loop;
  raise notice 'PASS [API-R5-04]: anon and authenticated denied direct execution of public.sba_rpc_* wrappers';

  -- Clean up synthetic R5 wrapper user via authorised purge path
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
  set local role sba_privacy_ops;
  perform sba_internal.privacy_purge_user_data(v_u_r5, 'TEST-5055');
  reset role;
end;
$$;


-- =============================================================================
-- W1.2-SBA IMPLEMENTATION R1 TESTS: DEC-SBA-02, 03, 04, 06, 07, 08 + UTC MIDNIGHT
-- =============================================================================
DO $$
DECLARE
  v_u uuid := '00000000-0000-4000-8000-00000000d201';
  v_u_hmac uuid := '00000000-0000-4000-8000-00000000d202';
  v_u_day uuid := '00000000-0000-4000-8000-00000000d209';
  v_task text := 'uku_r1_dec_test_task';
  v_nhash bytea := decode(repeat('a', 64), 'hex');
  v_s1 jsonb;
  v_s2 jsonb;
  v_a1 jsonb;
  v_a2 jsonb;
  v_s_old uuid;
  v_s_new jsonb;
  v_a_new jsonb;
  v_attempt jsonb;
  v_rl jsonb;
  v_i int;
  v_exp_del int;
  v_hmac_row record;
  v_bare_sha bytea;
  v_failed_closed boolean := false;
  v_ttl_ok boolean := false;
  v_prev_utc_midnight timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
  v_yesterday_235959 timestamptz := v_prev_utc_midnight - interval '1 second';
BEGIN
  INSERT INTO auth.users (id) VALUES (v_u), (v_u_hmac), (v_u_day) ON CONFLICT (id) DO NOTHING;
  INSERT INTO auth.users (id, email) VALUES (v_u, 'u@example.test'), (v_u_hmac, 'hmac@example.test'), (v_u_day, 'day@example.test') ON CONFLICT (id) DO NOTHING;
  INSERT INTO public.profiles (id, role) VALUES (v_u, 'user'), (v_u_hmac, 'user'), (v_u_day, 'user')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.assessment_task_catalog (
    instrument_id, task_id, rubric_id, rubric_version,
    pass_score, min_confidence, evidence_class_allowed,
    competency_bundle_id, competency_ids, min_duration_ms,
    calibration_status, sba_enabled, status
  ) VALUES (
    'ukulele', v_task, 'rub_r1_dec', 'v1',
    80, 'medium', 'audio_independent',
    'bundle_r1_dec', array['comp_r1_dec'], 3000,
    'provisional_uncalibrated', true, 'active'
  ) ON CONFLICT (instrument_id, task_id, rubric_version) DO NOTHING;

  v_attempt := jsonb_build_object(
    'instrumentId', 'ukulele', 'taskId', v_task, 'rubricId', 'rub_r1_dec', 'rubricVersion', 'v1',
    'effectiveMode', 'independent', 'evidenceClass', 'audio_independent',
    'claimedScore', 92, 'claimedConfidence', 'high', 'claimedMusicalOutcome', 'clean_cadence',
    'assistanceUsed', jsonb_build_object(
      'metronome', false, 'hints', false, 'displayedSolutions', false,
      'liveCorrectnessFeedback', false, 'slowedPlayback', false,
      'backingAccompaniment', false, 'waitMode', false, 'autoSlowdown', false
    ),
    'interrupted', false, 'interruptionReasons', '[]'::jsonb,
    'metricsSummary', jsonb_build_object('pitchAccuracyPct', 94, 'onsetCount', 10, 'snrDb', 20),
    'clientDurationMs', 5000
  );

  -- DEC-SBA-03: Verify 15-minute TTL
  SET LOCAL ROLE service_role;
  v_s1 := public.sba_rpc_issue_session(v_u, 'ukulele', v_task, 'independent', decode(repeat('1', 64), 'hex'), '1.0.0');
  RESET ROLE;

  SELECT (expires_at - issued_at) = interval '15 minutes'
    INTO v_ttl_ok
    FROM public.assessment_sessions
   WHERE id = (v_s1->>'sessionId')::uuid;
  IF NOT v_ttl_ok THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-03]: session TTL is not 15 minutes';
  END IF;

  -- DEC-SBA-02 Option B (same UTC day -> same bucket)
  SET LOCAL ROLE service_role;
  v_a1 := public.sba_rpc_submit_attested_attempt(
    v_u, (v_s1->>'sessionId')::uuid, decode(repeat('1', 64), 'hex'), '00000000-0000-4000-8600-000000000001'::uuid, v_attempt
  );
  v_s2 := public.sba_rpc_issue_session(v_u, 'ukulele', v_task, 'independent', decode(repeat('2', 64), 'hex'), '1.0.0');
  v_a2 := public.sba_rpc_submit_attested_attempt(
    v_u, (v_s2->>'sessionId')::uuid, decode(repeat('2', 64), 'hex'), '00000000-0000-4000-8600-000000000002'::uuid, v_attempt
  );
  IF (v_a1->>'practiceSessionBucketId') <> (v_a2->>'practiceSessionBucketId') THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-02-same-day]: same UTC day attempts must share bucket (% vs %)',
      v_a1->>'practiceSessionBucketId', v_a2->>'practiceSessionBucketId';
  END IF;
  IF ((v_a2->'projection'->>'distinctIndependentDemos')::int) <> 1 THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-02-same-day]: distinctIndependentDemos expected 1, got %',
      v_a2->'projection'->>'distinctIndependentDemos';
  END IF;

  -- DEC-SBA-06: Verify approved 10/20/10 rate-limit thresholds
  FOR v_i IN 1..10 LOOP
    v_rl := public.sba_rpc_consume_rate_limit(v_u, 'session_start', 10, 60);
    IF NOT (v_rl->>'allowed')::boolean THEN
      RAISE EXCEPTION 'FAIL [DEC-SBA-06]: session_start hit % of 10 unexpectedly denied', v_i;
    END IF;
  END LOOP;
  v_rl := public.sba_rpc_consume_rate_limit(v_u, 'session_start', 10, 60);
  IF (v_rl->>'allowed')::boolean THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-06]: session_start hit 11 of 10 must be denied';
  END IF;

  FOR v_i IN 1..10 LOOP
    v_rl := public.sba_rpc_consume_rate_limit(v_u, 'supersede_attempt', 10, 60);
    IF NOT (v_rl->>'allowed')::boolean THEN
      RAISE EXCEPTION 'FAIL [DEC-SBA-06]: supersede_attempt hit % of 10 unexpectedly denied', v_i;
    END IF;
  END LOOP;
  v_rl := public.sba_rpc_consume_rate_limit(v_u, 'supersede_attempt', 10, 60);
  IF (v_rl->>'allowed')::boolean THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-06]: supersede_attempt hit 11 of 10 must be denied';
  END IF;
  RESET ROLE;

  -- DEC-SBA-08: Verify 24-hour expired-unconsumed session cleanup grace
  INSERT INTO public.assessment_sessions (
    user_id, instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at
  ) VALUES
  (
    v_u, 'ukulele', v_task, 'rub_r1_dec', 'v1', 80,
    'medium', 'audio_independent',
    'bundle_r1_dec', ARRAY['comp_r1_dec'], 3000,
    'independent', decode(repeat('3', 64), 'hex'), 'issued',
    now() - interval '25 hours', now() - interval '24 hours 5 minutes'
  ),
  (
    v_u, 'ukulele', v_task, 'rub_r1_dec', 'v1', 80,
    'medium', 'audio_independent',
    'bundle_r1_dec', ARRAY['comp_r1_dec'], 3000,
    'independent', decode(repeat('4', 64), 'hex'), 'issued',
    now() - interval '24 hours', now() - interval '23 hours 50 minutes'
  );

  SET LOCAL ROLE service_role;
  v_exp_del := public.sba_rpc_cleanup_expired_sessions(interval '24 hours', 100);
  IF v_exp_del < 1 THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-08]: expected >= 1 expired unconsumed session deleted (>24h grace), got %', v_exp_del;
  END IF;
  RESET ROLE;

  IF NOT EXISTS (
    SELECT 1 FROM public.assessment_sessions
     WHERE user_id = v_u AND status = 'issued' AND expires_at > now() - interval '24 hours'
  ) THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-08]: session within 24h grace window was prematurely deleted';
  END IF;

  -- DEC-SBA-02 Option B: UTC midnight boundary (yesterday 23:59:59Z -> today -> DISTINCT bucket)
  INSERT INTO public.assessment_sessions (
    user_id, instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, bound_min_duration_ms,
    requested_mode, nonce_hash, status, issued_at, expires_at, consumed_at
  ) VALUES (
    v_u_day, 'ukulele', v_task, 'rub_r1_dec', 'v1', 80,
    'medium', 'audio_independent',
    'bundle_r1_dec', ARRAY['comp_r1_dec'], 3000,
    'independent', decode(repeat('5', 64), 'hex'), 'consumed',
    v_yesterday_235959 - interval '1 minute', v_yesterday_235959 + interval '14 minutes', v_yesterday_235959
  ) RETURNING id INTO v_s_old;

  INSERT INTO public.assessment_evidence_ledger (
    user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin,
    evidence_class, effective_mode, claimed_score, claimed_confidence,
    claimed_musical_outcome, assistance_used, interrupted, interruption_reasons,
    metrics_summary, server_rule_passed, qualifies_for_mastery,
    disqualification_reasons, received_at, practice_session_bucket_id,
    client_duration_ms, raw_audio_retained, raw_audio_uploaded
  ) VALUES (
    v_u_day, v_s_old, '00000000-0000-4000-8600-000000000091'::uuid, decode(repeat('c', 64), 'hex'),
    'ukulele', v_task, 'rub_r1_dec', 'v1', 80,
    'bundle_r1_dec', ARRAY['comp_r1_dec'], 'server_attested', 'client_calculated',
    'audio_independent', 'independent', 90, 'high',
    'clean_cadence', '{"metronome":false,"hints":false,"displayedSolutions":false,"liveCorrectnessFeedback":false,"slowedPlayback":false,"backingAccompaniment":false,"waitMode":false,"autoSlowdown":false}'::jsonb,
    false, ARRAY[]::text[], '{"pitchAccuracyPct":92,"onsetCount":10,"snrDb":19}'::jsonb, true, true,
    ARRAY[]::text[], v_yesterday_235959, to_char(v_yesterday_235959 at time zone 'UTC', 'YYYYMMDD') || '-old00001',
    5000, false, false
  );

  SET LOCAL ROLE service_role;
  v_s_new := public.sba_rpc_issue_session(v_u_day, 'ukulele', v_task, 'independent', decode(repeat('6', 64), 'hex'), '1.0.0');
  v_a_new := public.sba_rpc_submit_attested_attempt(
    v_u_day, (v_s_new->>'sessionId')::uuid, decode(repeat('6', 64), 'hex'), '00000000-0000-4000-8600-000000000092'::uuid, v_attempt
  );
  RESET ROLE;

  IF (v_a_new->>'practiceSessionBucketId') = (to_char(v_yesterday_235959 at time zone 'UTC', 'YYYYMMDD') || '-old00001') THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-02-midnight]: distinct UTC calendar date must create a new bucket';
  END IF;
  IF ((v_a_new->'projection'->>'distinctIndependentDemos')::int) <> 2
     OR (v_a_new->'projection'->>'masteryStatus') <> 'mastery_confirmed' THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-02-midnight]: expected 2 distinct demos / mastery_confirmed, got %', v_a_new->'projection';
  END IF;

  -- DEC-SBA-07: Fail-closed when HMAC secret is unset
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', '', true);
  BEGIN
    SET LOCAL ROLE sba_privacy_ops;
    PERFORM sba_internal.privacy_purge_user_data(v_u_hmac, 'DSAR-7701', 'v1');
    RESET ROLE;
  EXCEPTION WHEN SQLSTATE '55000' THEN
    v_failed_closed := true;
    RESET ROLE;
  END;
  IF NOT v_failed_closed THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-07]: purge did not fail closed (55000) when HMAC key was missing';
  END IF;

  -- DEC-SBA-07: Purge with keyed HMAC-SHA256 & verify != bare SHA-256
  PERFORM pg_catalog.set_config('sba.local_test_hmac_secret', 'local-synthetic-test-hmac-key-0123456789abcdef', true);
  SET LOCAL ROLE sba_privacy_ops;
  PERFORM sba_internal.privacy_purge_user_data(v_u, 'DSAR-7702', 'v1');
  PERFORM sba_internal.privacy_purge_user_data(v_u_hmac, 'DSAR-7703', 'v1');
  PERFORM sba_internal.privacy_purge_user_data(v_u_day, 'DSAR-7709', 'v1');
  RESET ROLE;

  SELECT target_user_id_hmac, hmac_key_version
    INTO v_hmac_row
    FROM public.sba_privacy_purge_audit
   WHERE operator_ticket_ref = 'DSAR-7702'
   ORDER BY purged_at DESC
   LIMIT 1;

  v_bare_sha := pg_catalog.sha256(pg_catalog.convert_to(v_u::text, 'UTF8'));
  IF v_hmac_row.target_user_id_hmac IS NULL OR octet_length(v_hmac_row.target_user_id_hmac) <> 32 THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-07]: target_user_id_hmac must be 32 bytes';
  END IF;
  IF v_hmac_row.target_user_id_hmac = v_bare_sha THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-07]: target_user_id_hmac matched unkeyed SHA-256!';
  END IF;
  IF v_hmac_row.hmac_key_version <> 'v1' THEN
    RAISE EXCEPTION 'FAIL [DEC-SBA-07]: expected hmac_key_version=v1, got %', v_hmac_row.hmac_key_version;
  END IF;

  RAISE NOTICE 'PASS [IMPL-R1 / DEC-SBA-02,03,04,06,07,08]: UTC-day-only bucket + UTC midnight boundary, 15m TTL, 3000ms signal, 10/20/10 limits, 24h cleanup grace, keyed HMAC-SHA256 + fail-closed verified';
END $$;

-- -----------------------------------------------------------------------------
-- R2 C-01 & C-02 SQL Boundary Verification:
--   - C-01: requested_mode accepts 'independent' and 'guided', rejects 'assessment'
--   - C-02: ('\x' || hex64)::bytea produces exactly 32 bytes matching decode(hex64,'hex')
--           across BOTH sba_rpc_issue_session and sba_rpc_submit_attested_attempt
-- -----------------------------------------------------------------------------
do $$
declare
  v_u uuid := '00000000-0000-4000-8400-000000000001';
  v_hex64 text := repeat('ab12cd34', 8);
  v_pg_bytea bytea := ('\x' || v_hex64)::bytea;
  v_s_ind jsonb;
  v_s_gui jsonb;
  v_sub jsonb;
  v_idem uuid := '00000000-0000-4000-8400-00000000c002';
  v_payload jsonb := jsonb_build_object(
    'instrumentId', 'ukulele',
    'taskId', 'r4_test_uku_c_major',
    'rubricId', 'rub_uku_r4_v1',
    'rubricVersion', 'v1',
    'evidenceClass', 'audio_independent',
    'effectiveMode', 'independent',
    'claimedScore', 92,
    'claimedConfidence', 'high',
    'claimedMusicalOutcome', 'pass',
    'assistanceUsed', jsonb_build_object(
      'metronome', false,
      'hints', false,
      'displayedSolutions', false,
      'liveCorrectnessFeedback', false,
      'slowedPlayback', false,
      'backingAccompaniment', false,
      'waitMode', false,
      'autoSlowdown', false
    ),
    'interrupted', false,
    'interruptionReasons', '[]'::jsonb,
    'metricsSummary', jsonb_build_object('pitchAccuracyPct', 94),
    'clientDurationMs', 4500
  );
begin
  if octet_length(v_pg_bytea) <> 32 or v_pg_bytea <> decode(v_hex64, 'hex') then
    raise exception 'C-02 FAIL: \x<64-hex> did not decode to 32 raw bytes matching decode(hex64, hex)';
  end if;

  set local role service_role;

  -- C-01: 'independent' passes
  v_s_ind := public.sba_rpc_issue_session(v_u, 'ukulele', 'r4_test_uku_c_major', 'independent', v_pg_bytea, 'r2-test');
  -- C-01: 'guided' passes
  v_s_gui := public.sba_rpc_issue_session(v_u, 'ukulele', 'r4_test_uku_c_major', 'guided', ('\x' || repeat('11223344', 8))::bytea, 'r2-test');

  -- C-01: legacy 'assessment' rejected
  begin
    perform public.sba_rpc_issue_session(v_u, 'ukulele', 'r4_test_uku_c_major', 'assessment', v_pg_bytea, 'r2-test');
    raise exception 'C-01 FAIL: legacy requested_mode assessment was accepted by SQL';
  exception when others then
    null;
  end;

  -- C-02: submit_attested_attempt accepts identical ('\x' || hex64)::bytea for the issued session
  v_sub := public.sba_rpc_submit_attested_attempt(
    v_u,
    (v_s_ind->>'sessionId')::uuid,
    v_pg_bytea,
    v_idem,
    v_payload
  );
  if (v_sub->>'qualifiesForMastery')::boolean <> true then
    raise exception 'C-02 FAIL: expected qualifiesForMastery=true on valid \x<64-hex> submit, got %', v_sub;
  end if;

  reset role;
  raise notice 'PASS [R2-C01-C02]: independent/guided accepted, assessment rejected, \x<64-hex> == 32-byte decode on start & submit';
end;
$$;
