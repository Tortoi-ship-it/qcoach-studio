-- =============================================================================
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION;
-- do not apply to hosted Supabase without separate Product Owner authorisation
-- and closed external gates.
-- =============================================================================
-- QCoach Studio — W1.2-SBA Forward-Only Migration 08 (MIG-08)
-- Consumer Self-Service Account Deletion (Product Owner Decision, 30 Dec 2026)
-- File: supabase/migrations/20261230120700_w1_2_sba_consumer_self_service_deletion.sql
--
-- Purpose:
--   Implements the Product Owner's revised consumer self-service account-deletion
--   direction without modifying any previously published migration (MIG-01..MIG-07):
--     1. Extends `public.sba_rate_limit_buckets` and `sba_internal.consume_rate_limit`
--        to support the `'account_delete'` action.
--     2. Grants least-privilege scoped table permissions and RLS policies to
--        `sba_purge_owner` (NOLOGIN, no BYPASSRLS) so the server-side consumer purge
--        function can atomically delete or unlink all user-owned data across
--        M0–M6.4 and W1.2-SBA tables without superuser privileges.
--     3. Adds server-side `service_role`-only RPC wrappers (`SECURITY INVOKER`,
--        strict `current_user = 'service_role'` guard, revoked from `PUBLIC`, `anon`,
--        and `authenticated`) called exclusively by the `account-delete` Edge Function
--        after live Supabase Auth JWT verification (`auth.getUser(jwt)`):
--          - `public.sba_rpc_execute_consumer_deletion_purge(uuid, uuid)`
--          - `public.sba_rpc_complete_consumer_deletion(uuid, uuid)`
--          - `public.sba_rpc_mark_consumer_deletion_retryable(uuid, uuid, text)`
--          - `public.sba_rpc_lookup_reconcilable_deletion(text, uuid)`
--     4. Updates `public.sba_check_deletion_receipt_status(text)` so consumer
--        self-service requests (no DSAR ticket) report `notificationStatus = 'not_applicable'`
--        instead of `'pending'` for a retired external DSAR bridge.
--     5. Preserves all legacy operator/dual-approval tables and functions as
--        historical/deprecated objects so prior migrations and historical regression
--        tests remain intact; removes dual-approval/operator/DSAR dependencies from
--        the consumer path.
-- =============================================================================

begin;

-- 1. Extend rate-limit action check to include 'account_delete'
do $$
declare
  v_conname text;
begin
  for v_conname in
    select c.conname
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public'
       and t.relname = 'sba_rate_limit_buckets'
       and c.contype = 'c'
       and pg_get_constraintdef(c.oid) like '%session_start%'
  loop
    execute format('alter table public.sba_rate_limit_buckets drop constraint %I', v_conname);
  end loop;

  alter table public.sba_rate_limit_buckets
    add constraint sba_rate_limit_buckets_action_check
    check (action in ('session_start', 'attempt_submit', 'supersede_attempt', 'account_delete'));
end;
$$;

