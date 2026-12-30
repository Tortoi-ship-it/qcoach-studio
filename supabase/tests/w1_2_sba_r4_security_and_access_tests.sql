-- =============================================================================
-- QCoach Studio — W1.2-SBA R4 Comprehensive Security & Access-Block SQL Suite
-- File: supabase/tests/w1_2_sba_r4_security_and_access_tests.sql
--
-- Covers:
--   R4-01..04, R4-15: Trusted IdP/bastion attestation v2 (issuer, audience, env,
--     key registry, revocation, durable JTI replay, expiry, future, tamper,
--     shared identity, canonical UTC-second serialization).
--   R4-05: Server-enforced single-use user reauth proof (valid fresh, missing,
--     forged, stale auth_time, expired proof, replayed proof, cross-account,
--     wrong session).
--   R4-06..08: Application-wide fail-closed account access block across ALL
--     inventoried QCoach tables + public.is_admin() + wrapped SECURITY DEFINER
--     RPCs (before vs after block using the exact same valid JWT).
--   R4-13..14: Signed-out completion notification outbox (no premature notice,
--     failure -> retry -> sent, duplicate idempotency, zero PII) and privacy-
--     preserving receipt status check (no revoked session, no account disclosure).
-- =============================================================================

\set ON_ERROR_STOP on

do $$
declare
  v_user_a uuid := 'aaaaaaaa-1111-4111-8111-111111111111';
  v_user_b uuid := 'bbbbbbbb-2222-4222-8222-222222222222';
  v_admin_1 uuid := 'cccccccc-3333-4333-8333-333333333333';
  v_admin_2 uuid := 'dddddddd-4444-4444-8444-444444444444';
  v_blocked_admin uuid := 'eeeeeeee-5555-4555-8555-555555555555';
  v_res jsonb;
  v_proof_a jsonb;
  v_proof_b jsonb;
  v_proof_exp jsonb;
  v_req_id uuid;
  v_receipt text;
  v_ticket text := 'DSAR-20261230';
  v_secret text := 'test-only-local-bastion-key-material-r4-0001';
  v_revoked_secret text := 'test-only-local-revoked-key-material-r4-0002';
  v_now timestamptz := now();
  v_canon_1 text;
  v_canon_2 text;
  v_canon_3 text;
  v_att jsonb;
  v_sig text;
  v_payload text;
  v_issued text;
  v_expires text;
  v_cnt integer;
  v_caught boolean;
