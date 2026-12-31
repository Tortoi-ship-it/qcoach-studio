-- =============================================================================
-- QCoach Studio — W1.2-SBA MIG-09 Historical Scrub & Constraint Assertions
-- Executed immediately AFTER MIG-09 is applied on top of pre-seeded MIG-08 data.
--
-- Verifies:
--   1. All existing records (H1..H4) received valid 64-hex SHA-256 user_id_hash.
--   2. Historical completed deletion requests (H1, H2) and their corresponding
--      access-block records (both consumer H1 and legacy operator H2)
--      have raw user_id scrubbed to NULL.
--   3. Pending (H3) and reconciliation_required (H4) deletion requests and their
--      access-block records PRESERVE their raw user_id and valid user_id_hash.
--   4. Tightened CHECK constraint rejects completed rows with user_id IS NOT NULL,
--      completed rows with missing/invalid user_id_hash, and non-completed rows
--      with user_id IS NULL.
--   5. Post-completion idempotency replay, cross-user 42501 collision rejection,
--      stale-JWT access blocking (sba_is_account_access_blocked), and signed-out
--      receipt verification remain 100% functional on scrubbed historical records.
--   6. Full row_to_json prohibited-PII sweep confirms zero raw H1/H2 UUIDs remain.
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

  v_h1_hash text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_h1::text, 'UTF8'), 'sha256'), 'hex');
  v_h2_hash text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_h2::text, 'UTF8'), 'sha256'), 'hex');
  v_h3_hash text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_h3::text, 'UTF8'), 'sha256'), 'hex');
  v_h4_hash text := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_h4::text, 'UTF8'), 'sha256'), 'hex');

  v_req public.sba_account_deletion_requests%rowtype;
  v_blk public.sba_account_access_blocks%rowtype;
  v_res jsonb;
  v_dump text;
  v_caught boolean;
  v_asserts int := 0;