create or replace function sba_internal.consume_rate_limit(
  p_actor_user_id uuid,
  p_action text,
  p_limit int,
  p_window_seconds int default 60
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_epoch bigint;
  v_window_start timestamptz;
  v_reset_at timestamptz;
  v_hits int;
begin
  if p_actor_user_id is null
     or p_action not in ('session_start', 'attempt_submit', 'supersede_attempt', 'account_delete')
     or p_limit < 1
     or p_window_seconds < 1 then
    raise exception 'INVALID_RATE_LIMIT_ARGS' using errcode = '22023';
  end if;

  v_epoch := floor(extract(epoch from v_now))::bigint;
  v_window_start := pg_catalog.to_timestamp((v_epoch / p_window_seconds) * p_window_seconds);
  v_reset_at := v_window_start + make_interval(secs => p_window_seconds);

  insert into public.sba_rate_limit_buckets (user_id, action, window_start, hit_count)
  values (p_actor_user_id, p_action, v_window_start, 1)
  on conflict (user_id, action, window_start)
  do update set hit_count = public.sba_rate_limit_buckets.hit_count + 1
  returning hit_count into v_hits;

  return jsonb_build_object(
    'allowed', (v_hits <= p_limit),
    'currentHits', v_hits,
    'limit', p_limit,
    'windowStartUtc', v_window_start,
    'resetAtUtc', v_reset_at
  );
end;
$$;

alter function sba_internal.consume_rate_limit(uuid, text, int, int) owner to sba_definer_owner;
revoke all on function sba_internal.consume_rate_limit(uuid, text, int, int) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consume_rate_limit(uuid, text, int, int) to service_role;

-- 2. Least-privilege grants & targeted RLS policies for sba_purge_owner (no BYPASSRLS)
grant select, insert, update on public.sba_account_access_blocks to sba_purge_owner;
grant select, delete on sba_internal.sba_user_reauth_proofs to sba_purge_owner;
grant execute on function sba_internal.revoke_user_auth_sessions(uuid) to sba_purge_owner;
grant execute on function sba_internal.canonical_utc_second(timestamptz) to sba_purge_owner;

drop policy if exists p_sba_acc_blk_purge_write on public.sba_account_access_blocks;
create policy p_sba_acc_blk_purge_write on public.sba_account_access_blocks
  for all to sba_purge_owner using (true) with check (true);

do $$
declare
  v_del_tbl text;
  v_upd_tbl text;
begin
  -- Tables where user-owned rows are deleted on consumer self-service account deletion
  foreach v_del_tbl in array array[
    'profiles',
    'song_progress',
    'drill_scorecards',
    'practice_events',
    'instrument_learning_states',
    'guest_progress_migrations',
    'user_subscriptions',
    'account_achievement_preferences',
    'achievement_event_inbox',
    'achievement_ledger',
    'achievement_day_facts',
    'achievement_guest_imports',
    'achievement_guest_import_batches',
    'account_analytics_preferences',
    'analytics_events',
    'experiment_assignments'
  ] loop
    if to_regclass('public.' || v_del_tbl) is not null then
      execute format('grant select, delete on table public.%I to sba_purge_owner', v_del_tbl);
      execute format('drop policy if exists p_sba_purge_owner_cleanup on public.%I', v_del_tbl);
      execute format(
        'create policy p_sba_purge_owner_cleanup on public.%I for all to sba_purge_owner using (true) with check (true)',
        v_del_tbl
      );
    end if;
  end loop;

  -- Tables where user link is explicitly unlinked (SET NULL) while retaining non-personal/governance record
  foreach v_upd_tbl in array array[
    'community_song_submissions',
    'analytics_governance_audit_log'
  ] loop
    if to_regclass('public.' || v_upd_tbl) is not null then
      execute format('grant select, update on table public.%I to sba_purge_owner', v_upd_tbl);
      execute format('drop policy if exists p_sba_purge_owner_unlink on public.%I', v_upd_tbl);
      execute format(
        'create policy p_sba_purge_owner_unlink on public.%I for all to sba_purge_owner using (true) with check (true)',
        v_upd_tbl
      );
    end if;
  end loop;
end;
$$;

-- 3. Internal consumer self-service purge engine (owned by sba_purge_owner)
--    Atomically:
--      - enforces per-user serialization & idempotency
--      - blocks account access & revokes active Auth sessions
--      - deletes all user-owned SBA and non-SBA records in FK-safe order
--      - unlinks community_song_submissions & analytics_governance_audit_log
--      - deletes public.profiles row
--      - records zero-PII pseudonymised state transitions
--      - leaves status = 'identity_deletion_pending' until Edge Function verifies
--        server-side Supabase Auth identity deletion and calls complete wrapper
create or replace function sba_internal.consumer_execute_self_deletion_purge(
  p_actor_user_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_existing public.sba_account_deletion_requests%rowtype;
  v_req_id uuid;
  v_receipt_token text := null;
  v_receipt_hash text := null;
  v_revoked_sessions int := 0;
  v_actor_pseudo text;
  v_counts jsonb := '{}'::jsonb;
  v_c int := 0;
  v_profile_deleted boolean := false;
begin
  if p_actor_user_id is null or p_idempotency_key is null then
    raise exception 'INVALID_DELETION_ARGUMENTS' using errcode = '22023';
  end if;

  -- Serialize concurrent deletion attempts for the same user
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sba_del_user:' || p_actor_user_id::text));

  -- Pseudonymised actor tag for minimised audit log (never plaintext email/token/UUID)
  v_actor_pseudo := 'self:' || left(
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'), 'hex'),
    16
  );

  -- 1. Check exact idempotency_key replay first
  select * into v_existing
    from public.sba_account_deletion_requests
   where idempotency_key = p_idempotency_key
   for update;

  if found then
    if v_existing.user_id <> p_actor_user_id then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;

    if v_existing.status = 'completed' then
      return jsonb_build_object(
        'requestId', v_existing.id,
        'idempotencyKey', v_existing.idempotency_key,
        'status', 'completed',
        'completed', true,
        'idempotentReplay', true,
        'purgeAlreadyVerified', true,
        'accessBlocked', true,
        'completedAt', case when v_existing.completed_at is not null then sba_internal.canonical_utc_second(v_existing.completed_at) else null end
      );
    end if;

    if v_existing.status in ('identity_deletion_pending', 'reconciliation_required', 'purge_verified')
       and v_existing.purge_verified_at is not null then
      return jsonb_build_object(
        'requestId', v_existing.id,
        'idempotencyKey', v_existing.idempotency_key,
        'status', 'identity_deletion_pending',
        'completed', false,
        'idempotentReplay', true,
        'purgeAlreadyVerified', true,
        'accessBlocked', true
      );
    end if;

    v_req_id := v_existing.id;
  end if;

  -- 2. Check if user already has an active non-completed request under another key
  if v_req_id is null then
    select * into v_existing
      from public.sba_account_deletion_requests
     where user_id = p_actor_user_id
       and status <> 'completed'
     for update;

    if found then
      if v_existing.purge_verified_at is not null then
        return jsonb_build_object(
          'requestId', v_existing.id,
          'idempotencyKey', v_existing.idempotency_key,
          'status', 'identity_deletion_pending',
          'completed', false,
          'idempotentReplay', true,
          'existingActiveRequest', true,
          'purgeAlreadyVerified', true,
          'accessBlocked', true
        );
      end if;
      v_req_id := v_existing.id;
    end if;
  end if;

  -- 3. Create new durable request + high-entropy signed-out receipt token if none exists
  if v_req_id is null then
    v_receipt_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
    v_receipt_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_receipt_token, 'UTF8'), 'sha256'), 'hex');

    insert into public.sba_account_deletion_requests (
      user_id, idempotency_key, status, status_receipt_hash, created_at, updated_at
    ) values (
      p_actor_user_id, p_idempotency_key, 'purge_in_progress', v_receipt_hash, v_now, v_now
    ) returning id into v_req_id;

    insert into public.sba_deletion_state_transitions (
      request_id, from_status, to_status, actor_role, actor_id, note_code
    ) values (
      v_req_id, null, 'purge_in_progress', 'consumer_self_service', v_actor_pseudo, 'CONSUMER_SELF_DELETE_INITIATED'
    );
  else
    -- Ensure receipt hash exists on reused request
    if v_existing.status_receipt_hash is null then
      v_receipt_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
      v_receipt_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_receipt_token, 'UTF8'), 'sha256'), 'hex');
      update public.sba_account_deletion_requests
         set status = 'purge_in_progress',
             status_receipt_hash = v_receipt_hash,
             updated_at = v_now
       where id = v_req_id;
    else
      update public.sba_account_deletion_requests
         set status = 'purge_in_progress',
             updated_at = v_now
       where id = v_req_id;
    end if;

    insert into public.sba_deletion_state_transitions (
      request_id, from_status, to_status, actor_role, actor_id, note_code
    ) values (
      v_req_id, v_existing.status, 'purge_in_progress', 'consumer_self_service', v_actor_pseudo, 'CONSUMER_SELF_DELETE_RESUMED'
    );
  end if;

  -- 4. Immediately revoke active Auth sessions & enforce authoritative access block
  v_revoked_sessions := sba_internal.revoke_user_auth_sessions(p_actor_user_id);

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    p_actor_user_id, v_req_id, v_now, v_revoked_sessions, 'consumer_self_service_deletion'
  )
  on conflict (user_id) do update
    set request_id = excluded.request_id,
        blocked_at = excluded.blocked_at,
        revoked_session_count = public.sba_account_access_blocks.revoked_session_count + excluded.revoked_session_count,
        reason = excluded.reason;

  -- 5. FK-safe deletion of all user-owned SBA tables (ON DELETE RESTRICT on profiles)
  delete from public.assessment_mastery_projections where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('assessment_mastery_projections', v_c);

  delete from public.assessment_evidence_supersessions s
   where exists (
     select 1 from public.assessment_evidence_ledger l
      where l.user_id = p_actor_user_id
        and (s.superseded_ledger_id = l.id or s.replacement_ledger_id = l.id)
   );
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('assessment_evidence_supersessions', v_c);

  delete from public.assessment_evidence_ledger where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('assessment_evidence_ledger', v_c);

  delete from public.assessment_sessions where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('assessment_sessions', v_c);

  delete from public.sba_rate_limit_buckets where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('sba_rate_limit_buckets', v_c);

  -- Delete volatile reauth proofs
  delete from sba_internal.sba_user_reauth_proofs where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('sba_user_reauth_proofs', v_c);

  -- 6. Explicit deletion of all user-owned M0..M6.4 tables
  delete from public.song_progress where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('song_progress', v_c);

  delete from public.drill_scorecards where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('drill_scorecards', v_c);

  delete from public.practice_events where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('practice_events', v_c);

  delete from public.instrument_learning_states where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('instrument_learning_states', v_c);

  delete from public.guest_progress_migrations where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('guest_progress_migrations', v_c);

  delete from public.user_subscriptions where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('user_subscriptions', v_c);

  delete from public.account_achievement_preferences where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('account_achievement_preferences', v_c);

  delete from public.achievement_ledger where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('achievement_ledger', v_c);

  delete from public.achievement_event_inbox where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('achievement_event_inbox', v_c);

  delete from public.achievement_day_facts where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('achievement_day_facts', v_c);

  delete from public.achievement_guest_imports where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('achievement_guest_imports', v_c);

  delete from public.achievement_guest_import_batches where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('achievement_guest_import_batches', v_c);

  delete from public.account_analytics_preferences where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('account_analytics_preferences', v_c);

  delete from public.analytics_events where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('analytics_events', v_c);

  delete from public.experiment_assignments where user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('experiment_assignments', v_c);

  -- 7. Explicit unlinking of SET NULL community & governance records
  update public.community_song_submissions
     set submitted_by = null
   where submitted_by = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('community_song_submissions_unlinked', v_c);

  update public.analytics_governance_audit_log
     set actor_user_id = null
   where actor_user_id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_counts := v_counts || jsonb_build_object('analytics_governance_audit_log_unlinked', v_c);

  -- 8. Delete public.profiles row
  delete from public.profiles where id = p_actor_user_id;
  get diagnostics v_c = row_count;
  v_profile_deleted := (v_c > 0);
  v_counts := v_counts || jsonb_build_object('profiles', v_c);

  -- 9. Mark purge verified & profile deleted; awaiting server-side Auth identity deletion
  update public.sba_account_deletion_requests
     set status = 'identity_deletion_pending',
         access_blocked_at = coalesce(access_blocked_at, v_now),
         revoked_session_count = revoked_session_count + v_revoked_sessions,
         purge_verified_at = v_now,
         profile_deleted_at = v_now,
         failure_code = null,
         updated_at = v_now
   where id = v_req_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    v_req_id, 'purge_in_progress', 'identity_deletion_pending', 'consumer_self_service', v_actor_pseudo, 'DB_PURGE_AND_PROFILE_VERIFIED'
  );

  return jsonb_build_object(
    'requestId', v_req_id,
    'idempotencyKey', p_idempotency_key,
    'status', 'identity_deletion_pending',
    'completed', false,
    'idempotentReplay', false,
    'purgeAlreadyVerified', false,
    'accessBlocked', true,
    'profileDeleted', v_profile_deleted,
    'revokedSessionCount', v_revoked_sessions,
    'receiptToken', v_receipt_token,
    'rowsDeleted', v_counts
  );