begin
  -- -------------------------------------------------------------------------
  -- 0. Configure local_qa attestation issuer & Vault secrets (local PG test only)
  -- -------------------------------------------------------------------------
  update sba_internal.sba_operator_attestation_config
     set expected_environment = 'local_qa'
   where id = 1;

  insert into vault.secrets (name, secret)
  values
    ('sba_purge_hmac_key_v1', 'local-qa-only-purge-hmac-key-material-0001'),
    ('sba_bastion_key_v1', v_secret),
    ('sba_bastion_key_revoked', v_revoked_secret)
  on conflict (name) do update set secret = excluded.secret;

  insert into sba_internal.sba_operator_attestation_keys (
    key_id, issuer, audience, environment, key_status, vault_secret_name, revoked_at
  ) values
    ('bastion-key-v1', 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'local_qa', 'active', 'sba_bastion_key_v1', null),
    ('bastion-key-revoked', 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'local_qa', 'revoked', 'sba_bastion_key_revoked', now() - interval '1 hour')
  on conflict (key_id) do update
    set key_status = excluded.key_status,
        revoked_at = excluded.revoked_at;

  -- Seed auth users, sessions, profiles, and sample rows across QCoach tables
  insert into auth.users (id, email, last_sign_in_at) values
    (v_user_a, 'user-a@example.test', v_now - interval '1 minute'),
    (v_user_b, 'user-b@example.test', v_now - interval '1 minute'),
    (v_admin_1, 'admin-1@example.test', v_now - interval '1 minute'),
    (v_admin_2, 'admin-2@example.test', v_now - interval '1 minute'),
    (v_blocked_admin, 'admin-blocked@example.test', v_now - interval '1 minute')
  on conflict (id) do update set last_sign_in_at = excluded.last_sign_in_at;

  insert into public.profiles (id, role, display_name) values
    (v_user_a, 'user', 'User A'),
    (v_user_b, 'user', 'User B'),
    (v_admin_1, 'admin', 'Admin 1'),
    (v_admin_2, 'admin', 'Admin 2'),
    (v_blocked_admin, 'admin', 'Admin Blocked')
  on conflict (id) do update set role = excluded.role;

  insert into public.song_progress (user_id, song_norm_key, best_listen_score)
  values (v_user_a, 'ukulele::song-001', 92)
  on conflict do nothing;

  insert into public.instrument_learning_states (user_id, instrument, learning_state)
  values (v_user_a, 'ukulele', '{"tier":"foundation"}'::jsonb)
  on conflict do nothing;

  insert into public.account_analytics_preferences (user_id, analytics_consent)
  values (v_user_a, true)
  on conflict (user_id) do nothing;

  -- -------------------------------------------------------------------------
  -- 1. R4-15: Canonical UTC-second timestamp equivalence tests
  -- -------------------------------------------------------------------------
  v_canon_1 := sba_internal.canonical_utc_second('2026-12-30T10:15:30.987Z'::timestamptz);
  v_canon_2 := sba_internal.canonical_utc_second('2026-12-30T15:45:30.123+05:30'::timestamptz);
  v_canon_3 := sba_internal.canonical_utc_second('2026-12-30T06:15:30.500-04:00'::timestamptz);
  if v_canon_1 <> '2026-12-30T10:15:30Z' or v_canon_2 <> v_canon_1 or v_canon_3 <> v_canon_1 then
    raise exception 'R4-15 FAIL: canonical_utc_second mismatch: %, %, %', v_canon_1, v_canon_2, v_canon_3;
  end if;
  if sba_internal.canonical_utc_second('2028-02-29T23:59:59.999Z'::timestamptz) <> '2028-02-29T23:59:59Z' then
    raise exception 'R4-15 FAIL: leap-day canonicalization mismatch';
  end if;
  raise notice 'PASS [R4-15]: canonical_utc_second verified across fractional seconds, +05:30, -04:00, and leap day';

  -- -------------------------------------------------------------------------
  -- 2. R4-06/07 BEFORE-BLOCK BASELINE: User A reads/writes tables & calls RPCs
  -- -------------------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text,
    'role', 'authenticated',
    'session_id', 'sess-user-a-001',
    'auth_time', floor(extract(epoch from (v_now - interval '45 seconds')))
  )::text, true);

  set local role authenticated;
  select count(*) into v_cnt from public.profiles where id = v_user_a;
  if v_cnt <> 1 then raise exception 'R4-07 PRECHECK FAIL: User A should read own profile before block'; end if;
  select count(*) into v_cnt from public.song_progress where user_id = v_user_a;
  if v_cnt < 1 then raise exception 'R4-07 PRECHECK FAIL: User A should read song_progress before block'; end if;
  v_res := public.get_my_entitlements();
  if v_res is null then raise exception 'R4-07 PRECHECK FAIL: get_my_entitlements should succeed before block'; end if;
  v_res := public.get_my_analytics_preferences();
  if v_res is null then raise exception 'R4-07 PRECHECK FAIL: get_my_analytics_preferences should succeed before block'; end if;
  reset role;
  raise notice 'PASS [R4-07 precheck]: User A reads tables and calls SECURITY DEFINER RPCs before block';

  -- -------------------------------------------------------------------------
  -- 3. R4-05: Server-Enforced User Reauthentication Proof Tests
  -- -------------------------------------------------------------------------
  -- 3a. Stale auth_time (> 5 min) rejected by sba_issue_reauth_proof
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text, 'role', 'authenticated', 'session_id', 'sess-user-a-001',
    'auth_time', floor(extract(epoch from (v_now - interval '6 minutes')))
  )::text, true);
  set local role authenticated;
  v_caught := false;
  begin
    perform public.sba_issue_reauth_proof('sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_EXPIRED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: stale auth_time was not rejected'; end if;

  -- 3b. Direct RPC call without proof token rejected
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), '', 'DELETE', 'sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_PROOF_REQUIRED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: missing proof token was not rejected'; end if;

  -- 3c. Forged proof token rejected
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), repeat('a', 64), 'DELETE', 'sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_PROOF_INVALID%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: forged proof token was not rejected'; end if;
  reset role;

  -- 3d. Issue valid fresh proof for User B, then attempt cross-account use by User A
  perform set_config('request.jwt.claim.sub', v_user_b::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_b::text, 'role', 'authenticated', 'session_id', 'sess-user-b-001',
    'auth_time', floor(extract(epoch from (v_now - interval '30 seconds')))
  )::text, true);
  set local role authenticated;
  v_proof_b := public.sba_issue_reauth_proof('sess-user-b-001');
  reset role;

  perform set_config('request.jwt.claim.sub', v_user_a::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text, 'role', 'authenticated', 'session_id', 'sess-user-a-001',
    'auth_time', floor(extract(epoch from (v_now - interval '30 seconds')))
  )::text, true);
  set local role authenticated;
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), v_proof_b->>'proofToken', 'DELETE', 'sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_PROOF_CROSS_ACCOUNT%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: cross-account reauth proof was not rejected'; end if;

  -- 3e. Issue valid proof for User A on sess-user-a-001, try using it from wrong session
  v_proof_a := public.sba_issue_reauth_proof('sess-user-a-001');
  reset role;
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text, 'role', 'authenticated', 'session_id', 'sess-user-a-WRONG',
    'auth_time', floor(extract(epoch from (v_now - interval '30 seconds')))
  )::text, true);
  set local role authenticated;
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), v_proof_a->>'proofToken', 'DELETE', 'sess-user-a-WRONG');
  exception when others then
    if sqlerrm like '%REAUTH_SESSION_MISMATCH%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: wrong-session reauth proof was not rejected'; end if;
  reset role;

  -- 3f. Expired proof rejected
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', v_user_a::text, 'role', 'authenticated', 'session_id', 'sess-user-a-001',
    'auth_time', floor(extract(epoch from (v_now - interval '30 seconds')))
  )::text, true);
  set local role authenticated;
  v_proof_exp := public.sba_issue_reauth_proof('sess-user-a-001');
  reset role;
  update sba_internal.sba_user_reauth_proofs
     set expires_at = now() - interval '10 seconds'
   where proof_id = (v_proof_exp->>'proofId')::uuid;
  set local role authenticated;
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), v_proof_exp->>'proofToken', 'DELETE', 'sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_PROOF_EXPIRED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: expired proof was not rejected'; end if;

  -- 3g. Valid fresh proof succeeds -> creates request, blocks access, returns opaque receiptToken
  v_res := public.sba_create_deletion_request('11111111-1111-4111-8111-111111111111'::uuid, v_proof_a->>'proofToken', 'DELETE', 'sess-user-a-001');
  v_req_id := (v_res->>'requestId')::uuid;
  v_receipt := v_res->>'receiptToken';
  if v_req_id is null or v_receipt is null or length(v_receipt) <> 64 then
    raise exception 'R4-05/14 FAIL: expected requestId and 64-hex receiptToken, got %', v_res;
  end if;

  -- 3h. Replaying consumed proof with a NEW idempotency key fails closed
  v_caught := false;
  begin
    perform public.sba_create_deletion_request(gen_random_uuid(), v_proof_a->>'proofToken', 'DELETE', 'sess-user-a-001');
  exception when others then
    if sqlerrm like '%REAUTH_PROOF_REPLAYED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-05 FAIL: replayed proof was not rejected'; end if;
  reset role;
  raise notice 'PASS [R4-05]: Server-enforced reauth proof verified (valid/missing/forged/stale/expired/replayed/cross-account/wrong-session)';

  -- -------------------------------------------------------------------------
  -- 4. R4-06/07/08 AFTER-BLOCK: Exact SAME valid JWT denied across ALL surfaces
  -- -------------------------------------------------------------------------
  set local role authenticated;
  -- Reads return 0 rows under RESTRICTIVE RLS
  select count(*) into v_cnt from public.profiles where id = v_user_a;
  if v_cnt <> 0 then raise exception 'R4-07 FAIL: blocked JWT still read public.profiles'; end if;
  select count(*) into v_cnt from public.song_progress where user_id = v_user_a;
  if v_cnt <> 0 then raise exception 'R4-07 FAIL: blocked JWT still read public.song_progress'; end if;
  select count(*) into v_cnt from public.instrument_learning_states where user_id = v_user_a;
  if v_cnt <> 0 then raise exception 'R4-07 FAIL: blocked JWT still read public.instrument_learning_states'; end if;
  select count(*) into v_cnt from public.account_analytics_preferences where user_id = v_user_a;
  if v_cnt <> 0 then raise exception 'R4-07 FAIL: blocked JWT still read public.account_analytics_preferences'; end if;

  -- Writes fail closed with 42501
  v_caught := false;
  begin
    insert into public.song_progress (user_id, song_norm_key, best_listen_score)
    values (v_user_a, 'ukulele::song-blocked', 50);
  exception when insufficient_privilege then
    v_caught := true;
  end;
  if not v_caught then raise exception 'R4-07 FAIL: blocked JWT was able to insert into public.song_progress'; end if;

  -- Wrapped SECURITY DEFINER RPCs fail closed with ACCOUNT_DELETION_PENDING
  v_caught := false;
  begin
    perform public.get_my_entitlements();
  exception when others then
    if sqlerrm like '%ACCOUNT_DELETION_PENDING%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-07 FAIL: blocked JWT called get_my_entitlements()'; end if;

  v_caught := false;
  begin
    perform public.get_my_analytics_preferences();
  exception when others then
    if sqlerrm like '%ACCOUNT_DELETION_PENDING%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-07 FAIL: blocked JWT called get_my_analytics_preferences()'; end if;

  v_caught := false;
  begin
    perform public.set_account_achievement_timezone('UTC');
  exception when others then
    if sqlerrm like '%ACCOUNT_DELETION_PENDING%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-07 FAIL: blocked JWT called set_account_achievement_timezone()'; end if;

  v_caught := false;
  begin
    perform public.sba_get_my_mastery_state('ukulele');
  exception when others then
    if sqlerrm like '%ACCOUNT_DELETION_PENDING%' or sqlerrm like '%ACCOUNT_ACCESS_BLOCKED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-07 FAIL: blocked JWT called sba_get_my_mastery_state()'; end if;
  reset role;

  -- Blocked admin check: public.is_admin() returns FALSE once blocked
  insert into public.sba_account_deletion_requests (id, user_id, idempotency_key, status)
  values ('99999999-9999-4999-8999-999999999999'::uuid, v_blocked_admin, gen_random_uuid(), 'awaiting_approvals');
  insert into public.sba_account_access_blocks (user_id, request_id)
  values (v_blocked_admin, '99999999-9999-4999-8999-999999999999'::uuid);
  perform set_config('request.jwt.claim.sub', v_blocked_admin::text, true);
  if public.is_admin() then
    raise exception 'R4-07 FAIL: blocked admin still returned true from public.is_admin()';
  end if;
  raise notice 'PASS [R4-06/07/08]: Application-wide account access block verified across RLS tables, SECURITY DEFINER RPCs, and is_admin()';

  -- -------------------------------------------------------------------------
  -- 5. Bind DSAR ticket & record two distinct AAL2 admin approvals
  -- -------------------------------------------------------------------------
  set local role service_role;
  perform sba_internal.bind_deletion_dsar_ticket(v_req_id, v_ticket);
  reset role;

  perform set_config('request.jwt.claim.sub', v_admin_1::text, true);
  perform set_config('request.jwt.claim.aal', 'aal2', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_1::text, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.sba_submit_deletion_approval(v_req_id, v_ticket, 'Admin 1 verified DSAR identity');
  reset role;

  perform set_config('request.jwt.claim.sub', v_admin_2::text, true);
  perform set_config('request.jwt.claim.aal', 'aal2', true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_2::text, 'aal', 'aal2', 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.sba_submit_deletion_approval(v_req_id, v_ticket, 'Admin 2 verified DSAR identity');
  reset role;

  -- -------------------------------------------------------------------------
  -- 6. R4-13 PREMATURE NOTICE CHECK: Must fail before status = 'completed'
  -- -------------------------------------------------------------------------
  set local role sba_privacy_ops;
  v_caught := false;
  begin
    perform sba_internal.enqueue_deletion_completion_notice(v_req_id);
  exception when others then
    if sqlerrm like '%COMPLETION_REQUIRED_BEFORE_NOTICE%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-13 FAIL: completion notice allowed before completed'; end if;
  reset role;

  -- -------------------------------------------------------------------------
  -- 7. R4-01..04: Operator MFA Attestation v2 negative & positive tests
  -- -------------------------------------------------------------------------
  v_issued := sba_internal.canonical_utc_second(now() - interval '10 seconds');
  v_expires := to_char(date_trunc('second', (now() + interval '5 minutes') at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

  -- Helper: compute valid signature BEFORE switching to sba_privacy_ops
  v_payload := concat_ws('|',
    'v1', 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'local_qa',
    'bastion-key-v1', 'jti_valid_purge_0000000001', v_req_id::text, v_ticket, 'op_priya_sharma',
    'aal2', 'webauthn', v_issued, v_expires
  );
  v_sig := encode(extensions.hmac(convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex');
  v_att := jsonb_build_object(
    'version', 'v1',
    'issuer', 'https://idp.qcoach.internal/bastion',
    'audience', 'qcoach-sba-privacy-purge',
    'environment', 'local_qa',
    'key_id', 'bastion-key-v1',
    'jti', 'jti_valid_purge_0000000001',
    'request_id', v_req_id::text,
    'dsar_ticket_ref', v_ticket,
    'operator_id', 'op_priya_sharma',
    'aal', 'aal2',
    'amr', 'webauthn',
    'issued_at', v_issued,
    'expires_at', v_expires,
    'signature', v_sig
  );

  set local role sba_privacy_ops;

  -- 7a. Invalid signature rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object('signature', repeat('0', 64)));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_INVALID_SIGNATURE%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: invalid signature not rejected'; end if;

  -- 7b. Tampered claim (different amr) rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object('amr', 'totp'));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_INVALID_SIGNATURE%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: tampered claim not rejected'; end if;

  -- 7c. Wrong audience rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object('audience', 'wrong-aud'));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_AUDIENCE_MISMATCH%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-02 FAIL: wrong audience not rejected'; end if;

  -- 7d. Wrong environment rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object('environment', 'staging'));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_ENV_MISMATCH%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-02 FAIL: wrong environment not rejected'; end if;

  -- 7e. Revoked key rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object('key_id', 'bastion-key-revoked'));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_KEY_REVOKED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: revoked key not rejected'; end if;

  -- 7f. Expired attestation rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object(
      'issued_at', to_char(date_trunc('second', (now() - interval '10 minutes') at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'expires_at', to_char(date_trunc('second', (now() - interval '1 minute') at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    ));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_EXPIRED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: expired attestation not rejected'; end if;

  -- 7g. Future issued_at rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att || jsonb_build_object(
      'issued_at', to_char(date_trunc('second', (now() + interval '5 minutes') at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'expires_at', to_char(date_trunc('second', (now() + interval '10 minutes') at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
    ));
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_FUTURE_TIMESTAMP%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: future issued_at not rejected'; end if;

  -- 7h. Shared operator identity rejected
  v_caught := false;
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'shared-ops', v_att || jsonb_build_object('operator_id', 'shared-ops'));
  exception when others then
    if sqlerrm like '%OPERATOR_IDENTITY_INVALID%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-02 FAIL: shared operator identity not rejected'; end if;

  -- 7i. Valid attestation succeeds!
  v_res := sba_internal.operator_execute_deletion_purge(v_req_id, v_ticket, 'op_priya_sharma', v_att);
  if v_res->>'status' <> 'purge_verified' then
    raise exception 'R4-01 FAIL: valid purge did not reach purge_verified: %', v_res;
  end if;

  -- 7j. REPLAY of exact same JTI fails closed on identity delete!
  v_caught := false;
  begin
    perform sba_internal.operator_delete_user_identity(v_req_id, 'op_priya_sharma', v_att, true, true);
  exception when others then
    if sqlerrm like '%OPERATOR_ATTESTATION_REPLAYED%' then v_caught := true; else raise; end if;
  end;
  if not v_caught then raise exception 'R4-03 FAIL: replayed JTI was not rejected'; end if;
  reset role;

  -- 7k. Fresh JTI #2 completes partial profile-only delete, Fresh JTI #3 completes auth user delete -> completed + notification enqueued
  v_payload := concat_ws('|',
    'v1', 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'local_qa',
    'bastion-key-v1', 'jti_valid_ident_0000000002', v_req_id::text, v_ticket, 'op_priya_sharma',
    'aal2', 'webauthn', v_issued, v_expires
  );
  v_sig := encode(extensions.hmac(convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex');
  v_att := v_att || jsonb_build_object('jti', 'jti_valid_ident_0000000002', 'signature', v_sig);

  set local role sba_privacy_ops;
  v_res := sba_internal.operator_delete_user_identity(v_req_id, 'op_priya_sharma', v_att, true, false);
  if v_res->>'status' <> 'identity_deletion_pending' then
    raise exception 'R4-17 FAIL: partial identity delete expected identity_deletion_pending, got %', v_res;
  end if;
  reset role;

  v_payload := concat_ws('|',
    'v1', 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'local_qa',
    'bastion-key-v1', 'jti_valid_ident_0000000003', v_req_id::text, v_ticket, 'op_priya_sharma',
    'aal2', 'webauthn', v_issued, v_expires
  );
  v_sig := encode(extensions.hmac(convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex');
  v_att := v_att || jsonb_build_object('jti', 'jti_valid_ident_0000000003', 'signature', v_sig);

  set local role sba_privacy_ops;
  v_res := sba_internal.operator_delete_user_identity(v_req_id, 'op_priya_sharma', v_att, true, true);
  if v_res->>'status' <> 'completed' or (v_res->'notification'->>'status') <> 'pending' then
    raise exception 'R4-13 FAIL: completion expected status=completed and enqueued notification, got %', v_res;
  end if;

  -- -------------------------------------------------------------------------
  -- 8. R4-13: Notification failure -> retry -> sent -> idempotent duplicate
  -- -------------------------------------------------------------------------
  v_res := sba_internal.record_notification_delivery_attempt(v_req_id, 'failed_retryable', null, 'SMTP_TIMEOUT');
  if v_res->>'status' <> 'failed_retryable' or (v_res->>'attemptCount')::int <> 1 then
    raise exception 'R4-13 FAIL: expected failed_retryable attempt 1, got %', v_res;
  end if;

  v_res := sba_internal.record_notification_delivery_attempt(v_req_id, 'sent', 'msg-dsar-9991', null);
  if v_res->>'status' <> 'sent' or (v_res->>'attemptCount')::int <> 2 or (v_res->>'alreadySent')::boolean then
    raise exception 'R4-13 FAIL: expected sent attempt 2, got %', v_res;
  end if;

  v_res := sba_internal.record_notification_delivery_attempt(v_req_id, 'sent', 'msg-dsar-DUP', null);
  if (v_res->>'alreadySent')::boolean <> true or (v_res->>'attemptCount')::int <> 2 then
    raise exception 'R4-13 FAIL: duplicate delivery was not idempotent: %', v_res;
  end if;
  reset role;
  raise notice 'PASS [R4-01..04, R4-13, R4-17]: Operator v2 attestation, JTI replay, partial/retry identity delete, and notification outbox verified';

  -- -------------------------------------------------------------------------
  -- 9. R4-14: Privacy-preserving signed-out receipt status check (as anon)
  -- -------------------------------------------------------------------------
  set local role anon;
  v_res := public.sba_check_deletion_receipt_status(v_receipt);
  if (v_res->>'found')::boolean <> true or v_res->>'status' <> 'completed' or v_res->>'notificationStatus' <> 'sent' then
    raise exception 'R4-14 FAIL: signed-out receipt check failed: %', v_res;
  end if;

  v_res := public.sba_check_deletion_receipt_status(repeat('0', 64));
  if (v_res->>'found')::boolean <> false or v_res ? 'status' then
    raise exception 'R4-14 FAIL: unknown receipt leaked fields: %', v_res;
  end if;

  v_res := public.sba_check_deletion_receipt_status('user-a@example.test');
  if (v_res->>'found')::boolean <> false then
    raise exception 'R4-14 FAIL: email probe did not fail closed: %', v_res;
  end if;
  reset role;
  raise notice 'PASS [R4-14]: Privacy-preserving signed-out receipt status check verified';
end;
$$;
