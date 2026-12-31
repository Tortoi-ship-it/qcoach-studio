-- =============================================================================
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION;
-- do not apply to hosted Supabase without separate Product Owner authorisation
-- and closed external gates.
-- =============================================================================
-- QCoach Studio — W1.2-SBA Forward-Only Migration 09 (MIG-09)
-- Post-Completion Identifier Pseudonymisation for Consumer Self-Service Deletion
-- File: supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql
--
-- Purpose:
--   Eliminates raw user UUID retention in `public.sba_account_deletion_requests`
--   and `public.sba_account_access_blocks` once consumer self-service deletion
--   reaches terminal `completed` status, while preserving:
--     1. Pending-deletion security: `user_id` remains NOT NULL while
--        `status <> 'completed'`, preserving `idx_sba_del_req_one_active_per_user`,
--        active reconciliation, and immediate session/access blocking.
--     2. Post-completion stale-JWT access blocking: `sba_account_access_blocks`
--        retains a 64-hex SHA-256 `user_id_hash` pseudonym with `user_id = NULL`,
--        and `public.sba_is_account_access_blocked(uuid)` checks both `user_id`
--        (pending) and `user_id_hash` (completed).
--     3. Post-completion idempotency: `sba_account_deletion_requests` retains
--        `user_id_hash` (64-hex SHA-256) with `user_id = NULL`; replaying
--        `idempotency_key` verifies ownership against `user_id_hash` and blocks
--        cross-account collisions (`42501 FORBIDDEN`).
--     4. Post-completion signed-out receipt verification:
--        `sba_check_deletion_receipt_status(text)` and
--        `sba_rpc_lookup_reconcilable_deletion(text, uuid)` continue operating on
--        `status_receipt_hash` without requiring any retained raw user UUID.
--
-- Governance Note:
--   Retained post-completion records contain ZERO raw user UUIDs, ZERO emails,
--   ZERO plaintext receipt tokens, and ZERO JWTs/secrets. They retain SHA-256
--   pseudonyms (`user_id_hash`, `status_receipt_hash`, `self:<16-hex>`) strictly
--   for idempotency, stale-JWT access blocking, and receipt verification. Exact
--   retention duration and pseudonymisation policy remain OPEN for Counsel/Privacy
--   and Product Owner approval.
-- =============================================================================

begin;

-- 1. Add SHA-256 pseudonym column & backfill all existing deletion requests
alter table public.sba_account_deletion_requests
  add column if not exists user_id_hash text
  check (user_id_hash is null or user_id_hash ~ '^[0-9a-f]{64}$');

update public.sba_account_deletion_requests
   set user_id_hash = pg_catalog.encode(
         extensions.digest(pg_catalog.convert_to(user_id::text, 'UTF8'), 'sha256'),
         'hex'
       )
 where user_id is not null
   and (user_id_hash is null or user_id_hash !~ '^[0-9a-f]{64}$');

alter table public.sba_account_deletion_requests
  alter column user_id drop not null;

create index if not exists idx_sba_del_req_user_id_hash
  on public.sba_account_deletion_requests (user_id_hash);

-- Auto-populate user_id_hash whenever user_id is provided on insert/update
create or replace function sba_internal.populate_deletion_user_id_hash()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and (new.user_id_hash is null or new.user_id_hash !~ '^[0-9a-f]{64}$') then
    new.user_id_hash := pg_catalog.encode(
      extensions.digest(pg_catalog.convert_to(new.user_id::text, 'UTF8'), 'sha256'),
      'hex'
    );
  end if;
  return new;
end;
$$;

alter function sba_internal.populate_deletion_user_id_hash() owner to sba_definer_owner;

drop trigger if exists trg_sba_del_req_populate_hash on public.sba_account_deletion_requests;
create trigger trg_sba_del_req_populate_hash
  before insert or update on public.sba_account_deletion_requests
  for each row execute function sba_internal.populate_deletion_user_id_hash();