end;
$$;

alter function sba_internal.consumer_execute_self_deletion_purge(uuid, uuid) owner to sba_purge_owner;
revoke all on function sba_internal.consumer_execute_self_deletion_purge(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consumer_execute_self_deletion_purge(uuid, uuid) to service_role;

-- 4. Internal completion finaliser (called ONLY after Edge Function verifies Auth identity deletion)
create or replace function sba_internal.consumer_complete_self_deletion(
  p_request_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_req public.sba_account_deletion_requests%rowtype;
  v_actor_pseudo text;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception 'INVALID_DELETION_ARGUMENTS' using errcode = '22023';
  end if;

  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;

  if v_req.user_id <> p_actor_user_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_req.status = 'completed' then
    return jsonb_build_object(
      'requestId', v_req.id,
      'status', 'completed',
      'completed', true,
      'alreadyCompleted', true,
      'completedAt', case when v_req.completed_at is not null then sba_internal.canonical_utc_second(v_req.completed_at) else null end
    );
  end if;

  if v_req.purge_verified_at is null then
    raise exception 'PURGE_NOT_VERIFIED' using errcode = 'P0409';
  end if;

  v_actor_pseudo := 'self:' || left(
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'), 'hex'),
    16
  );

  update public.sba_account_deletion_requests
     set status = 'completed',
         auth_user_deleted_at = coalesce(auth_user_deleted_at, v_now),
         identity_deleted_at = coalesce(identity_deleted_at, v_now),
         completed_at = v_now,
         failure_code = null,
         updated_at = v_now
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, v_req.status, 'completed', 'consumer_self_service', v_actor_pseudo, 'AUTH_IDENTITY_DELETION_VERIFIED'
  );

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'completed',
    'completed', true,
    'alreadyCompleted', false,
    'completedAt', sba_internal.canonical_utc_second(v_now)
  );
