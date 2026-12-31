-- =============================================================================
-- QCoach Studio — W1.2-SBA Consumer Self-Service Account Deletion SQL Suite (R8-02)
-- File: supabase/tests/w1_2_sba_consumer_self_service_deletion_tests.sql
--
-- Executable PostgreSQL assertion suite (fails non-zero with ON_ERROR_STOP=1)
-- verifying all 11 R8-02 SQL invariants against MIG-01..MIG-08:
--   1. Two distinct identities (User A & User B) seeded across the full MIG-08
--      user-linked table inventory (SBA + M0/M2/M5/M6.1/M6.4 + auth sessions).
--   2. User A deleted across all applicable tables (including profiles).
--   3. User B completely untouched across every seeded table.
--   4. Auth sessions/refresh tokens revoked + account access block enforced.
--   5. FK-safe deletion order for SBA sessions/ledger/supersessions/projections.
--   6. Community & governance actor unlinking (SET NULL, rows preserved).
--   7. Idempotency replay (pending + completed) & cross-account key rejection.
--   8. Partial-failure reconciliation (retryable -> lookup -> complete -> receipt).
--   9. Consumer `account_delete` rate limiting (5/min allowed, 6th denied).
--  10. Audit minimisation: zero email/token/receipt/raw UUID in transition/audit text.
--  11. Least-privilege denial (PUBLIC/anon/authenticated) on purge RPCs & RLS enabled.
-- =============================================================================

\set ON_ERROR_STOP on

do $$
declare
  v_user_a uuid := 'a1111111-1111-4111-8111-111111111111';
  v_user_b uuid := 'b2222222-2222-4222-8222-222222222222';
  v_user_c uuid := 'c3333333-3333-4333-8333-333333333333';
  v_idem_a uuid := 'd4444444-4444-4444-8444-444444444444';
  v_idem_a2 uuid := 'e5555555-5555-4555-8555-555555555555';
  v_now timestamptz := now();
  v_plan_id text;
  v_task_id text;
  v_exp_key text := 'r8-consumer-del-exp';
  v_sess_a uuid := gen_random_uuid();
  v_sess_a2 uuid := gen_random_uuid();
  v_sess_b uuid := gen_random_uuid();
  v_ledger_a1 uuid := gen_random_uuid();
  v_ledger_a2 uuid := gen_random_uuid();
  v_ledger_b1 uuid := gen_random_uuid();
  v_sub_a_id uuid;
  v_sub_b_id uuid;
  v_gov_a_id uuid;
  v_gov_b_id uuid;
  v_purge_res jsonb;
  v_replay_res jsonb;
  v_retry_res jsonb;
  v_lookup_res jsonb;
  v_comp_res jsonb;
  v_receipt_res jsonb;
  v_rl_res jsonb;
  v_req_id uuid;
  v_receipt text;
  v_cnt integer;
  v_caught boolean;
  v_assertions integer := 0;
  v_tbl text;
  v_fn text;
  v_role text;