-- 2. Upgrade `public.sba_account_access_blocks` to support surrogate PK + `user_id_hash`,
--    backfill hashes for all existing access-block records, and allow NULL `user_id`
--    so completed blocks can be scrubbed while stale-JWT blocking remains 100% enforced.
alter table public.sba_account_access_blocks
  add column if not exists block_id uuid not null default gen_random_uuid();

alter table public.sba_account_access_blocks
  add column if not exists user_id_hash text
  check (user_id_hash ~ '^[0-9a-f]{64}$');

update public.sba_account_access_blocks
   set user_id_hash = pg_catalog.encode(
         extensions.digest(pg_catalog.convert_to(user_id::text, 'UTF8'), 'sha256'),
         'hex'
       )
 where user_id is not null
   and (user_id_hash is null or user_id_hash !~ '^[0-9a-f]{64}$');

alter table public.sba_account_access_blocks
  alter column user_id_hash set not null;

do $$
begin
  if exists (
    select 1
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
     where n.nspname = 'public'
       and t.relname = 'sba_account_access_blocks'
       and c.conname = 'sba_account_access_blocks_pkey'
       and pg_get_constraintdef(c.oid) like '%(user_id)%'
  ) then
    alter table public.sba_account_access_blocks drop constraint sba_account_access_blocks_pkey;
    alter table public.sba_account_access_blocks add primary key (block_id);
  end if;
end;
$$;

alter table public.sba_account_access_blocks
  alter column user_id drop not null;

do $$
begin
  if not exists (
    select 1
      from pg_constraint
     where conname = 'sba_account_access_blocks_user_id_key'
       and conrelid = 'public.sba_account_access_blocks'::regclass
  ) then
    alter table public.sba_account_access_blocks
      add constraint sba_account_access_blocks_user_id_key unique (user_id);
  end if;

  if not exists (
    select 1
      from pg_constraint
     where conname = 'sba_account_access_blocks_user_id_hash_key'
       and conrelid = 'public.sba_account_access_blocks'::regclass
  ) then
    alter table public.sba_account_access_blocks
      add constraint sba_account_access_blocks_user_id_hash_key unique (user_id_hash);
  end if;
end;
$$;

drop trigger if exists trg_sba_acc_blk_populate_hash on public.sba_account_access_blocks;
create trigger trg_sba_acc_blk_populate_hash
  before insert or update on public.sba_account_access_blocks
  for each row execute function sba_internal.populate_deletion_user_id_hash();

-- 2b. Historical scrub: remove raw `user_id` UUIDs from ALL previously completed
--     access-block records (preserving `user_id` for any pending or reconciliation-required
--     request) and from ALL previously completed deletion requests.
update public.sba_account_access_blocks b
   set user_id = null
 where b.user_id is not null
   and exists (
     select 1
       from public.sba_account_deletion_requests r
      where r.status = 'completed'
        and (
          b.request_id = r.id
          or (r.user_id is not null and b.user_id = r.user_id)
          or (r.user_id_hash is not null and b.user_id_hash = r.user_id_hash)
        )
   )
   and not exists (
     select 1
       from public.sba_account_deletion_requests active_r
      where active_r.status <> 'completed'
        and (
          (active_r.user_id is not null and active_r.user_id = b.user_id)
          or (active_r.user_id_hash is not null and active_r.user_id_hash = b.user_id_hash)
        )
   );

update public.sba_account_deletion_requests
   set user_id = null
 where status = 'completed'
   and user_id is not null
   and user_id_hash ~ '^[0-9a-f]{64}$';

-- 2c. Tighten completed-state constraint:
--     - Every row must carry a valid 64-hex SHA-256 `user_id_hash`.
--     - Non-completed rows (pending, identity_deletion_pending, reconciliation_required, etc.)
--       MUST retain `user_id IS NOT NULL`.
--     - Completed rows MUST have `user_id IS NULL` and a valid 64-hex `user_id_hash`.
alter table public.sba_account_deletion_requests
  alter column user_id_hash set not null;

alter table public.sba_account_deletion_requests
  drop constraint if exists sba_del_req_user_id_presence_check;