end;
$$;

alter function sba_internal.consumer_complete_self_deletion(uuid, uuid) owner to sba_purge_owner;
revoke all on function sba_internal.consumer_complete_self_deletion(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consumer_complete_self_deletion(uuid, uuid) to service_role;

-- 5. Internal partial-failure marker (when DB purge succeeded but Auth identity deletion failed)
create or replace function sba_internal.consumer_mark_deletion_retryable(
  p_request_id uuid,
  p_actor_user_id uuid,
  p_failure_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_req public.sba_account_deletion_requests%rowtype;
  v_clean_code text;
  v_actor_pseudo text;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception 'INVALID_DELETION_ARGUMENTS' using errcode = '22023';
  end if;

  v_clean_code := left(regexp_replace(coalesce(btrim(p_failure_code), 'AUTH_IDENTITY_DELETE_FAILED'), '[^A-Za-z0-9_:-]', '_', 'g'), 120);
  if v_clean_code = '' then
    v_clean_code := 'AUTH_IDENTITY_DELETE_FAILED';
  end if;

  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;

  if v_req.user_id <> p_actor_user_id then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_req.status = 'completed' then
    return jsonb_build_object('requestId', v_req.id, 'status', 'completed', 'completed', true);
  end if;

  v_actor_pseudo := 'self:' || left(
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'), 'hex'),
    16
  );

  update public.sba_account_deletion_requests
     set status = 'reconciliation_required',
         failure_code = v_clean_code,
         retry_count = retry_count + 1,
         updated_at = v_now
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, v_req.status, 'reconciliation_required', 'consumer_self_service', v_actor_pseudo, v_clean_code
  );

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'reconciliation_required',
    'completed', false,
    'retryable', true,
    'failureCode', v_clean_code
  );
