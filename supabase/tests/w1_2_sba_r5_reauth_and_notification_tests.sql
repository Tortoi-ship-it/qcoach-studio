-- =============================================================================
-- QCoach Studio — W1.2-SBA R5 Reauthentication & Notification Hardening SQL Tests
-- Covers: R5-05, R5-06, R5-08, R5-11 (local PostgreSQL 15 harness with explicit JWT claims)
-- =============================================================================

\set ON_ERROR_STOP on

DO $$
DECLARE
  v_user_a uuid := 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa';
  v_user_b uuid := 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb';
  v_now_epoch bigint := floor(extract(epoch from now()))::bigint;
  v_stale_epoch bigint := floor(extract(epoch from (now() - interval '6 minutes')))::bigint;
  v_future_epoch bigint := floor(extract(epoch from (now() + interval '2 minutes')))::bigint;
  v_proof jsonb;
  v_req jsonb;
  v_failed boolean;
BEGIN
  -- Seed two test users with fresh auth.users.last_sign_in_at to PROVE fallback is NOT used
  INSERT INTO auth.users (id, email, last_sign_in_at)
  VALUES
    (v_user_a, 'r5-user-a@example.test', now()),
    (v_user_b, 'r5-user-b@example.test', now())
  ON CONFLICT (id) DO UPDATE SET last_sign_in_at = now();

  INSERT INTO public.profiles (id, role)
  VALUES (v_user_a, 'user'), (v_user_b, 'user')
  ON CONFLICT (id) DO NOTHING;

  -- Switch to authenticated role
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- TEST 1 (R5-05): Missing auth_time MUST fail even when auth.users.last_sign_in_at is fresh and iat is fresh
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-1',
    'iat', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('sess-r5-a-1');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_REQUIRED%' THEN
      v_failed := true;
    ELSE
      RAISE EXCEPTION 'Unexpected error for missing auth_time: %', SQLERRM;
    END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-05: sba_issue_reauth_proof succeeded without JWT auth_time (unsafe fallback present!)';
  END IF;

  -- TEST 2 (R5-05): Malformed non-numeric auth_time MUST fail
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-1',
    'auth_time', 'not-a-timestamp'
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('sess-r5-a-1');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_INVALID_TIMESTAMP%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-05: malformed auth_time was not rejected';
  END IF;

  -- TEST 3 (R5-05): Future-dated auth_time MUST fail
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-1',
    'auth_time', v_future_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('sess-r5-a-1');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_INVALID_TIMESTAMP%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-05: future auth_time was not rejected';
  END IF;

  -- TEST 4 (R5-05): Stale auth_time (> 5 min) MUST fail even when last_sign_in_at is fresh
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-1',
    'auth_time', v_stale_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('sess-r5-a-1');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_EXPIRED%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-05: stale auth_time was not rejected';
  END IF;

  -- TEST 5 (R5-06): Missing JWT session_id MUST fail even when caller supplies p_session_id
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'auth_time', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('caller-supplied-session-id');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_SESSION_REQUIRED%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-06: caller-supplied session_id fallback was accepted when JWT session_id was missing';
  END IF;

  -- TEST 6 (R5-06): Caller-supplied session_id mismatching JWT session_id MUST fail
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-real',
    'auth_time', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_issue_reauth_proof('sess-r5-a-different');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_SESSION_MISMATCH%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-06: mismatched caller session_id was not rejected';
  END IF;

  -- TEST 7 (R5-05 / R5-06): Fresh JWT auth_time + valid JWT session_id succeeds (even with NULL p_session_id)
  v_proof := public.sba_issue_reauth_proof(null);
  IF v_proof->>'sessionId' <> 'sess-r5-a-real' OR length(v_proof->>'proofToken') <> 64 THEN
    RAISE EXCEPTION 'FAIL R5-05/06: expected valid proof bound to sess-r5-a-real, got %', v_proof;
  END IF;

  -- TEST 8 (R5-08): Cross-user proof rejected
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_b::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-real',
    'auth_time', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_create_deletion_request(gen_random_uuid(), v_proof->>'proofToken', 'DELETE', null);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_PROOF_CROSS_ACCOUNT%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-08: cross-user proof was not rejected';
  END IF;

  -- TEST 9 (R5-08): Cross-session proof rejected for same user
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-other',
    'auth_time', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_create_deletion_request(gen_random_uuid(), v_proof->>'proofToken', 'DELETE', null);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_SESSION_MISMATCH%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-08: cross-session proof was not rejected';
  END IF;

  -- TEST 10 (R5-06): Missing JWT session_id on sba_create_deletion_request rejected even if caller passes p_session_id
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'auth_time', v_now_epoch
  )::text, true);

  v_failed := false;
  BEGIN
    PERFORM public.sba_create_deletion_request(gen_random_uuid(), v_proof->>'proofToken', 'DELETE', 'sess-r5-a-real');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_SESSION_REQUIRED%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-06: sba_create_deletion_request accepted caller session_id fallback';
  END IF;

  -- TEST 11 (R5-08): Valid matching session succeeds, and replaying the same proof fails
  PERFORM set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-r5-a-real',
    'auth_time', v_now_epoch
  )::text, true);

  v_req := public.sba_create_deletion_request(gen_random_uuid(), v_proof->>'proofToken', 'DELETE', 'sess-r5-a-real');
  IF v_req->>'status' <> 'awaiting_approvals' OR length(v_req->>'receiptToken') <> 64 THEN
    RAISE EXCEPTION 'FAIL R5-08: expected awaiting_approvals + 64-hex receiptToken, got %', v_req;
  END IF;

  v_failed := false;
  BEGIN
    PERFORM public.sba_create_deletion_request(gen_random_uuid(), v_proof->>'proofToken', 'DELETE', 'sess-r5-a-real');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%REAUTH_PROOF_REPLAYED%' THEN v_failed := true; END IF;
  END;
  IF NOT v_failed THEN
    RAISE EXCEPTION 'FAIL R5-08: replayed proof token was not rejected';
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS [R5-05, R5-06, R5-08]: Strict JWT auth_time + JWT session_id + replay/cross-user/cross-session SQL tests passed.';
END $$;