alter table public.sba_account_deletion_requests
  add constraint sba_del_req_user_id_presence_check
  check (
    (status <> 'completed' and user_id is not null and user_id_hash ~ '^[0-9a-f]{64}$')
    or (status = 'completed' and user_id is null and user_id_hash ~ '^[0-9a-f]{64}$')
  );

-- 3. Update `public.sba_is_account_access_blocked(uuid)` to check BOTH `user_id`
--    (pending deletion) AND `user_id_hash` (post-completion pseudonymised block)
create or replace function public.sba_is_account_access_blocked(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p_user_id is null then false
    else exists (
      select 1
        from public.sba_account_access_blocks
       where user_id = p_user_id
          or user_id_hash = pg_catalog.encode(
               extensions.digest(pg_catalog.convert_to(p_user_id::text, 'UTF8'), 'sha256'),
               'hex'
             )
    )
  end;
$$;

alter function public.sba_is_account_access_blocked(uuid) owner to sba_definer_owner;
revoke all on function public.sba_is_account_access_blocked(uuid) from public;
grant execute on function public.sba_is_account_access_blocked(uuid) to anon, authenticated, service_role, sba_definer_owner, sba_purge_owner;

-- 4. Update `sba_internal.consumer_execute_self_deletion_purge` to populate
--    `user_id_hash` and verify post-completion idempotency ownership via `user_id_hash`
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
  v_user_hash text;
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

  -- 64-hex SHA-256 pseudonym & 16-hex transition tag (never plaintext email/token/UUID)
  v_user_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'),
    'hex'
  );
  v_actor_pseudo := 'self:' || left(v_user_hash, 16);

  -- 1. Check exact idempotency_key replay first (supports post-completion NULL user_id via user_id_hash)
  select * into v_existing
    from public.sba_account_deletion_requests
   where idempotency_key = p_idempotency_key
   for update;

  if found then
    if (v_existing.user_id is not null and v_existing.user_id <> p_actor_user_id)
       or (v_existing.user_id is null and v_existing.user_id_hash is distinct from v_user_hash) then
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
      user_id, user_id_hash, idempotency_key, status, status_receipt_hash, created_at, updated_at
    ) values (
      p_actor_user_id, v_user_hash, p_idempotency_key, 'purge_in_progress', v_receipt_hash, v_now, v_now
    ) returning id into v_req_id;

    insert into public.sba_deletion_state_transitions (
      request_id, from_status, to_status, actor_role, actor_id, note_code
    ) values (
      v_req_id, null, 'purge_in_progress', 'consumer_self_service', v_actor_pseudo, 'CONSUMER_SELF_DELETE_INITIATED'
    );
  else
    if v_existing.status_receipt_hash is null then
      v_receipt_token := pg_catalog.encode(extensions.gen_random_bytes(32), 'hex');
      v_receipt_hash := pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_receipt_token, 'UTF8'), 'sha256'), 'hex');
      update public.sba_account_deletion_requests
         set status = 'purge_in_progress',
             user_id_hash = coalesce(user_id_hash, v_user_hash),
             status_receipt_hash = v_receipt_hash,
             updated_at = v_now
       where id = v_req_id;
    else
      update public.sba_account_deletion_requests
         set status = 'purge_in_progress',
             user_id_hash = coalesce(user_id_hash, v_user_hash),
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
    user_id, user_id_hash, request_id, blocked_at, revoked_session_count, reason
  ) values (
    p_actor_user_id, v_user_hash, v_req_id, v_now, v_revoked_sessions, 'consumer_self_service_deletion'
  )
  on conflict (user_id_hash) do update
    set user_id = excluded.user_id,
        request_id = excluded.request_id,
        blocked_at = excluded.blocked_at,
        revoked_session_count = public.sba_account_access_blocks.revoked_session_count + excluded.revoked_session_count,
        reason = excluded.reason;

  -- 5. FK-safe deletion of all user-owned SBA tables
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

  -- 9. Mark purge verified & profile deleted; awaiting verified Auth identity deletion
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

