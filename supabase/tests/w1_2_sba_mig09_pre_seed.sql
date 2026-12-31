-- =============================================================================
-- QCoach Studio — W1.2-SBA MIG-09 Historical Scrub Pre-Migration Seed
-- Executed strictly AFTER MIG-01..MIG-08 and BEFORE MIG-09 is installed.
--
-- Seeds:
--   - User H1: Completed consumer deletion request + access block (linked by request_id)
--   - User H2: Completed legacy deletion request + access block (historical operator completion)
--   - User H3: Pending (`identity_deletion_pending`) request + access block
--   - User H4: Reconciliation-required (`reconciliation_required`) request + access block
--   - User H5: Active unaffected user (no deletion request / no access block)
--
-- Proves that BEFORE MIG-09, raw user_id UUIDs are present on H1..H4 rows.
-- =============================================================================

\set ON_ERROR_STOP on

do $$
declare
  v_h1 uuid := 'aaaaaaaa-1111-4111-8111-000000000001';
  v_h2 uuid := 'aaaaaaaa-2222-4222-8222-000000000002';
  v_h3 uuid := 'aaaaaaaa-3333-4333-8333-000000000003';
  v_h4 uuid := 'aaaaaaaa-4444-4444-8444-000000000004';
  v_h5 uuid := 'aaaaaaaa-5555-4555-8555-000000000005';

  v_h1_idem uuid := 'bbbbbbbb-1111-4111-8111-000000000001';
  v_h2_idem uuid := 'bbbbbbbb-2222-4222-8222-000000000002';
  v_h3_idem uuid := 'bbbbbbbb-3333-4333-8333-000000000003';
  v_h4_idem uuid := 'bbbbbbbb-4444-4444-8444-000000000004';

  v_h1_receipt_token text := '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  v_h1_receipt_hash  text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to('0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef', 'UTF8'), 'sha256'), 'hex');
  v_h2_receipt_hash  text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to('fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210', 'UTF8'), 'sha256'), 'hex');
  v_h3_receipt_hash  text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to('3333333333333333333333333333333333333333333333333333333333333333', 'UTF8'), 'sha256'), 'hex');
  v_h4_receipt_hash  text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to('4444444444444444444444444444444444444444444444444444444444444444', 'UTF8'), 'sha256'), 'hex');

  v_req_h1 uuid;
  v_req_h2 uuid;
  v_req_h3 uuid;
  v_req_h4 uuid;
  v_now timestamptz := now();
begin
  -- Verify MIG-09 is NOT installed yet (user_id_hash column must not exist yet)
  if exists (
    select 1
      from information_schema.columns
     where table_schema = 'public'
       and table_name = 'sba_account_deletion_requests'
       and column_name = 'user_id_hash'
  ) then
    raise exception 'PRE-MIG-09 SEED FAIL: user_id_hash already exists before MIG-09!';
  end if;

  -- Seed auth.users + profiles for H3, H4, H5 (H1 & H2 already completed deletion)
  insert into auth.users (id, email) values
    (v_h3, 'h3-pending@example.test'),
    (v_h4, 'h4-reconcile@example.test'),
    (v_h5, 'h5-active@example.test')
  on conflict (id) do nothing;

  insert into public.profiles (id) values (v_h3), (v_h4), (v_h5)
  on conflict (id) do nothing;

  -- H1: Pre-MIG-09 completed consumer deletion request (still retains raw user_id under MIG-08)
  insert into public.sba_account_deletion_requests (
    user_id, idempotency_key, status, status_receipt_hash,
    access_blocked_at, purge_verified_at, profile_deleted_at,
    auth_user_deleted_at, identity_deleted_at, completed_at,
    created_at, updated_at
  ) values (
    v_h1, v_h1_idem, 'completed', v_h1_receipt_hash,
    v_now - interval '2 hours', v_now - interval '2 hours', v_now - interval '2 hours',
    v_now - interval '2 hours', v_now - interval '2 hours', v_now - interval '2 hours',
    v_now - interval '2 hours', v_now - interval '2 hours'
  ) returning id into v_req_h1;

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    v_h1, v_req_h1, v_now - interval '2 hours', 2, 'consumer_self_service_deletion'
  );

  -- H2: Pre-MIG-09 completed legacy request + access block (historical operator completion)
  insert into public.sba_account_deletion_requests (
    user_id, idempotency_key, status, status_receipt_hash,
    access_blocked_at, purge_verified_at, profile_deleted_at,
    auth_user_deleted_at, identity_deleted_at, completed_at,
    created_at, updated_at
  ) values (
    v_h2, v_h2_idem, 'completed', v_h2_receipt_hash,
    v_now - interval '1 day', v_now - interval '1 day', v_now - interval '1 day',
    v_now - interval '1 day', v_now - interval '1 day', v_now - interval '1 day',
    v_now - interval '1 day', v_now - interval '1 day'
  ) returning id into v_req_h2;

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    v_h2, v_req_h2, v_now - interval '1 day', 1, 'legacy_operator_deletion'
  );

  -- H3: Pre-MIG-09 pending (`identity_deletion_pending`) request + access block (MUST retain user_id)
  insert into public.sba_account_deletion_requests (
    user_id, idempotency_key, status, status_receipt_hash,
    access_blocked_at, purge_verified_at, profile_deleted_at,
    created_at, updated_at
  ) values (
    v_h3, v_h3_idem, 'identity_deletion_pending', v_h3_receipt_hash,
    v_now - interval '5 minutes', v_now - interval '5 minutes', v_now - interval '5 minutes',
    v_now - interval '5 minutes', v_now - interval '5 minutes'
  ) returning id into v_req_h3;

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    v_h3, v_req_h3, v_now - interval '5 minutes', 1, 'consumer_self_service_deletion'
  );

  -- H4: Pre-MIG-09 `reconciliation_required` request + access block (MUST retain user_id)
  insert into public.sba_account_deletion_requests (
    user_id, idempotency_key, status, status_receipt_hash,
    access_blocked_at, purge_verified_at, profile_deleted_at,
    failure_code, retry_count, created_at, updated_at
  ) values (
    v_h4, v_h4_idem, 'reconciliation_required', v_h4_receipt_hash,
    v_now - interval '3 minutes', v_now - interval '3 minutes', v_now - interval '3 minutes',
    'AUTH_VERIFY_SERVICE_ERROR', 1, v_now - interval '3 minutes', v_now - interval '3 minutes'
  ) returning id into v_req_h4;

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    v_h4, v_req_h4, v_now - interval '3 minutes', 1, 'consumer_self_service_deletion'
  );

  -- Sanity assert pre-MIG-09 state: raw user_id is present on all 4 requests & 4 blocks
  if (select count(*) from public.sba_account_deletion_requests where user_id in (v_h1, v_h2, v_h3, v_h4)) <> 4 then
    raise exception 'PRE-MIG-09 SEED FAIL: expected 4 seeded requests with raw user_id';
  end if;
  if (select count(*) from public.sba_account_access_blocks where user_id in (v_h1, v_h2, v_h3, v_h4)) <> 4 then
    raise exception 'PRE-MIG-09 SEED FAIL: expected 4 seeded access blocks with raw user_id';
  end if;

  raise notice 'PASS [PRE-MIG-09 SEED]: Seeded 2 historical completed (H1, H2), 1 pending (H3), and 1 reconciliation_required (H4) deletion requests & access blocks with raw user_id before MIG-09.';
end;
$$;
