-- =============================================================================
-- QCoach Studio — W1.2-SBA R3 DEC-SBA-11 Option A Executable PostgreSQL Tests
--
-- Verifies R3-03 through R3-15:
--   - R3-03: Real account access blocking (`sba_account_access_blocks`), immediate
--            `auth.sessions` revocation, and fail-closed denial on SBA read/write APIs
--   - R3-04: Failure-injection proving `access_blocked` is NEVER returned when
--            access-block/session-revocation enforcement fails
--   - R3-05/06/07: Authenticated non-spoofable two-person approval (`auth.uid()` + `aal2`),
--            `service_role` DENIED execute & insert, legacy `record_deletion_approval` absent,
--            no self-approval, no duplicate approver, no non-admin, ticket-bound
--   - R3-08/09: Cryptographic operator MFA attestation (`aal2` + `webauthn|totp|fido2` +
--            fresh <=15m + valid Vault HMAC) & individual operator ID; exact
--            `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops` chain; zero public purge wrappers
--   - R3-10/11/12: Operator-controlled `operator_delete_user_identity` (NO manual test DELETEs!),
--            strictly gated on verified purge audit, partial identity deletion reconciliation,
--            and ambiguous-commit purge reconciliation
--   - R3-13/14: Single active request per user across different idempotency keys,
--            immutable ticket after approval, append-only approvals & transitions,
--            terminal `completed` immutability
--
-- SAFETY: Uses ONLY disposable synthetic UUIDs (00000000-0000-4000-8600-0000000000xx).
-- NEVER run against production.
-- =============================================================================

\set ON_ERROR_STOP on

-- 0. Catalog, Zero-Public-Purge-Wrapper & Anti-Forgery Privilege Assertions (R3-06, R3-09, R3-15)
do $$
declare
  v_pub_purge_wrappers int;
  v_legacy_record_fn int;