-- 5. Update `sba_internal.consumer_complete_self_deletion` to scrub raw `user_id`
--    to NULL in BOTH `sba_account_deletion_requests` and `sba_account_access_blocks`
--    upon terminal completion, retaining only the SHA-256 `user_id_hash` pseudonym.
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
  v_user_hash text;
  v_actor_pseudo text;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception 'INVALID_DELETION_ARGUMENTS' using errcode = '22023';
  end if;

  v_user_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'),
    'hex'
  );
  v_actor_pseudo := 'self:' || left(v_user_hash, 16);

  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;

  if (v_req.user_id is not null and v_req.user_id <> p_actor_user_id)
     or (v_req.user_id is null and v_req.user_id_hash is distinct from v_user_hash) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_req.status = 'completed' then
    -- Ensure raw user_id is scrubbed even on idempotent replay
    if v_req.user_id is not null then
      update public.sba_account_deletion_requests
         set user_id = null,
             user_id_hash = v_user_hash,
             updated_at = v_now
       where id = p_request_id;
    end if;
    update public.sba_account_access_blocks
       set user_id = null,
           user_id_hash = v_user_hash
     where request_id = p_request_id
       and user_id is not null;

    return jsonb_build_object(
      'requestId', v_req.id,
      'status', 'completed',
      'completed', true,
      'alreadyCompleted', true,
      'identifiersPseudonymised', true,
      'completedAt', case when v_req.completed_at is not null then sba_internal.canonical_utc_second(v_req.completed_at) else null end
    );
  end if;

  if v_req.purge_verified_at is null then
    raise exception 'PURGE_NOT_VERIFIED' using errcode = 'P0409';
  end if;

  -- Scrub raw user_id to NULL in sba_account_deletion_requests; retain SHA-256 pseudonym only
  update public.sba_account_deletion_requests
     set status = 'completed',
         user_id = null,
         user_id_hash = v_user_hash,
         auth_user_deleted_at = coalesce(auth_user_deleted_at, v_now),
         identity_deleted_at = coalesce(identity_deleted_at, v_now),
         completed_at = v_now,
         failure_code = null,
         updated_at = v_now
   where id = p_request_id;

  -- Scrub raw user_id to NULL in sba_account_access_blocks; retain SHA-256 pseudonym for stale-JWT blocking
  update public.sba_account_access_blocks
     set user_id = null,
         user_id_hash = v_user_hash
   where request_id = p_request_id
      or user_id = p_actor_user_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, v_req.status, 'completed', 'consumer_self_service', v_actor_pseudo, 'AUTH_IDENTITY_DELETION_VERIFIED_AND_PSEUDONYMISED'
  );

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'completed',
    'completed', true,
    'alreadyCompleted', false,
    'identifiersPseudonymised', true,
    'completedAt', sba_internal.canonical_utc_second(v_now)
  );
end;
$$;

alter function sba_internal.consumer_complete_self_deletion(uuid, uuid) owner to sba_purge_owner;
revoke all on function sba_internal.consumer_complete_self_deletion(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.consumer_complete_self_deletion(uuid, uuid) to service_role;

-- 6. Update `sba_internal.consumer_mark_deletion_retryable` to handle post-completion
--    NULL `user_id` safely via `user_id_hash`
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
  v_user_hash text;
  v_actor_pseudo text;
begin
  if p_request_id is null or p_actor_user_id is null then
    raise exception 'INVALID_DELETION_ARGUMENTS' using errcode = '22023';
  end if;

  v_user_hash := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_actor_user_id::text, 'UTF8'), 'sha256'),
    'hex'
  );
  v_actor_pseudo := 'self:' || left(v_user_hash, 16);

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

  if (v_req.user_id is not null and v_req.user_id <> p_actor_user_id)
     or (v_req.user_id is null and v_req.user_id_hash is distinct from v_user_hash) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_req.status = 'completed' then
    return jsonb_build_object('requestId', v_req.id, 'status', 'completed', 'completed', true);
  end if;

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