begin
  -- =========================================================================
  -- 1. Historical completed deletion requests (H1 & H2) scrubbed & hashed
  -- =========================================================================
  select * into v_req from public.sba_account_deletion_requests where idempotency_key = v_h1_idem;
  if not found or v_req.status <> 'completed' or v_req.user_id is not null or v_req.user_id_hash <> v_h1_hash then
    raise exception 'MIG-09 FAIL [H1 req]: expected completed + user_id IS NULL + sha256(H1), got status=%, user_id=%, hash=%',
      v_req.status, v_req.user_id, v_req.user_id_hash;
  end if;
  v_asserts := v_asserts + 4;

  select * into v_req from public.sba_account_deletion_requests where idempotency_key = v_h2_idem;
  if not found or v_req.status <> 'completed' or v_req.user_id is not null or v_req.user_id_hash <> v_h2_hash then
    raise exception 'MIG-09 FAIL [H2 req]: expected completed + user_id IS NULL + sha256(H2), got status=%, user_id=%, hash=%',
      v_req.status, v_req.user_id, v_req.user_id_hash;
  end if;
  v_asserts := v_asserts + 4;

  -- =========================================================================
  -- 2. Historical completed access-block records (H1 & H2) scrubbed & hashed
  -- =========================================================================
  select * into v_blk from public.sba_account_access_blocks where user_id_hash = v_h1_hash;
  if not found or v_blk.user_id is not null or v_blk.user_id_hash <> v_h1_hash then
    raise exception 'MIG-09 FAIL [H1 block]: expected user_id IS NULL + sha256(H1), got user_id=%, hash=%',
      v_blk.user_id, v_blk.user_id_hash;
  end if;
  v_asserts := v_asserts + 3;

  select * into v_blk from public.sba_account_access_blocks where user_id_hash = v_h2_hash;
  if not found or v_blk.user_id is not null or v_blk.user_id_hash <> v_h2_hash then
    raise exception 'MIG-09 FAIL [H2 block]: expected user_id IS NULL + sha256(H2) (legacy operator block), got user_id=%, hash=%',
      v_blk.user_id, v_blk.user_id_hash;
  end if;
  v_asserts := v_asserts + 3;

  raise notice 'PASS [MIG-09-1/2]: Historical completed deletion requests (H1, H2) and access blocks scrubbed to user_id=NULL with valid SHA-256 hashes.';

  -- =========================================================================
  -- 3. Pending (H3) & reconciliation_required (H4) preserve raw user_id + hash
  -- =========================================================================
  select * into v_req from public.sba_account_deletion_requests where idempotency_key = v_h3_idem;
  if not found or v_req.status <> 'identity_deletion_pending' or v_req.user_id <> v_h3 or v_req.user_id_hash <> v_h3_hash then
    raise exception 'MIG-09 FAIL [H3 req]: expected identity_deletion_pending + user_id=H3 + hash, got status=%, user_id=%',
      v_req.status, v_req.user_id;
  end if;
  v_asserts := v_asserts + 4;

  select * into v_blk from public.sba_account_access_blocks where user_id_hash = v_h3_hash;
  if not found or v_blk.user_id <> v_h3 then
    raise exception 'MIG-09 FAIL [H3 block]: expected preserved user_id=H3, got %', v_blk.user_id;
  end if;
  v_asserts := v_asserts + 2;

  select * into v_req from public.sba_account_deletion_requests where idempotency_key = v_h4_idem;
  if not found or v_req.status <> 'reconciliation_required' or v_req.user_id <> v_h4 or v_req.user_id_hash <> v_h4_hash then
    raise exception 'MIG-09 FAIL [H4 req]: expected reconciliation_required + user_id=H4 + hash, got status=%, user_id=%',
      v_req.status, v_req.user_id;
  end if;
  v_asserts := v_asserts + 4;

  select * into v_blk from public.sba_account_access_blocks where user_id_hash = v_h4_hash;
  if not found or v_blk.user_id <> v_h4 then
    raise exception 'MIG-09 FAIL [H4 block]: expected preserved user_id=H4, got %', v_blk.user_id;
  end if;
  v_asserts := v_asserts + 2;

  raise notice 'PASS [MIG-09-3]: Pending (H3) and reconciliation_required (H4) requests & access blocks preserve user_id + backfilled SHA-256 user_id_hash.';

  -- =========================================================================
  -- 4. Tightened CHECK constraint enforcement (negative cases)
  -- =========================================================================
  -- 4a. Reject INSERT completed row with non-null user_id
  v_caught := false;
  begin
    insert into public.sba_account_deletion_requests (
      user_id, user_id_hash, idempotency_key, status
    ) values (
      v_h5, pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_h5::text, 'UTF8'), 'sha256'), 'hex'),
      gen_random_uuid(), 'completed'
    );
  exception when check_violation then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [Constraint 4a]: INSERT completed row with non-null user_id was NOT rejected';
  end if;
  v_asserts := v_asserts + 1;

  -- 4b. Reject UPDATE completed row to restore raw user_id
  v_caught := false;
  begin
    update public.sba_account_deletion_requests
       set user_id = v_h1
     where idempotency_key = v_h1_idem;
  exception when check_violation then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [Constraint 4b]: UPDATE completed row to non-null user_id was NOT rejected';
  end if;
  v_asserts := v_asserts + 1;

  -- 4c. Reject INSERT completed row with invalid/malformed user_id_hash
  v_caught := false;
  begin
    insert into public.sba_account_deletion_requests (
      user_id, user_id_hash, idempotency_key, status
    ) values (
      null, 'not-a-valid-sha256', gen_random_uuid(), 'completed'
    );
  exception when check_violation then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [Constraint 4c]: INSERT completed row with malformed user_id_hash was NOT rejected';
  end if;
  v_asserts := v_asserts + 1;

  -- 4d. Reject INSERT completed row with NULL user_id_hash
  v_caught := false;
  begin
    insert into public.sba_account_deletion_requests (
      user_id, user_id_hash, idempotency_key, status
    ) values (
      null, null, gen_random_uuid(), 'completed'
    );
  exception when not_null_violation or check_violation then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [Constraint 4d]: INSERT completed row with NULL user_id_hash was NOT rejected';
  end if;
  v_asserts := v_asserts + 1;

  -- 4e. Reject INSERT reconciliation_required row with NULL user_id
  v_caught := false;
  begin
    insert into public.sba_account_deletion_requests (
      user_id, user_id_hash, idempotency_key, status
    ) values (
      null, v_h4_hash, gen_random_uuid(), 'reconciliation_required'
    );
  exception when check_violation then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [Constraint 4e]: INSERT reconciliation_required row with NULL user_id was NOT rejected';
  end if;
  v_asserts := v_asserts + 1;

  raise notice 'PASS [MIG-09-4]: Tightened completed-state CHECK constraint enforced across all 5 negative cases.';

  -- =========================================================================
  -- 5. Post-completion idempotency, stale-JWT blocking & signed-out receipt
  --    on the MIG-09-scrubbed historical records
  -- =========================================================================
  -- 5a. Stale-JWT blocking via sba_is_account_access_blocked
  if public.sba_is_account_access_blocked(v_h1) is not true then
    raise exception 'MIG-09 FAIL [5a]: scrubbed historical H1 is no longer access-blocked';
  end if;
  if public.sba_is_account_access_blocked(v_h2) is not true then
    raise exception 'MIG-09 FAIL [5a]: scrubbed historical H2 is no longer access-blocked';
  end if;
  if public.sba_is_account_access_blocked(v_h3) is not true or public.sba_is_account_access_blocked(v_h4) is not true then
    raise exception 'MIG-09 FAIL [5a]: pending H3/H4 must remain access-blocked';
  end if;
  if public.sba_is_account_access_blocked(v_h5) is not false then
    raise exception 'MIG-09 FAIL [5a]: unaffected active user H5 was falsely blocked';
  end if;
  v_asserts := v_asserts + 5;

  -- 5b. Post-completion idempotency replay for scrubbed H1 & cross-user 42501 rejection
  set local role service_role;
  v_res := public.sba_rpc_execute_consumer_deletion_purge(v_h1, v_h1_idem);
  if (v_res->>'completed')::boolean <> true
     or (v_res->>'idempotentReplay')::boolean <> true
     or v_res->>'status' <> 'completed' then
    raise exception 'MIG-09 FAIL [5b]: historical scrubbed H1 idempotency replay failed: %', v_res;
  end if;
  v_asserts := v_asserts + 3;

  v_caught := false;
  begin
    perform public.sba_rpc_execute_consumer_deletion_purge(v_h5, v_h1_idem);
  exception when insufficient_privilege then
    v_caught := true;
  end;
  if not v_caught then
    raise exception 'MIG-09 FAIL [5b]: cross-user idempotency collision on scrubbed H1 was NOT rejected with 42501';
  end if;
  v_asserts := v_asserts + 1;

  -- 5c. Signed-out receipt verification & reconcilable lookup on scrubbed H1
  v_res := public.sba_rpc_lookup_reconcilable_deletion(v_h1_receipt_token, v_h1_idem);
  if (v_res->>'found')::boolean <> true
     or (v_res->>'completed')::boolean <> true
     or v_res->>'status' <> 'completed'
     or (v_res->>'userId') is not null then
    raise exception 'MIG-09 FAIL [5c]: lookup_reconcilable_deletion on scrubbed H1 returned %', v_res;
  end if;
  v_asserts := v_asserts + 4;

  reset role;
  v_res := public.sba_check_deletion_receipt_status(v_h1_receipt_token);
  if (v_res->>'found')::boolean <> true
     or v_res->>'status' <> 'completed'
     or v_res->>'notificationStatus' <> 'not_applicable' then
    raise exception 'MIG-09 FAIL [5c]: signed-out receipt check on scrubbed H1 returned %', v_res;
  end if;
  v_asserts := v_asserts + 3;

  raise notice 'PASS [MIG-09-5]: Stale-JWT blocking, post-completion idempotency replay, cross-user 42501 rejection, and signed-out receipt verification verified on scrubbed historical records.';

  -- =========================================================================
  -- 6. Full row_to_json sweep: zero raw H1 or H2 UUIDs remain anywhere
  -- =========================================================================
  select coalesce(string_agg(row_to_json(t)::text, E'\n'), '')
    into v_dump
    from public.sba_account_deletion_requests t;
  if position(v_h1::text in v_dump) > 0 or position(v_h2::text in v_dump) > 0 then
    raise exception 'MIG-09 FAIL [6]: raw H1 or H2 UUID leaked in sba_account_deletion_requests';
  end if;
  v_asserts := v_asserts + 2;

  select coalesce(string_agg(row_to_json(t)::text, E'\n'), '')
    into v_dump
    from public.sba_account_access_blocks t;
  if position(v_h1::text in v_dump) > 0 or position(v_h2::text in v_dump) > 0 then
    raise exception 'MIG-09 FAIL [6]: raw H1 or H2 UUID leaked in sba_account_access_blocks';
  end if;
  v_asserts := v_asserts + 2;

  raise notice 'PASS [MIG-09-6]: Zero raw H1/H2 UUIDs remain in sba_account_deletion_requests or sba_account_access_blocks.';
  raise notice 'MIG-09 HISTORICAL SCRUB TEST COMPLETE: % explicit SQL assertions passed, 0 failures.', v_asserts;
end;
$$;