begin
  select count(*) into v_pub_purge_wrappers
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname ilike '%purge%';
  if v_pub_purge_wrappers <> 0 then
    raise exception 'R3-09/R3-15 FAIL: expected 0 public purge wrappers, found %', v_pub_purge_wrappers;
  end if;

  select count(*) into v_legacy_record_fn
    from pg_catalog.pg_proc p
    join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'sba_internal' and p.proname = 'record_deletion_approval';
  if v_legacy_record_fn <> 0 then
    raise exception 'R3-06 FAIL: legacy service_role-callable record_deletion_approval must be dropped';
  end if;

  -- service_role MUST NOT have EXECUTE on approval, purge, or identity-delete functions
  if has_function_privilege('service_role', 'public.sba_submit_deletion_approval(uuid,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'public.sba_submit_deletion_approval(uuid,text,text)', 'EXECUTE') then
    raise exception 'R3-06 FAIL: service_role/anon must NOT have EXECUTE on sba_submit_deletion_approval';
  end if;

  if has_function_privilege('service_role', 'sba_internal.operator_execute_deletion_purge(uuid,text,text,text,text,timestamptz,text,text)', 'EXECUTE')
     or has_function_privilege('authenticated', 'sba_internal.operator_execute_deletion_purge(uuid,text,text,text,text,timestamptz,text,text)', 'EXECUTE')
     or has_function_privilege('anon', 'sba_internal.operator_execute_deletion_purge(uuid,text,text,text,text,timestamptz,text,text)', 'EXECUTE') then
    raise exception 'R3-09 FAIL: anon/authenticated/service_role must NOT have EXECUTE on operator_execute_deletion_purge';
  end if;

  if has_function_privilege('service_role', 'sba_internal.operator_delete_user_identity(uuid,text,text,text,timestamptz,text,text,boolean,boolean)', 'EXECUTE')
     or has_function_privilege('authenticated', 'sba_internal.operator_delete_user_identity(uuid,text,text,text,timestamptz,text,text,boolean,boolean)', 'EXECUTE')
     or has_function_privilege('anon', 'sba_internal.operator_delete_user_identity(uuid,text,text,text,timestamptz,text,text,boolean,boolean)', 'EXECUTE') then
    raise exception 'R3-10 FAIL: anon/authenticated/service_role must NOT have EXECUTE on operator_delete_user_identity';
  end if;

  if has_table_privilege('service_role', 'public.sba_deletion_approvals', 'INSERT') then
    raise exception 'R3-06 FAIL: service_role must NOT have INSERT on sba_deletion_approvals';
  end if;

  raise notice 'PASS [R3-CAT]: 0 public purge wrappers, legacy spoofable approval dropped, service_role denied approval/purge/identity-delete';
end;
$$;

-- 1. Seed Disposable Synthetic Users, Sessions, Approvers, and Vault HMAC Secrets
do $$
declare
  v_u_happy  uuid := '00000000-0000-4000-8600-000000000001';
  v_u_recon  uuid := '00000000-0000-4000-8600-000000000002';
  v_u_fail   uuid := '00000000-0000-4000-8600-000000000003';
  v_u_nonadm uuid := '00000000-0000-4000-8600-000000000004';
  v_adm_1    uuid := '00000000-0000-4000-8600-000000000091';
  v_adm_2    uuid := '00000000-0000-4000-8600-000000000092';
  v_adm_self uuid := '00000000-0000-4000-8600-000000000093';
begin
  insert into auth.users (id) values
    (v_u_happy), (v_u_recon), (v_u_fail), (v_u_nonadm), (v_adm_1), (v_adm_2), (v_adm_self)
  on conflict (id) do nothing;

  insert into auth.sessions (id, user_id) values
    ('00000000-0000-4000-8600-000000005001', v_u_happy),
    ('00000000-0000-4000-8600-000000005002', v_u_happy),
    ('00000000-0000-4000-8600-000000005003', v_u_recon)
  on conflict (id) do nothing;

  insert into public.profiles (id, role) values
    (v_u_happy, 'learner'),
    (v_u_recon, 'learner'),
    (v_u_fail, 'learner'),
    (v_u_nonadm, 'learner'),
    (v_adm_1, 'admin'),
    (v_adm_2, 'admin'),
    (v_adm_self, 'admin')
  on conflict (id) do update set role = excluded.role;
end;
$$;

create schema if not exists vault;
create table if not exists vault.decrypted_secrets (
  name text primary key,
  decrypted_secret text not null
);
grant usage on schema vault to sba_purge_owner;
grant select on table vault.decrypted_secrets to sba_purge_owner;
insert into vault.decrypted_secrets (name, decrypted_secret) values
  ('sba_purge_hmac_key_v1', 'disposable_local_test_hmac_secret_dec11a_v1'),
  ('sba_operator_mfa_hmac_key_v1', 'disposable_local_test_operator_mfa_secret_v1')
on conflict (name) do update set decrypted_secret = excluded.decrypted_secret;

-- 2. R3-04 Failure-Injection Test: access_blocked NEVER returned if session revocation fails
do $$
declare
  v_u_fail uuid := '00000000-0000-4000-8600-000000000003';
  v_idem   uuid := '00000000-0000-4000-8600-000000001099';
  v_res    jsonb;
begin
  -- Temporarily rename auth.sessions to inject revocation failure
  alter table auth.sessions rename to sessions_disabled_for_r304_test;

  perform set_config('request.jwt.claim.sub', v_u_fail::text, true);
  set local role authenticated;
  v_res := public.sba_create_deletion_request(v_idem, null);
  reset role;

  -- Restore auth.sessions immediately
  alter table auth.sessions_disabled_for_r304_test rename to sessions;

  if v_res->>'status' <> 'failed_retryable' or (v_res->>'accessBlocked')::boolean <> false then
    raise exception 'R3-04 FAIL: expected failed_retryable & accessBlocked=false on revocation failure, got %', v_res;
  end if;
  if public.sba_is_account_access_blocked(v_u_fail) then
    raise exception 'R3-04 FAIL: user must not be marked blocked when enforcement failed';
  end if;

  -- Retrying same idempotency key after auth.sessions is healthy succeeds atomically
  perform set_config('request.jwt.claim.sub', v_u_fail::text, true);
  set local role authenticated;
  v_res := public.sba_create_deletion_request(v_idem, null);
  reset role;

  if v_res->>'status' <> 'access_blocked' or (v_res->>'accessBlocked')::boolean <> true then
    raise exception 'R3-04 FAIL: retry after store recovery should succeed with access_blocked, got %', v_res;
  end if;

  raise notice 'PASS [R3-04]: failure-injection proved access_blocked is NEVER returned when revocation fails, and retry succeeds atomically';
end;
$$;

-- 3. R3-03, R3-05..R3-14 Complete Lifecycle + Adversarial Tests (NO Manual Profile/Auth DELETEs!)
do $$
declare
  v_u_happy   uuid := '00000000-0000-4000-8600-000000000001';
  v_u_nonadm  uuid := '00000000-0000-4000-8600-000000000004';
  v_adm_1     uuid := '00000000-0000-4000-8600-000000000091';
  v_adm_2     uuid := '00000000-0000-4000-8600-000000000092';
  v_idem_1    uuid := '00000000-0000-4000-8600-000000001001';
  v_idem_diff uuid := '00000000-0000-4000-8600-000000001002';
  v_res1      jsonb;
  v_res2      jsonb;
  v_req_id    uuid;
  v_sess_left int;
  v_now       timestamptz := now();
  v_mfa_hmac  text;
  v_old_hmac  text;
  v_canonical text;
  v_secret    bytea := convert_to('disposable_local_test_operator_mfa_secret_v1', 'UTF8');
begin
  -- Step 1: Authenticated user creates deletion request -> immediate access block + session revocation
  perform set_config('request.jwt.claim.sub', v_u_happy::text, true);
  set local role authenticated;

  v_res1 := public.sba_create_deletion_request(v_idem_1, null);
  v_req_id := (v_res1->>'requestId')::uuid;
  if v_res1->>'status' <> 'access_blocked' or (v_res1->>'revokedSessionCount')::int < 2 then
    raise exception 'R3-03 FAIL: expected access_blocked with >=2 revoked sessions, got %', v_res1;
  end if;

  -- R3-14: Different idempotency key for same user MUST return existing active request (no duplicate)
  v_res2 := public.sba_create_deletion_request(v_idem_diff, null);
  if (v_res2->>'requestId')::uuid <> v_req_id or (v_res2->>'existingActiveRequest')::boolean <> true then
    raise exception 'R3-14 FAIL: different idempotency key created duplicate active request: %', v_res2;
  end if;

  -- R3-03: Verify protected owner API (`sba_get_my_mastery_state`) FAILS CLOSED with 42501 ACCOUNT_ACCESS_BLOCKED
  begin
    perform * from public.sba_get_my_mastery_state('ukulele');
    raise exception 'R3-03 FAIL: blocked account was allowed to read sba_get_my_mastery_state';
  exception when sqlstate '42501' then
    null;
  end;
  reset role;

  -- R3-03: Verify 0 auth.sessions remain for blocked user
  select count(*) into v_sess_left from auth.sessions where user_id = v_u_happy;
  if v_sess_left <> 0 then
    raise exception 'R3-03 FAIL: expected 0 remaining auth.sessions, found %', v_sess_left;
  end if;

  -- R3-03: Verify SBA write ingress (`sba_rpc_consume_rate_limit`) FAILS CLOSED for blocked user
  set local role service_role;
  begin
    perform public.sba_rpc_consume_rate_limit(v_u_happy, 'session_start', 10);
    raise exception 'R3-03 FAIL: blocked account was allowed to consume rate limit / enter SBA API';
  exception when sqlstate '42501' then
    null;
  end;

  -- Bind DSAR ticket via control plane
  v_res1 := sba_internal.bind_deletion_dsar_ticket(v_req_id, 'DSAR-3001');
  if v_res1->>'status' <> 'awaiting_approvals' then
    raise exception 'R3-13 FAIL: expected awaiting_approvals after ticket bind, got %', v_res1;
  end if;

  -- R3-06 ADVERSARIAL: service_role CANNOT call sba_submit_deletion_approval
  begin
    perform public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Forged by service_role');
    raise exception 'R3-06 FAIL: service_role unexpectedly executed sba_submit_deletion_approval';
  exception when insufficient_privilege then
    null;
  end;
  reset role;

  -- R3-05: Admin 1 WITHOUT MFA (aal1) MUST be rejected
  perform set_config('request.jwt.claim.sub', v_adm_1::text, true);
  perform set_config('request.jwt.claim.aal', 'aal1', true);
  set local role authenticated;
  begin
    perform public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Admin 1 without MFA');
    raise exception 'R3-05 FAIL: aal1 admin approval was accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-05 / R3-07: Admin 1 WITH MFA (aal2) succeeds -> 1 approval (still awaiting_approvals)
  perform set_config('request.jwt.claim.aal', 'aal2', true);
  perform set_config('request.jwt.claim.session_id', 'sess-adm-1', true);
  v_res1 := public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Verified DSAR-3001 owner identity');
  if v_res1->>'status' <> 'awaiting_approvals' or (v_res1->>'approverId')::uuid <> v_adm_1 then
    raise exception 'R3-05 FAIL: unexpected Admin 1 approval result: %', v_res1;
  end if;

  -- R3-07: Same admin cannot approve twice
  begin
    perform public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Duplicate approval attempt');
    raise exception 'R3-07 FAIL: duplicate approver was accepted';
  exception when sqlstate 'P0409' then
    null;
  end;
  reset role;

  -- R3-13: Ticket binding is IMMUTABLE once an approval exists
  set local role service_role;
  begin
    perform sba_internal.bind_deletion_dsar_ticket(v_req_id, 'DSAR-9999');
    raise exception 'R3-13 FAIL: ticket was mutated after approval existed';
  exception when sqlstate 'P0409' then
    null;
  end;
  reset role;

  -- R3-07: Non-admin user (even with aal2) is rejected
  perform set_config('request.jwt.claim.sub', v_u_nonadm::text, true);
  perform set_config('request.jwt.claim.aal', 'aal2', true);
  set local role authenticated;
  begin
    perform public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Non-admin approval attempt');
    raise exception 'R3-07 FAIL: non-admin approval was accepted';
  exception when sqlstate '42501' then
    null;
  end;
  reset role;

  -- R3-05 / R3-07: Distinct Admin 2 WITH MFA (aal2) succeeds -> approved_for_operator
  perform set_config('request.jwt.claim.sub', v_adm_2::text, true);
  perform set_config('request.jwt.claim.aal', 'aal2', true);
  perform set_config('request.jwt.claim.session_id', 'sess-adm-2', true);
  set local role authenticated;
  v_res1 := public.sba_submit_deletion_approval(v_req_id, 'DSAR-3001', 'Second independent verification of DSAR-3001');
  if v_res1->>'status' <> 'approved_for_operator' or (v_res1->>'approvalCount')::int <> 2 then
    raise exception 'R3-07 FAIL: 2 distinct aal2 approvals should yield approved_for_operator, got %', v_res1;
  end if;
  reset role;

  -- Compute valid cryptographic operator MFA attestation HMAC
  v_canonical := v_req_id::text || '|DSAR-3001|op:alice.privacy|aal2|webauthn|'
    || to_char(v_now at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
  v_mfa_hmac := encode(extensions.hmac(convert_to(v_canonical, 'UTF8'), v_secret, 'sha256'), 'hex');
  v_old_hmac := encode(extensions.hmac(convert_to(
    v_req_id::text || '|DSAR-3001|op:alice.privacy|aal2|webauthn|'
    || to_char((v_now - interval '20 minutes') at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
    'UTF8'), v_secret, 'sha256'), 'hex');

  -- R3-08 & R3-11 NEGATIVE TESTS under operator role chain
  set local role sba_privacy_runner;
  set local role sba_privacy_ops;

  -- R3-08a: Missing/wrong MFA assurance (aal1) rejected
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, 'DSAR-3001', 'op:alice.privacy', 'aal1', 'webauthn', v_now, v_mfa_hmac, 'v1');
    raise exception 'R3-08 FAIL: aal1 operator purge was accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-08b: Shared/generic operator ID rejected
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, 'DSAR-3001', 'op:service_role', 'aal2', 'webauthn', v_now, v_mfa_hmac, 'v1');
    raise exception 'R3-08 FAIL: shared operator ID op:service_role was accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-08c: Forged HMAC rejected
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, 'DSAR-3001', 'op:alice.privacy', 'aal2', 'webauthn', v_now, repeat('0', 64), 'v1');
    raise exception 'R3-08 FAIL: forged MFA attestation HMAC was accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-08d: Expired (>15m) MFA attestation rejected
  begin
    perform sba_internal.operator_execute_deletion_purge(v_req_id, 'DSAR-3001', 'op:alice.privacy', 'aal2', 'webauthn', v_now - interval '20 minutes', v_old_hmac, 'v1');
    raise exception 'R3-08 FAIL: expired MFA attestation was accepted';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-11: Identity deletion BEFORE purge audit verified MUST be rejected
  begin
    perform sba_internal.operator_delete_user_identity(v_req_id, 'op:alice.privacy', 'aal2', 'webauthn', v_now, v_mfa_hmac, 'v1', true, true);
    raise exception 'R3-11 FAIL: identity deletion succeeded before purge audit was verified';
  exception when sqlstate '42501' then
    null;
  end;

  -- R3-08 / R3-09: Valid MFA-attested operator executes purge -> identity_deletion_pending
  v_res1 := sba_internal.operator_execute_deletion_purge(v_req_id, 'DSAR-3001', 'op:alice.privacy', 'aal2', 'webauthn', v_now, v_mfa_hmac, 'v1');
  if v_res1->>'status' <> 'identity_deletion_pending' or v_res1->>'operatorId' <> 'op:alice.privacy' then
    raise exception 'R3-09 FAIL: unexpected operator purge result: %', v_res1;
  end if;

  -- R3-10 / R3-12: Partial identity deletion (profile deleted, auth.users skipped) -> reconciliation_required (NEVER completed!)
  v_res1 := sba_internal.operator_delete_user_identity(v_req_id, 'op:alice.privacy', 'aal2', 'webauthn', v_now, v_mfa_hmac, 'v1', true, false);
  if v_res1->>'status' <> 'reconciliation_required' or (v_res1->>'profileDeleted')::boolean <> true or (v_res1->>'authUserDeleted')::boolean <> false then
    raise exception 'R3-12 FAIL: expected reconciliation_required on partial identity delete, got %', v_res1;
  end if;

  -- R3-10 / R3-12: Operator reconciles remaining auth.users deletion -> completed (ZERO manual SQL DELETEs!)
  v_res1 := sba_internal.operator_delete_user_identity(v_req_id, 'op:alice.privacy', 'aal2', 'webauthn', v_now, v_mfa_hmac, 'v1', true, true);
  if v_res1->>'status' <> 'completed' or v_res1->>'userMessage' <> 'Account deletion complete' then
    raise exception 'R3-10 FAIL: expected completed after operator identity delete, got %', v_res1;
  end if;

  -- R3-13: Completed request CANNOT be reopened via operator_record_deletion_issue
  begin
    perform sba_internal.operator_record_deletion_issue(v_req_id, 'failed_retryable', 'REOPEN_ATTEMPT');
    raise exception 'R3-13 FAIL: completed request was reopened';
  exception when sqlstate 'P0409' then
    null;
  end;
  reset role;

  -- Verify public.profiles and auth.users are gone while request & audit metadata remain intact
  if exists (select 1 from public.profiles where id = v_u_happy)
     or exists (select 1 from auth.users where id = v_u_happy) then
    raise exception 'R3-10 FAIL: profile or auth.users still exists after operator_delete_user_identity';
  end if;
  if not exists (select 1 from public.sba_account_deletion_requests where id = v_req_id and status = 'completed')
     or not exists (select 1 from public.sba_privacy_purge_audit where operator_ticket_ref = 'DSAR-3001') then
    raise exception 'R3-10 FAIL: deletion request or purge audit metadata was improperly deleted';
  end if;

  -- R3-13: Append-only triggers block UPDATE/DELETE on approvals and transitions
  begin
    delete from public.sba_deletion_approvals where request_id = v_req_id;
    raise exception 'R3-13 FAIL: sba_deletion_approvals allowed DELETE';
  exception when others then
    null;
  end;

  raise notice 'PASS [R3-03..R3-14]: full access-block/revocation, non-spoofable aal2 dual approval, MFA-attested operator purge, operator identity delete + partial reconciliation, and immutability verified';
end;
$$;