-- 7. Keep deprecated historical `sba_internal.operator_delete_user_identity` compliant
--    with the tightened `sba_del_req_user_id_presence_check` constraint so legacy
--    regression harnesses also scrub raw `user_id` upon terminal completion.
create or replace function sba_internal.operator_delete_user_identity(
  p_request_id uuid,
  p_operator_id text,
  p_attestation jsonb,
  p_delete_profile boolean default true,
  p_delete_auth_user boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.sba_account_deletion_requests%rowtype;
  v_verified_meta jsonb;
  v_profile_exists boolean;
  v_auth_exists boolean;
  v_new_status text;
  v_notif jsonb := null;
  v_user_hash text;
  v_now timestamptz := now();
begin
  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND: Deletion request % not found.', p_request_id
      using errcode = 'P0002';
  end if;

  if v_req.purge_audit_id is null or v_req.status not in ('purge_verified', 'identity_deletion_pending', 'failed_retryable', 'completed') then
    raise exception 'PURGE_AUDIT_REQUIRED_BEFORE_IDENTITY_DELETE: Verified purge audit is required before identity deletion (current status: %).', v_req.status
      using errcode = '42501';
  end if;

  if v_req.status = 'completed' then
    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'completed',
      'idempotentReplay', true,
      'completedAt', v_req.completed_at
    );
  end if;

  v_verified_meta := sba_internal.verify_operator_mfa_attestation_v2(
    p_request_id, v_req.dsar_ticket_ref, p_operator_id, p_attestation
  );

  v_user_hash := coalesce(
    v_req.user_id_hash,
    pg_catalog.encode(extensions.digest(pg_catalog.convert_to(v_req.user_id::text, 'UTF8'), 'sha256'), 'hex')
  );

  if p_delete_profile then
    delete from public.profiles where id = v_req.user_id;
  end if;

  if p_delete_auth_user then
    delete from auth.users where id = v_req.user_id;
  end if;

  select exists(select 1 from public.profiles where id = v_req.user_id) into v_profile_exists;
  select exists(select 1 from auth.users where id = v_req.user_id) into v_auth_exists;

  if not v_profile_exists and not v_auth_exists then
    v_new_status := 'completed';
    update public.sba_account_deletion_requests
       set status = 'completed',
           user_id = null,
           user_id_hash = v_user_hash,
           profile_deleted_at = coalesce(profile_deleted_at, v_now),
           auth_user_deleted_at = coalesce(auth_user_deleted_at, v_now),
           identity_deleted_at = v_now,
           completed_at = v_now,
           updated_at = v_now
     where id = p_request_id;

    update public.sba_account_access_blocks
       set user_id = null,
           user_id_hash = v_user_hash
     where request_id = p_request_id
        or user_id = v_req.user_id;
  else
    v_new_status := 'identity_deletion_pending';
    update public.sba_account_deletion_requests
       set status = 'identity_deletion_pending',
           profile_deleted_at = case when not v_profile_exists then coalesce(profile_deleted_at, v_now) else profile_deleted_at end,
           auth_user_deleted_at = case when not v_auth_exists then coalesce(auth_user_deleted_at, v_now) else auth_user_deleted_at end,
           retry_count = retry_count + 1,
           updated_at = v_now
     where id = p_request_id;
  end if;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, v_req.status, v_new_status, 'sba_privacy_ops', p_operator_id,
    case when v_new_status = 'completed' then 'IDENTITY_DELETED_COMPLETE' else 'IDENTITY_DELETE_PARTIAL' end
  );

  if v_new_status = 'completed' then
    v_notif := sba_internal.enqueue_deletion_completion_notice(p_request_id, 'dsar_ticket_email_bridge');
  end if;

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', v_new_status,
    'profileRemaining', v_profile_exists,
    'authUserRemaining', v_auth_exists,
    'attestation', v_verified_meta,
    'notification', v_notif
  );
end;
$$;

alter function sba_internal.operator_delete_user_identity(uuid, text, jsonb, boolean, boolean) owner to sba_purge_owner;
revoke all on function sba_internal.operator_delete_user_identity(uuid, text, jsonb, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function sba_internal.operator_delete_user_identity(uuid, text, jsonb, boolean, boolean) to sba_privacy_ops;

commit;