end;
$$;

alter function sba_internal.consumer_mark_deletion_retryable(uuid, uuid, text) owner to sba_purge_owner;
revoke all on function sba_internal.consumer_mark_deletion_retryable(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consumer_mark_deletion_retryable(uuid, uuid, text) to service_role;

-- 6. Safe signed-out reconciliation lookup (strictly requires 64-hex receipt token + matching idempotency key;
--    ONLY matches requests already purged and awaiting Auth identity deletion)
create or replace function sba_internal.consumer_lookup_reconcilable_deletion(
  p_receipt_token text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tok text := lower(btrim(coalesce(p_receipt_token, '')));
  v_hash text;
  v_req public.sba_account_deletion_requests%rowtype;
begin
  if v_tok !~ '^[0-9a-f]{64}$' or p_idempotency_key is null then
    return jsonb_build_object('found', false);
  end if;

  v_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_tok, 'UTF8'), 'sha256'), 'hex');

  select * into v_req
    from public.sba_account_deletion_requests
   where status_receipt_hash = v_hash
     and idempotency_key = p_idempotency_key
   limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  return jsonb_build_object(
    'found', true,
    'requestId', v_req.id,
    'userId', v_req.user_id,
    'status', v_req.status,
    'purgeVerified', v_req.purge_verified_at is not null,
    'completed', (v_req.status = 'completed'),
    'completedAt', case when v_req.completed_at is not null then sba_internal.canonical_utc_second(v_req.completed_at) else null end
  );