begin
  -- =========================================================================
  -- 0. Ensure reference catalog rows exist for FK-linked tables
  -- =========================================================================
  select id into v_plan_id from public.subscription_plans limit 1;
  if v_plan_id is null then
    v_plan_id := 'r8_test_free';
    insert into public.subscription_plans (id, name, tier)
    values (v_plan_id, 'R8 Test Plan', 'free')
    on conflict (id) do nothing;
  end if;

  select task_id into v_task_id from public.assessment_task_catalog where instrument_id = 'ukulele' limit 1;
  if v_task_id is null then
    v_task_id := 'uku_r8_test_task';
    insert into public.assessment_task_catalog (
      task_id, instrument_id, rubric_id, rubric_version, pass_score, min_confidence,
      evidence_class_allowed, competency_bundle_id, competency_ids, is_active
    ) values (
      v_task_id, 'ukulele', 'rubric_r8', '1.0', 75, 'medium', 'audio_independent',
      'bundle_uku_r8', array['comp_uku_1'], true
    ) on conflict (task_id) do nothing;
  end if;

  insert into public.experiment_definitions (
    experiment_key, layer, version, status, variants
  ) values (
    v_exp_key, 'onboarding_flow', 1, 'active', '["control","treatment"]'::jsonb
  ) on conflict do nothing;

  -- =========================================================================
  -- 1. Seed User A (target for deletion) and User B (control — MUST survive)
  -- =========================================================================
  insert into auth.users (id, email, last_sign_in_at) values
    (v_user_a, 'consumer-a-r8@example.test', v_now - interval '20 seconds'),
    (v_user_b, 'consumer-b-r8@example.test', v_now - interval '20 seconds'),
    (v_user_c, 'consumer-c-r8@example.test', v_now - interval '20 seconds')
  on conflict (id) do update set email = excluded.email, last_sign_in_at = excluded.last_sign_in_at;

  insert into auth.sessions (user_id) values (v_user_a), (v_user_a), (v_user_b);
  insert into auth.refresh_tokens (user_id, revoked) values
    (v_user_a::text, false),
    (v_user_b::text, false);

  insert into public.profiles (id, role, display_name) values
    (v_user_a, 'user', 'Consumer User A'),
    (v_user_b, 'user', 'Consumer User B'),
    (v_user_c, 'user', 'Consumer User C')
  on conflict (id) do update set display_name = excluded.display_name;

  -- M0/M2 tables
  insert into public.song_progress (user_id, song_norm_key, best_listen_score) values
    (v_user_a, 'ukulele::r8-song-a', 88),
    (v_user_b, 'ukulele::r8-song-b', 91)
  on conflict do nothing;

  insert into public.drill_scorecards (user_id, drill_id) values
    (v_user_a, 'drill-r8-a'),
    (v_user_b, 'drill-r8-b');

  insert into public.practice_events (user_id, event_type) values
    (v_user_a, 'session_completed'),
    (v_user_b, 'session_completed');

  insert into public.instrument_learning_states (user_id, instrument, learning_state) values
    (v_user_a, 'ukulele', '{"tier":"foundation"}'::jsonb),
    (v_user_b, 'ukulele', '{"tier":"foundation"}'::jsonb)
  on conflict do nothing;

  insert into public.guest_progress_migrations (user_id, migration_id) values
    (v_user_a, 'mig-r8-a'),
    (v_user_b, 'mig-r8-b')
  on conflict do nothing;

  insert into public.user_subscriptions (user_id, plan_id) values
    (v_user_a, v_plan_id),
    (v_user_b, v_plan_id)
  on conflict do nothing;

  -- M5 achievement tables
  insert into public.account_achievement_preferences (user_id, iana_timezone) values
    (v_user_a, 'UTC'),
    (v_user_b, 'UTC')
  on conflict (user_id) do nothing;

  insert into public.achievement_event_inbox (
    user_id, client_event_id, instrument, event_type, source_ref, local_date, client_occurred_at, payload_hash
  ) values
    (v_user_a, 'evt-a-1', 'ukulele', 'drill_complete', 'drill-r8-a', current_date, v_now, repeat('a', 64)),
    (v_user_b, 'evt-b-1', 'ukulele', 'drill_complete', 'drill-r8-b', current_date, v_now, repeat('b', 64))
  on conflict do nothing;

  insert into public.achievement_ledger (
    user_id, scope_key, achievement_id, definition_version, family, trust_class
  ) values
    (v_user_a, 'ukulele', 'ach_first_chord', '1.0.0', 'musical_milestone', 'server_verified'),
    (v_user_b, 'ukulele', 'ach_first_chord', '1.0.0', 'musical_milestone', 'server_verified')
  on conflict do nothing;

  insert into public.achievement_day_facts (user_id, local_date) values
    (v_user_a, current_date),
    (v_user_b, current_date)
  on conflict do nothing;

  insert into public.achievement_guest_imports (user_id, import_id) values
    (v_user_a, 'imp-r8-a'),
    (v_user_b, 'imp-r8-b')
  on conflict do nothing;

  insert into public.achievement_guest_import_batches (user_id, import_id, batch_index, batch_total) values
    (v_user_a, 'imp-r8-a', 1, 1),
    (v_user_b, 'imp-r8-b', 1, 1)
  on conflict do nothing;

  -- M6.1 & M6.4 analytics/experiment tables
  insert into public.account_analytics_preferences (user_id, analytics_consent) values
    (v_user_a, true),
    (v_user_b, true)
  on conflict (user_id) do nothing;

  insert into public.analytics_events (
    user_id, client_event_id, event_name, session_id, app_surface, client_occurred_at
  ) values
    (v_user_a, 'ae-r8-a', 'practice.session_started', 'sess-a-01', 'stage', v_now),
    (v_user_b, 'ae-r8-b', 'practice.session_started', 'sess-b-01', 'stage', v_now)
  on conflict do nothing;

  insert into public.experiment_assignments (
    user_id, experiment_key, layer, experiment_version, variant_key, assignment_hash
  ) values
    (v_user_a, v_exp_key, 'onboarding_flow', 1, 'control', repeat('1', 64)),
    (v_user_b, v_exp_key, 'onboarding_flow', 1, 'treatment', repeat('2', 64))
  on conflict do nothing;

  -- Community & governance unlink tables (SET NULL on deletion, row preserved)
  insert into public.community_song_submissions (title, submitted_by)
  values ('R8 Community Song A', v_user_a) returning id into v_sub_a_id;
  insert into public.community_song_submissions (title, submitted_by)
  values ('R8 Community Song B', v_user_b) returning id into v_sub_b_id;

  insert into public.analytics_governance_audit_log (action, target, actor_user_id)
  values ('r8_test_action_a', 'analytics_policy', v_user_a) returning id into v_gov_a_id;
  insert into public.analytics_governance_audit_log (action, target, actor_user_id)
  values ('r8_test_action_b', 'analytics_policy', v_user_b) returning id into v_gov_b_id;

  -- W1.2-SBA tables with strict FK / RESTRICT chain (sessions -> ledger -> supersessions + projections)
  insert into public.assessment_sessions (
    id, user_id, instrument_id, task_id, rubric_id, rubric_version,
    bound_pass_score, bound_min_confidence, bound_evidence_class_allowed,
    bound_competency_bundle_id, bound_competency_ids, requested_mode,
    nonce_hash, expires_at
  ) values
    (v_sess_a, v_user_a, 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'medium', 'audio_independent', 'bundle_uku_r8', array['comp_uku_1'], 'independent', decode(repeat('aa', 32), 'hex'), v_now + interval '10 minutes'),
    (v_sess_a2, v_user_a, 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'medium', 'audio_independent', 'bundle_uku_r8', array['comp_uku_1'], 'independent', decode(repeat('ab', 32), 'hex'), v_now + interval '10 minutes'),
    (v_sess_b, v_user_b, 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'medium', 'audio_independent', 'bundle_uku_r8', array['comp_uku_1'], 'independent', decode(repeat('bb', 32), 'hex'), v_now + interval '10 minutes');

  insert into public.assessment_evidence_ledger (
    id, user_id, session_id, idempotency_key, payload_sha256,
    instrument_id, task_id, rubric_id, rubric_version, bound_pass_score,
    competency_bundle_id, competency_ids, trust_level, score_origin, evidence_class,
    effective_mode, claimed_score, claimed_confidence, claimed_musical_outcome,
    assistance_used, interrupted, server_rule_passed, qualifies_for_mastery, practice_session_bucket_id
  ) values
    (v_ledger_a1, v_user_a, v_sess_a, gen_random_uuid(), decode(repeat('11', 32), 'hex'), 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'bundle_uku_r8', array['comp_uku_1'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 82, 'high', 'pass', '{}'::jsonb, false, true, true, 'bucket-a-1'),
    (v_ledger_a2, v_user_a, v_sess_a2, gen_random_uuid(), decode(repeat('12', 32), 'hex'), 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'bundle_uku_r8', array['comp_uku_1'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 90, 'high', 'pass', '{}'::jsonb, false, true, true, 'bucket-a-2'),
    (v_ledger_b1, v_user_b, v_sess_b, gen_random_uuid(), decode(repeat('22', 32), 'hex'), 'ukulele', v_task_id, 'rubric_r8', '1.0', 75, 'bundle_uku_r8', array['comp_uku_1'], 'server_attested', 'client_calculated', 'audio_independent', 'independent', 85, 'high', 'pass', '{}'::jsonb, false, true, true, 'bucket-b-1');

  insert into public.assessment_evidence_supersessions (
    superseded_ledger_id, replacement_ledger_id, reason_code, actor_user_id
  ) values (
    v_ledger_a1, v_ledger_a2, 'duplicate_remediation', v_user_a
  );

  insert into public.assessment_mastery_projections (
    user_id, instrument_id, competency_bundle_id, mastery_state, highest_trust_level
  ) values
    (v_user_a, 'ukulele', 'bundle_uku_r8', 'mastery_confirmed', 'server_attested'),
    (v_user_b, 'ukulele', 'bundle_uku_r8', 'mastery_confirmed', 'server_attested')
  on conflict do nothing;

  insert into public.sba_rate_limit_buckets (user_id, action, window_start, hit_count) values
    (v_user_a, 'account_delete', date_trunc('minute', v_now), 1),
    (v_user_b, 'session_start', date_trunc('minute', v_now), 1)
  on conflict do nothing;

  -- =========================================================================
  -- 2. Invariant 11a: Least-privilege denial (PUBLIC, anon, authenticated)
  -- =========================================================================
  foreach v_fn in array array[
    'public.sba_rpc_execute_consumer_deletion_purge(uuid,uuid)',
    'public.sba_rpc_complete_consumer_deletion(uuid,uuid)',
    'public.sba_rpc_mark_consumer_deletion_retryable(uuid,uuid,text)',
    'public.sba_rpc_lookup_reconcilable_deletion(text,uuid)'
  ] loop
    foreach v_role in array array['public', 'anon', 'authenticated'] loop
      if has_function_privilege(v_role, v_fn, 'EXECUTE') then
        raise exception 'R8-02 FAIL [Privilege]: role % unexpectedly has EXECUTE on %', v_role, v_fn;
      end if;
      v_assertions := v_assertions + 1;
    end loop;
    if not has_function_privilege('service_role', v_fn, 'EXECUTE') then
      raise exception 'R8-02 FAIL [Privilege]: service_role missing EXECUTE on %', v_fn;
    end if;
    v_assertions := v_assertions + 1;
  end loop;

  -- Verify authenticated direct call is blocked with 42501
  v_caught := false;
  begin
    set local role authenticated;
    perform public.sba_rpc_execute_consumer_deletion_purge(v_user_a, v_idem_a);
  exception when sqlstate '42501' then
    v_caught := true;
  end;
  reset role;
  if not v_caught then
    raise exception 'R8-02 FAIL [Privilege]: authenticated role was able to call sba_rpc_execute_consumer_deletion_purge';
  end if;
  v_assertions := v_assertions + 1;
  raise notice 'PASS [Inv-11a]: Privilege denial verified for PUBLIC/anon/authenticated on all 4 consumer deletion RPCs';

  -- =========================================================================
  -- 3. Invariant 11b: RLS enabled on protected user tables
  -- =========================================================================
  foreach v_tbl in array array[
    'profiles', 'song_progress', 'drill_scorecards', 'practice_events',
    'instrument_learning_states', 'user_subscriptions', 'account_achievement_preferences',
    'achievement_ledger', 'account_analytics_preferences', 'analytics_events',
    'assessment_sessions', 'assessment_evidence_ledger', 'assessment_mastery_projections',
    'sba_account_deletion_requests', 'sba_account_access_blocks', 'sba_deletion_state_transitions'
  ] loop
    select count(*) into v_cnt
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = v_tbl and c.relrowsecurity = true;
    if v_cnt <> 1 then
      raise exception 'R8-02 FAIL [RLS]: RLS is NOT enabled on public.%', v_tbl;
    end if;
    v_assertions := v_assertions + 1;
  end loop;
  raise notice 'PASS [Inv-11b]: RLS enabled verified across 16 protected user and deletion tables';

  -- =========================================================================
  -- 4. Execute consumer self-service DB purge as service_role for User A
  -- =========================================================================
  set local role service_role;
  v_purge_res := public.sba_rpc_execute_consumer_deletion_purge(v_user_a, v_idem_a);
  reset role;

  v_req_id := (v_purge_res->>'requestId')::uuid;
  v_receipt := v_purge_res->>'receiptToken';

  if v_req_id is null or v_purge_res->>'status' <> 'identity_deletion_pending'
     or (v_purge_res->>'completed')::boolean <> false
     or (v_purge_res->>'accessBlocked')::boolean <> true
     or (v_purge_res->>'profileDeleted')::boolean <> true
     or length(coalesce(v_receipt, '')) <> 64 then
    raise exception 'R8-02 FAIL [Purge]: unexpected purge response: %', v_purge_res;
  end if;
  v_assertions := v_assertions + 6;
  raise notice 'PASS [Inv-5]: FK-safe consumer purge executed cleanly for User A (requestId=%)', v_req_id;

  -- =========================================================================
  -- 5. Invariants 2 & 3: User A deleted everywhere; User B untouched everywhere
  -- =========================================================================
  foreach v_tbl in array array[
    'song_progress', 'drill_scorecards', 'practice_events', 'instrument_learning_states',
    'guest_progress_migrations', 'user_subscriptions', 'account_achievement_preferences',
    'achievement_event_inbox', 'achievement_ledger', 'achievement_day_facts',
    'achievement_guest_imports', 'achievement_guest_import_batches',
    'account_analytics_preferences', 'analytics_events', 'experiment_assignments',
    'assessment_sessions', 'assessment_evidence_ledger', 'assessment_mastery_projections',
    'sba_rate_limit_buckets'
  ] loop
    execute format('select count(*) from public.%I where user_id = $1', v_tbl) into v_cnt using v_user_a;
    if v_cnt <> 0 then
      raise exception 'R8-02 FAIL [UserA-Delete]: % rows remain for User A in public.%', v_cnt, v_tbl;
    end if;
    v_assertions := v_assertions + 1;

    execute format('select count(*) from public.%I where user_id = $1', v_tbl) into v_cnt using v_user_b;
    if v_cnt < 1 then
      raise exception 'R8-02 FAIL [UserB-Preserve]: User B rows missing in public.%', v_tbl;
    end if;
    v_assertions := v_assertions + 1;
  end loop;

  -- Check assessment_evidence_supersessions & profiles explicitly
  select count(*) into v_cnt from public.assessment_evidence_supersessions
   where superseded_ledger_id = v_ledger_a1 or replacement_ledger_id = v_ledger_a2;
  if v_cnt <> 0 then raise exception 'R8-02 FAIL: User A supersessions remain'; end if;
  v_assertions := v_assertions + 1;

  select count(*) into v_cnt from public.profiles where id = v_user_a;
  if v_cnt <> 0 then raise exception 'R8-02 FAIL: User A profile still exists'; end if;
  select count(*) into v_cnt from public.profiles where id = v_user_b;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL: User B profile was altered or deleted'; end if;
  v_assertions := v_assertions + 2;
  raise notice 'PASS [Inv-2 & Inv-3]: User A deleted across all 21 tables; User B intact across all seeded tables';

  -- =========================================================================
  -- 6. Invariant 4: Session/token revocation & access block enforced
  -- =========================================================================
  select count(*) into v_cnt from auth.sessions where user_id = v_user_a;
  if v_cnt <> 0 then raise exception 'R8-02 FAIL [Sessions]: User A auth.sessions not revoked'; end if;
  select count(*) into v_cnt from auth.sessions where user_id = v_user_b;
  if v_cnt < 1 then raise exception 'R8-02 FAIL [Sessions]: User B auth.sessions mistakenly removed'; end if;
  select count(*) into v_cnt from auth.refresh_tokens where user_id = v_user_a::text and revoked = false;
  if v_cnt <> 0 then raise exception 'R8-02 FAIL [Tokens]: User A refresh_tokens not revoked'; end if;
  select count(*) into v_cnt from auth.refresh_tokens where user_id = v_user_b::text and revoked = false;
  if v_cnt < 1 then raise exception 'R8-02 FAIL [Tokens]: User B refresh_tokens mistakenly revoked'; end if;
  select count(*) into v_cnt from public.sba_account_access_blocks where user_id = v_user_a;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL [Block]: User A missing from sba_account_access_blocks'; end if;
  v_assertions := v_assertions + 5;
  raise notice 'PASS [Inv-4]: User A sessions & refresh tokens revoked and access block active; User B sessions intact';

  -- =========================================================================
  -- 7. Invariant 6: Community & governance actor unlinking (SET NULL)
  -- =========================================================================
  select count(*) into v_cnt from public.community_song_submissions where id = v_sub_a_id and submitted_by is null;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL [Unlink]: User A community_song_submissions not unlinked'; end if;
  select count(*) into v_cnt from public.community_song_submissions where id = v_sub_b_id and submitted_by = v_user_b;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL [Unlink]: User B community_song_submissions altered'; end if;

  select count(*) into v_cnt from public.analytics_governance_audit_log where id = v_gov_a_id and actor_user_id is null;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL [Unlink]: User A analytics_governance_audit_log not unlinked'; end if;
  select count(*) into v_cnt from public.analytics_governance_audit_log where id = v_gov_b_id and actor_user_id = v_user_b;
  if v_cnt <> 1 then raise exception 'R8-02 FAIL [Unlink]: User B analytics_governance_audit_log altered'; end if;
  v_assertions := v_assertions + 4;
  raise notice 'PASS [Inv-6]: Community submissions and governance audit log unlinked for User A, preserved for User B';

  -- =========================================================================
  -- 8. Invariant 7: Idempotency replay & cross-user idempotency rejection
  -- =========================================================================
  set local role service_role;
  v_replay_res := public.sba_rpc_execute_consumer_deletion_purge(v_user_a, v_idem_a);
  reset role;
  if (v_replay_res->>'idempotentReplay')::boolean <> true
     or (v_replay_res->>'requestId')::uuid <> v_req_id then
    raise exception 'R8-02 FAIL [Idempotency]: pending replay mismatch: %', v_replay_res;
  end if;
  v_assertions := v_assertions + 2;

  -- Cross-user replay with User A's idempotency_key must raise FORBIDDEN (42501)
  v_caught := false;
  begin
    set local role service_role;
    perform public.sba_rpc_execute_consumer_deletion_purge(v_user_b, v_idem_a);
  exception when sqlstate '42501' then
    v_caught := true;
  end;
  reset role;
  if not v_caught then
    raise exception 'R8-02 FAIL [Idempotency]: cross-user idempotency key collision was not rejected';
  end if;
  v_assertions := v_assertions + 1;
  raise notice 'PASS [Inv-7]: Idempotent replay and cross-user idempotency key rejection verified';

  -- =========================================================================
  -- 9. Invariant 8: Partial-failure reconciliation & receipt status check
  -- =========================================================================
  set local role service_role;
  v_retry_res := public.sba_rpc_mark_consumer_deletion_retryable(v_req_id, v_user_a, 'AUTH_VERIFY_SERVICE_ERROR');
  v_lookup_res := public.sba_rpc_lookup_reconcilable_deletion(v_receipt, v_idem_a);
  reset role;

  if v_retry_res->>'status' <> 'reconciliation_required' or (v_retry_res->>'retryable')::boolean <> true then
    raise exception 'R8-02 FAIL [Reconcile]: mark_retryable returned %', v_retry_res;
  end if;
  if (v_lookup_res->>'found')::boolean <> true
     or (v_lookup_res->>'purgeVerified')::boolean <> true
     or (v_lookup_res->>'completed')::boolean <> false then
    raise exception 'R8-02 FAIL [Reconcile]: lookup_reconcilable returned %', v_lookup_res;
  end if;
  v_assertions := v_assertions + 5;

  -- Wrong receipt token must return found=false
  set local role service_role;
  v_lookup_res := public.sba_rpc_lookup_reconcilable_deletion(repeat('0', 64), v_idem_a);
  reset role;
  if (v_lookup_res->>'found')::boolean <> false then
    raise exception 'R8-02 FAIL [Reconcile]: wrong receipt token matched';
  end if;
  v_assertions := v_assertions + 1;

  -- Complete deletion after verified Auth removal
  set local role service_role;
  v_comp_res := public.sba_rpc_complete_consumer_deletion(v_req_id, v_user_a);
  v_replay_res := public.sba_rpc_execute_consumer_deletion_purge(v_user_a, v_idem_a);
  reset role;

  if v_comp_res->>'status' <> 'completed' or (v_comp_res->>'completed')::boolean <> true then
    raise exception 'R8-02 FAIL [Complete]: complete RPC returned %', v_comp_res;
  end if;
  if (v_replay_res->>'completed')::boolean <> true or (v_replay_res->>'idempotentReplay')::boolean <> true then
    raise exception 'R8-02 FAIL [Idempotency]: completed replay returned %', v_replay_res;
  end if;
  v_assertions := v_assertions + 4;

  -- Signed-out receipt status check reports completed & notificationStatus='not_applicable'
  v_receipt_res := public.sba_check_deletion_receipt_status(v_receipt);
  if (v_receipt_res->>'found')::boolean <> true
     or v_receipt_res->>'status' <> 'completed'
     or v_receipt_res->>'notificationStatus' <> 'not_applicable' then
    raise exception 'R8-02 FAIL [Receipt]: unexpected receipt status: %', v_receipt_res;
  end if;
  v_assertions := v_assertions + 3;
  raise notice 'PASS [Inv-8]: Partial-failure reconciliation, completion, and signed-out receipt verified';

  -- =========================================================================
  -- 10. Invariant 9: Consumer `account_delete` rate limiting (5/min)
  -- =========================================================================
  set local role service_role;
  for v_cnt in 1..5 loop
    v_rl_res := sba_internal.consume_rate_limit(v_user_c, 'account_delete', 5, 60);
    if (v_rl_res->>'allowed')::boolean <> true then
      raise exception 'R8-02 FAIL [RateLimit]: hit % should be allowed: %', v_cnt, v_rl_res;
    end if;
    v_assertions := v_assertions + 1;
  end loop;
  v_rl_res := sba_internal.consume_rate_limit(v_user_c, 'account_delete', 5, 60);
  reset role;
  if (v_rl_res->>'allowed')::boolean <> false or (v_rl_res->>'currentHits')::int <> 6 then
    raise exception 'R8-02 FAIL [RateLimit]: 6th hit should be denied: %', v_rl_res;
  end if;
  v_assertions := v_assertions + 2;
  raise notice 'PASS [Inv-9]: account_delete rate limit (5/min allowed, 6th denied) verified';

  -- =========================================================================
  -- 11. Invariant 10 & 12 (MIG-09): Post-completion raw UUID scrubbing,
  --     pseudonymised stale-JWT blocking, post-completion idempotency,
  --     signed-out receipt verification, and full prohibited-PII sweep
  -- =========================================================================
  -- 11a. Verify sba_account_deletion_requests cleared raw user_id to NULL & retained SHA-256 user_id_hash
  select count(*) into v_cnt
    from public.sba_account_deletion_requests
   where id = v_req_id
     and status = 'completed'
     and user_id is null
     and user_id_hash = encode(extensions.digest(convert_to(v_user_a::text, 'UTF8'), 'sha256'), 'hex')
     and status_receipt_hash <> v_receipt;
  if v_cnt <> 1 then
    raise exception 'MIG-09 FAIL [RetainedReq]: sba_account_deletion_requests still retains raw user_id or missing SHA-256 pseudonym';
  end if;
  v_assertions := v_assertions + 1;

  -- 11b. Verify sba_account_access_blocks cleared raw user_id to NULL & retained SHA-256 user_id_hash
  select count(*) into v_cnt
    from public.sba_account_access_blocks
   where request_id = v_req_id
     and user_id is null
     and user_id_hash = encode(extensions.digest(convert_to(v_user_a::text, 'UTF8'), 'sha256'), 'hex');
  if v_cnt <> 1 then
    raise exception 'MIG-09 FAIL [RetainedBlock]: sba_account_access_blocks still retains raw user_id or missing SHA-256 pseudonym';
  end if;
  v_assertions := v_assertions + 1;

  -- 11c. Verify stale-JWT access blocking STILL returns true for User A (via user_id_hash) and false for User B
  if not public.sba_is_account_access_blocked(v_user_a) then
    raise exception 'MIG-09 FAIL [PostCompleteBlock]: sba_is_account_access_blocked(User A) returned false after UUID scrubbing';
  end if;
  if public.sba_is_account_access_blocked(v_user_b) then
    raise exception 'MIG-09 FAIL [PostCompleteBlock]: sba_is_account_access_blocked(User B) unexpectedly returned true';
  end if;
  v_assertions := v_assertions + 2;

  -- 11d. Verify post-completion cross-user idempotency collision is STILL rejected with 42501 when user_id is NULL
  v_caught := false;
  begin
    set local role service_role;
    perform public.sba_rpc_execute_consumer_deletion_purge(v_user_b, v_idem_a);
  exception when sqlstate '42501' then
    v_caught := true;
  end;
  reset role;
  if not v_caught then
    raise exception 'MIG-09 FAIL [PostCompleteIdempotency]: cross-user idempotency collision allowed after UUID scrubbing';
  end if;
  v_assertions := v_assertions + 1;

  -- 11e. Verify post-completion signed-out reconciliation lookup returns completed=true and userId=null
  set local role service_role;
  v_lookup_res := public.sba_rpc_lookup_reconcilable_deletion(v_receipt, v_idem_a);
  reset role;
  if (v_lookup_res->>'found')::boolean <> true
     or (v_lookup_res->>'completed')::boolean <> true
     or (v_lookup_res->>'userId') is not null then
    raise exception 'MIG-09 FAIL [PostCompleteLookup]: unexpected post-completion lookup payload: %', v_lookup_res;
  end if;
  v_assertions := v_assertions + 3;

  -- 11f. Full prohibited-PII sweep across ALL retained rows in deletion/block/transition/audit tables
  select count(*) into v_cnt
    from public.sba_account_deletion_requests t
   where t.id = v_req_id
     and (
       row_to_json(t)::text like '%' || v_user_a::text || '%'
       or row_to_json(t)::text like '%consumer-a-r8@example.test%'
       or row_to_json(t)::text like '%' || v_receipt || '%'
       or row_to_json(t)::text like '%Bearer %'
     );
  if v_cnt <> 0 then
    raise exception 'MIG-09 FAIL [PIISweep]: raw UUID, email, receipt token, or Bearer found in sba_account_deletion_requests';
  end if;
  v_assertions := v_assertions + 1;

  select count(*) into v_cnt
    from public.sba_account_access_blocks t
   where t.request_id = v_req_id
     and (
       row_to_json(t)::text like '%' || v_user_a::text || '%'
       or row_to_json(t)::text like '%consumer-a-r8@example.test%'
       or row_to_json(t)::text like '%' || v_receipt || '%'
       or row_to_json(t)::text like '%Bearer %'
     );
  if v_cnt <> 0 then
    raise exception 'MIG-09 FAIL [PIISweep]: raw UUID, email, receipt token, or Bearer found in sba_account_access_blocks';
  end if;
  v_assertions := v_assertions + 1;

  select count(*) into v_cnt
    from public.sba_deletion_state_transitions t
   where t.request_id = v_req_id
     and (
       row_to_json(t)::text like '%' || v_user_a::text || '%'
       or row_to_json(t)::text like '%consumer-a-r8@example.test%'
       or row_to_json(t)::text like '%' || v_receipt || '%'
       or row_to_json(t)::text like '%Bearer %'
       or t.actor_id !~ '^self:[0-9a-f]{16}$'
     );
  if v_cnt <> 0 then
    raise exception 'MIG-09 FAIL [PIISweep]: raw UUID, email, receipt token, or non-pseudonymised actor_id found in sba_deletion_state_transitions';
  end if;
  v_assertions := v_assertions + 1;

  select count(*) into v_cnt
    from public.sba_privacy_purge_audit t
   where row_to_json(t)::text like '%' || v_user_a::text || '%'
      or row_to_json(t)::text like '%consumer-a-r8@example.test%'
      or row_to_json(t)::text like '%' || v_receipt || '%';
  if v_cnt <> 0 then
    raise exception 'MIG-09 FAIL [PIISweep]: raw UUID, email, or receipt token found in sba_privacy_purge_audit';
  end if;
  v_assertions := v_assertions + 1;

  raise notice 'PASS [Inv-10 & Inv-12]: Post-completion raw UUID scrubbing (NULL user_id in requests & access_blocks), SHA-256 stale-JWT block, post-completion idempotency, signed-out receipt, and full prohibited-PII sweep verified';

  raise notice '=============================================================================';
  raise notice 'W1.2-SBA CONSUMER SELF-SERVICE DELETION SQL SUITE SUMMARY: PASS (assertions=%, failures=0)', v_assertions;
  raise notice '=============================================================================';
end;
$$;