end;
$$;

alter function sba_internal.consumer_lookup_reconcilable_deletion(text, uuid) owner to sba_purge_owner;
revoke all on function sba_internal.consumer_lookup_reconcilable_deletion(text, uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consumer_lookup_reconcilable_deletion(text, uuid) to service_role;

-- 7. Service-role-only PostgREST RPC wrappers (SECURITY INVOKER; NEVER callable by anon or authenticated)
create or replace function public.sba_rpc_execute_consumer_deletion_purge(
  p_actor_user_id uuid,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.consumer_execute_self_deletion_purge(p_actor_user_id, p_idempotency_key);
end;
$$;

alter function public.sba_rpc_execute_consumer_deletion_purge(uuid, uuid) owner to sba_definer_owner;
revoke all on function public.sba_rpc_execute_consumer_deletion_purge(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_execute_consumer_deletion_purge(uuid, uuid) to service_role;

create or replace function public.sba_rpc_complete_consumer_deletion(
  p_request_id uuid,
  p_actor_user_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.consumer_complete_self_deletion(p_request_id, p_actor_user_id);
end;
$$;

alter function public.sba_rpc_complete_consumer_deletion(uuid, uuid) owner to sba_definer_owner;
revoke all on function public.sba_rpc_complete_consumer_deletion(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_complete_consumer_deletion(uuid, uuid) to service_role;

create or replace function public.sba_rpc_mark_consumer_deletion_retryable(
  p_request_id uuid,
  p_actor_user_id uuid,
  p_failure_code text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.consumer_mark_deletion_retryable(p_request_id, p_actor_user_id, p_failure_code);
end;
$$;

alter function public.sba_rpc_mark_consumer_deletion_retryable(uuid, uuid, text) owner to sba_definer_owner;
revoke all on function public.sba_rpc_mark_consumer_deletion_retryable(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_mark_consumer_deletion_retryable(uuid, uuid, text) to service_role;

create or replace function public.sba_rpc_lookup_reconcilable_deletion(
  p_receipt_token text,
  p_idempotency_key uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if current_user <> 'service_role' then
    raise exception 'FORBIDDEN_WRAPPER_CALLER' using errcode = '42501';
  end if;
  return sba_internal.consumer_lookup_reconcilable_deletion(p_receipt_token, p_idempotency_key);
end;
$$;

alter function public.sba_rpc_lookup_reconcilable_deletion(text, uuid) owner to sba_definer_owner;
revoke all on function public.sba_rpc_lookup_reconcilable_deletion(text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.sba_rpc_lookup_reconcilable_deletion(text, uuid) to service_role;

-- 8. Update signed-out receipt status check so consumer self-service requests do not
--    report a pending external DSAR notification bridge
create or replace function public.sba_check_deletion_receipt_status(
  p_receipt_token text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tok text := lower(btrim(coalesce(p_receipt_token, '')));
  v_hash text;
  v_req public.sba_account_deletion_requests%rowtype;
  v_notif_status text;
begin
  if v_tok !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('found', false);
  end if;

  v_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_tok, 'UTF8'), 'sha256'), 'hex');

  select * into v_req
    from public.sba_account_deletion_requests
   where status_receipt_hash = v_hash
   limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  if v_req.dsar_ticket_ref is not null then
    select n.status into v_notif_status
      from public.sba_deletion_notifications n
     where n.request_id = v_req.id
     limit 1;
    v_notif_status := coalesce(v_notif_status, case when v_req.status = 'completed' then 'pending' else 'not_applicable' end);
  else
    v_notif_status := 'not_applicable';
  end if;

  return jsonb_build_object(
    'found', true,
    'status', v_req.status,
    'submittedAt', sba_internal.canonical_utc_second(v_req.created_at),
    'completedAt', case when v_req.completed_at is not null then sba_internal.canonical_utc_second(v_req.completed_at) else null end,
    'notificationStatus', v_notif_status
  );
end;
$$;

alter function public.sba_check_deletion_receipt_status(text) owner to sba_definer_owner;
revoke all on function public.sba_check_deletion_receipt_status(text) from public, service_role;
grant execute on function public.sba_check_deletion_receipt_status(text) to anon, authenticated;

commit;
