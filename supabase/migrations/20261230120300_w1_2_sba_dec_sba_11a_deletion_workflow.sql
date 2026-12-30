-- =============================================================================
-- QCoach Studio — W1.2-SBA DEC-SBA-11 Option A Account Deletion Workflow (R3)
--
-- AUTHORITY BANNER:
-- LOCAL IMPLEMENTATION AUTHORISED — NOT AUTHORISED FOR HOSTED APPLICATION;
-- do not apply to hosted Supabase without separate Product Owner authorisation
-- and closed external gates (Counsel/Privacy, Security/Ops, DEC-SBA-09, PG17, Deno).
--
-- CONTROLLING DECISION:
--   DEC-SBA-11 Option A (APPROVED — Product Owner, 29 December 2026):
--   Operator-mediated asynchronous deletion with:
--     1. Durable idempotent request state machine (single active request per user)
--     2. Authoritative access-block enforcement (`sba_account_access_blocks`) +
--        immediate Auth session revocation (`auth.sessions` / `auth.refresh_tokens`)
--        + fail-closed API/RLS/trigger enforcement across all SBA read/write paths;
--        NEVER returns `access_blocked` unless enforcement succeeded atomically.
--     3. Authenticated, attributable, non-spoofable two-person approval via
--        `public.sba_submit_deletion_approval` (authenticated admin JWT ONLY;
--        `auth.uid()` derived inside DB; ZERO caller-supplied `approver_id`;
--        ZERO `service_role` execute or insert privilege).
--     4. MFA-authenticated individual operator execution via exact chain:
--        `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops ->
--         sba_internal.operator_execute_deletion_purge ->
--         sba_internal.privacy_purge_user_data`, with cryptographic HMAC-SHA256
--        verification of short-lived IdP/bastion MFA attestation (`aal2`, <=15m).
--        (Note: PostgreSQL does not perform interactive MFA; MFA is enforced by
--        the trusted IdP/bastion control plane and verified cryptographically here.)
--     5. Operator-controlled profile & Auth identity deletion
--        (`sba_internal.operator_delete_user_identity`, `sba_privacy_ops` ONLY),
--        strictly gated on verified HMAC purge audit, with partial-failure
--        reconciliation and terminal `completed` immutability.
--   Option B (automated privileged worker) was NOT selected and is ABSENT.
-- =============================================================================

-- 1. Durable Idempotent Deletion Request Table (10 Binding States)
create table if not exists public.sba_account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  idempotency_key uuid not null unique,
  dsar_ticket_ref text unique check (dsar_ticket_ref is null or dsar_ticket_ref ~ '^[A-Z]{2,8}-[0-9]{1,8}$'),
  status text not null default 'pending' check (status in (
    'pending',
    'access_blocked',
    'awaiting_approvals',
    'approved_for_operator',
    'purge_in_progress',
    'purge_verified',
    'identity_deletion_pending',
    'failed_retryable',
    'reconciliation_required',
    'completed'
  )),
  access_blocked_at timestamptz,
  revoked_session_count int not null default 0 check (revoked_session_count >= 0),
  purge_audit_id uuid references public.sba_privacy_purge_audit(id) on delete restrict,
  purge_verified_at timestamptz,
  operator_actor_id text,
  operator_mfa_aal text,
  operator_mfa_amr text,
  operator_mfa_verified_at timestamptz,
  profile_deleted_at timestamptz,
  auth_user_deleted_at timestamptz,
  identity_deleted_at timestamptz,
  completed_at timestamptz,
  failure_code text check (failure_code is null or length(btrim(failure_code)) between 1 and 128),
  retry_count int not null default 0 check (retry_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_sba_del_req_user_status
  on public.sba_account_deletion_requests (user_id, status);

-- R3-14: Guarantee at DB level that a user can NEVER have >1 active (non-completed) request
create unique index if not exists idx_sba_del_req_one_active_per_user
  on public.sba_account_deletion_requests (user_id)
  where status <> 'completed';

-- 2. Authoritative Account Access-Block Enforcement Table (R3-03 / R3-04)
create table if not exists public.sba_account_access_blocks (
  user_id uuid primary key,
  request_id uuid not null unique references public.sba_account_deletion_requests(id) on delete restrict,
  blocked_at timestamptz not null default now(),
  revoked_session_count int not null default 0 check (revoked_session_count >= 0),
  reason text not null default 'account_deletion_requested'
);

-- 3. Durable Append-Only Two-Person Approval Table (R3-05 / R3-06 / R3-07)
create table if not exists public.sba_deletion_approvals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.sba_account_deletion_requests(id) on delete restrict,
  dsar_ticket_ref text not null check (dsar_ticket_ref ~ '^[A-Z]{2,8}-[0-9]{1,8}$'),
  approver_id uuid not null references public.profiles(id) on delete restrict,
  approver_aal text not null check (approver_aal in ('aal2', 'aal3')),
  approver_session_id text,
  approval_statement_sha256 text not null check (approval_statement_sha256 ~ '^[0-9a-f]{64}$'),
  approved_at timestamptz not null default now(),
  unique (request_id, approver_id)
);

drop trigger if exists trg_sba_deletion_approvals_immutable on public.sba_deletion_approvals;
create trigger trg_sba_deletion_approvals_immutable
  before update or delete on public.sba_deletion_approvals
  for each row execute function sba_internal.prevent_immutable_table_mutation();

-- 4. Durable Append-Only State Transition Audit Log (R3-13 — Zero Secrets/Tokens/Raw Audio)
create table if not exists public.sba_deletion_state_transitions (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.sba_account_deletion_requests(id) on delete restrict,
  from_status text,
  to_status text not null,
  actor_role text not null,
  actor_id text not null,
  note_code text,
  transitioned_at timestamptz not null default now()
);

drop trigger if exists trg_sba_deletion_transitions_immutable on public.sba_deletion_state_transitions;
create trigger trg_sba_deletion_transitions_immutable
  before update or delete on public.sba_deletion_state_transitions
  for each row execute function sba_internal.prevent_immutable_table_mutation();

-- 5. RLS & Least-Privilege Grants (Zero BYPASSRLS; service_role CANNOT insert approvals)
alter table public.sba_account_deletion_requests enable row level security;
alter table public.sba_account_access_blocks enable row level security;
alter table public.sba_deletion_approvals enable row level security;
alter table public.sba_deletion_state_transitions enable row level security;

revoke all on public.sba_account_deletion_requests from public, anon, authenticated, service_role;
revoke all on public.sba_account_access_blocks from public, anon, authenticated, service_role;
revoke all on public.sba_deletion_approvals from public, anon, authenticated, service_role;
revoke all on public.sba_deletion_state_transitions from public, anon, authenticated, service_role;

grant select on public.sba_account_deletion_requests to authenticated;
grant select, insert, update on public.sba_account_deletion_requests to sba_definer_owner, sba_purge_owner;
grant select, insert, update on public.sba_account_access_blocks to sba_definer_owner;
grant select on public.sba_account_access_blocks to sba_purge_owner;
grant select, insert on public.sba_deletion_approvals to sba_definer_owner;
grant select on public.sba_deletion_approvals to sba_purge_owner;
grant select, insert on public.sba_deletion_state_transitions to sba_definer_owner, sba_purge_owner;

-- Minimal scoped auth/profile privileges for definer & operator identity deletion
grant usage on schema auth to sba_definer_owner, sba_purge_owner;
grant usage on schema extensions to sba_definer_owner;
grant execute on function auth.uid() to sba_definer_owner;
grant select on public.profiles to sba_definer_owner;
grant select, delete on public.profiles, auth.users to sba_purge_owner;

-- Optional auth.sessions / auth.refresh_tokens grants when present (Supabase Auth & local test DB)
do $$
begin
  if to_regclass('auth.sessions') is not null then
    execute 'grant select, delete on auth.sessions to sba_definer_owner, sba_purge_owner';
  end if;
  if to_regclass('auth.refresh_tokens') is not null then
    execute 'grant select, delete on auth.refresh_tokens to sba_definer_owner, sba_purge_owner';
  end if;
end $$;

drop policy if exists p_sba_del_req_owner_read on public.sba_account_deletion_requests;
create policy p_sba_del_req_owner_read on public.sba_account_deletion_requests
  for select to authenticated using (user_id = auth.uid());

drop policy if exists p_sba_del_req_definer on public.sba_account_deletion_requests;
create policy p_sba_del_req_definer on public.sba_account_deletion_requests
  for all to sba_definer_owner using (true) with check (true);

drop policy if exists p_sba_del_req_purge on public.sba_account_deletion_requests;
create policy p_sba_del_req_purge on public.sba_account_deletion_requests
  for all to sba_purge_owner using (true) with check (true);

drop policy if exists p_sba_acc_blk_definer on public.sba_account_access_blocks;
create policy p_sba_acc_blk_definer on public.sba_account_access_blocks
  for all to sba_definer_owner using (true) with check (true);

drop policy if exists p_sba_acc_blk_purge on public.sba_account_access_blocks;
create policy p_sba_acc_blk_purge on public.sba_account_access_blocks
  for select to sba_purge_owner using (true);

drop policy if exists p_sba_del_app_definer on public.sba_deletion_approvals;
create policy p_sba_del_app_definer on public.sba_deletion_approvals
  for all to sba_definer_owner using (true) with check (true);

drop policy if exists p_sba_del_app_purge on public.sba_deletion_approvals;
create policy p_sba_del_app_purge on public.sba_deletion_approvals
  for select to sba_purge_owner using (true);

drop policy if exists p_sba_del_tr_definer on public.sba_deletion_state_transitions;
create policy p_sba_del_tr_definer on public.sba_deletion_state_transitions
  for all to sba_definer_owner using (true) with check (true);

drop policy if exists p_sba_del_tr_purge on public.sba_deletion_state_transitions;
create policy p_sba_del_tr_purge on public.sba_deletion_state_transitions
  for all to sba_purge_owner using (true) with check (true);

-- 6. Authoritative Access-Block Check & Session Revocation (R3-03 / R3-04)
create or replace function public.sba_is_account_access_blocked(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.sba_account_access_blocks where user_id = p_user_id
  );
$$;

alter function public.sba_is_account_access_blocked(uuid) owner to sba_definer_owner;
revoke all on function public.sba_is_account_access_blocked(uuid) from public;
grant execute on function public.sba_is_account_access_blocked(uuid) to anon, authenticated, service_role, sba_definer_owner, sba_purge_owner;

-- Revoke active Auth sessions & refresh tokens (fails closed if auth.sessions missing or revocation errors)
create or replace function sba_internal.revoke_user_auth_sessions(p_user_id uuid)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_revoked_sessions int := 0;
  v_revoked_tokens int := 0;
begin
  if p_user_id is null then
    raise exception 'INVALID_USER_ID' using errcode = '22023';
  end if;

  -- Fail closed if Auth session store is unavailable
  if to_regclass('auth.sessions') is null then
    raise exception 'AUTH_SESSION_STORE_UNAVAILABLE' using errcode = '55000';
  end if;

  execute 'delete from auth.sessions where user_id = $1' using p_user_id;
  get diagnostics v_revoked_sessions = row_count;

  if to_regclass('auth.refresh_tokens') is not null then
    execute 'delete from auth.refresh_tokens where user_id = $1::text' using p_user_id;
    get diagnostics v_revoked_tokens = row_count;
  end if;

  return v_revoked_sessions + v_revoked_tokens;
end;
$$;

alter function sba_internal.revoke_user_auth_sessions(uuid) owner to sba_definer_owner;
revoke all on function sba_internal.revoke_user_auth_sessions(uuid) from public, anon, authenticated, service_role;

-- Fail-closed trigger blocking ALL SBA writes for access-blocked accounts (R3-03)
create or replace function sba_internal.enforce_account_not_access_blocked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.user_id is not null and public.sba_is_account_access_blocked(new.user_id) then
    raise exception 'ACCOUNT_ACCESS_BLOCKED' using errcode = '42501';
  end if;
  return new;
end;
$$;

alter function sba_internal.enforce_account_not_access_blocked() owner to sba_definer_owner;
revoke all on function sba_internal.enforce_account_not_access_blocked() from public, anon, authenticated, service_role;

drop trigger if exists trg_sba_rate_limit_block_check on public.sba_rate_limit_buckets;
create trigger trg_sba_rate_limit_block_check
  before insert or update on public.sba_rate_limit_buckets
  for each row execute function sba_internal.enforce_account_not_access_blocked();

drop trigger if exists trg_sba_sessions_block_check on public.assessment_sessions;
create trigger trg_sba_sessions_block_check
  before insert or update on public.assessment_sessions
  for each row execute function sba_internal.enforce_account_not_access_blocked();

drop trigger if exists trg_sba_ledger_block_check on public.assessment_evidence_ledger;
create trigger trg_sba_ledger_block_check
  before insert or update on public.assessment_evidence_ledger
  for each row execute function sba_internal.enforce_account_not_access_blocked();

-- Fail-closed owner RLS SELECT policies on SBA learner tables (R3-03)
drop policy if exists p_sessions_owner_select on public.assessment_sessions;
create policy p_sessions_owner_select on public.assessment_sessions
  for select to authenticated
  using (user_id = auth.uid() and not public.sba_is_account_access_blocked(auth.uid()));

drop policy if exists p_ledger_owner_select on public.assessment_evidence_ledger;
create policy p_ledger_owner_select on public.assessment_evidence_ledger
  for select to authenticated
  using (user_id = auth.uid() and not public.sba_is_account_access_blocked(auth.uid()));

drop policy if exists p_projections_owner_select on public.assessment_mastery_projections;
create policy p_projections_owner_select on public.assessment_mastery_projections
  for select to authenticated
  using (user_id = auth.uid() and not public.sba_is_account_access_blocked(auth.uid()));

-- Also enforce access-block in public.sba_get_my_mastery_state(text)
create or replace function public.sba_get_my_mastery_state(
  p_instrument_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_now timestamptz := pg_catalog.now();
  v_projections jsonb;
  v_recent jsonb;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if public.sba_is_account_access_blocked(v_uid) then
    raise exception 'ACCOUNT_ACCESS_BLOCKED' using errcode = '42501';
  end if;

  if p_instrument_id is not null
     and p_instrument_id not in ('ukulele','guitar','piano','bass','harmonica','harmonium') then
    raise exception 'INVALID_INSTRUMENT' using errcode = '22023';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'instrumentId', p.instrument_id,
      'competencyBundleId', p.competency_bundle_id,
      'masteryState',
        case
          when p.mastery_state = 'mastery_confirmed'
               and p.retention_eligible_at is not null
               and v_now >= p.retention_eligible_at
          then 'retention_pending'
          else p.mastery_state
        end,
      'highestTrustLevel', p.highest_trust_level,
      'qualifyingDemoCount', p.qualifying_demo_count,
      'distinctSessionDemoCount', p.distinct_session_demo_count,
      'secondDemoReceivedAt', p.second_demo_received_at,
      'retentionEligibleAt', p.retention_eligible_at,
      'retentionDue', (p.retention_eligible_at is not null and v_now >= p.retention_eligible_at and coalesce(p.latest_retention_outcome, '') <> 'passed'),
      'latestRetentionOutcome', p.latest_retention_outcome,
      'blocksGuidedPath', p.blocks_guided_path,
      'recomputedAt', p.recomputed_at
    ) order by p.instrument_id, p.competency_bundle_id
  ), '[]'::jsonb)
  into v_projections
  from public.assessment_mastery_projections p
  where p.user_id = v_uid
    and (p_instrument_id is null or p.instrument_id = p_instrument_id);

  select coalesce(jsonb_agg(r.obj), '[]'::jsonb)
  into v_recent
  from (
    select jsonb_build_object(
      'ledgerId', l.id,
      'instrumentId', l.instrument_id,
      'taskId', l.task_id,
      'competencyBundleId', l.competency_bundle_id,
      'trustLevel', l.trust_level,
      'scoreOrigin', l.score_origin,
      'claimedScore', l.claimed_score,
      'claimedConfidence', l.claimed_confidence,
      'serverRulePassed', l.server_rule_passed,
      'qualifiesForMastery', l.qualifies_for_mastery,
      'disqualificationReasons', to_jsonb(l.disqualification_reasons),
      'receivedAtUtc', l.received_at,
      'superseded', exists (
        select 1 from public.assessment_evidence_supersessions s
        where s.superseded_ledger_id = l.id
      )
    ) as obj
    from public.assessment_evidence_ledger l
    where l.user_id = v_uid
      and (p_instrument_id is null or l.instrument_id = p_instrument_id)
    order by l.received_at desc, l.id desc
    limit 25
  ) r;

  return jsonb_build_object(
    'serverNowUtc', v_now,
    'projections', v_projections,
    'recentReceipts', v_recent
  );
end;
$$;

alter function public.sba_get_my_mastery_state(text) owner to sba_definer_owner;
revoke all on function public.sba_get_my_mastery_state(text) from public, anon, authenticated, service_role;
grant execute on function public.sba_get_my_mastery_state(text) to authenticated;

-- 7. User-Facing Idempotent Request Creation + Atomic Access-Block Enforcement (R3-01..R3-04, R3-14)
--    NEVER invokes privacy_purge_user_data.
--    NEVER returns `access_blocked` unless BOTH `sba_account_access_blocks` AND
--    `sba_internal.revoke_user_auth_sessions` succeed!
create or replace function public.sba_create_deletion_request(
  p_idempotency_key uuid,
  p_dsar_ticket_ref text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_existing record;
  v_req_id uuid;
  v_now timestamptz := pg_catalog.now();
  v_revoked int := 0;
  v_block_ok boolean := false;
begin
  if v_uid is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if p_idempotency_key is null then
    raise exception 'INVALID_IDEMPOTENCY_KEY' using errcode = '22023';
  end if;
  if p_dsar_ticket_ref is not null and p_dsar_ticket_ref !~ '^[A-Z]{2,8}-[0-9]{1,8}$' then
    raise exception 'INVALID_DSAR_TICKET_REF' using errcode = '22023';
  end if;

  -- Serialize per-user concurrent creation attempts (R3-14)
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('sba_del_user:' || v_uid::text));

  -- Check exact idempotency_key replay first
  select * into v_existing
    from public.sba_account_deletion_requests
   where idempotency_key = p_idempotency_key
   for update;

  if found then
    if v_existing.user_id <> v_uid then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
    -- If prior attempt was failed_retryable (e.g. session store transient failure), retry enforcement now
    if v_existing.status = 'failed_retryable' and v_existing.access_blocked_at is null then
      v_req_id := v_existing.id;
    else
      return jsonb_build_object(
        'requestId', v_existing.id,
        'idempotencyKey', v_existing.idempotency_key,
        'status', v_existing.status,
        'dsarTicketRef', v_existing.dsar_ticket_ref,
        'accessBlocked', v_existing.access_blocked_at is not null,
        'accessBlockedAt', v_existing.access_blocked_at,
        'revokedSessionCount', v_existing.revoked_session_count,
        'idempotentReplay', true,
        'userMessage', case when v_existing.status = 'completed' then 'Account deletion complete' else 'Deletion processing' end
      );
    end if;
  end if;

  -- R3-14: Check if user already has ANY active (non-completed) request under a different idempotency_key
  if v_req_id is null then
    select * into v_existing
      from public.sba_account_deletion_requests
     where user_id = v_uid
       and status <> 'completed'
     for update;

    if found then
      return jsonb_build_object(
        'requestId', v_existing.id,
        'idempotencyKey', v_existing.idempotency_key,
        'status', v_existing.status,
        'dsarTicketRef', v_existing.dsar_ticket_ref,
        'accessBlocked', v_existing.access_blocked_at is not null,
        'accessBlockedAt', v_existing.access_blocked_at,
        'revokedSessionCount', v_existing.revoked_session_count,
        'idempotentReplay', true,
        'existingActiveRequest', true,
        'userMessage', 'Deletion processing'
      );
    end if;

    -- Step 1: Durably create request in pending state
    insert into public.sba_account_deletion_requests (
      user_id, idempotency_key, dsar_ticket_ref, status, created_at, updated_at
    ) values (
      v_uid, p_idempotency_key, p_dsar_ticket_ref, 'pending', v_now, v_now
    ) returning id into v_req_id;

    insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
    values (v_req_id, null, 'pending', current_user::text, v_uid::text, 'REQUEST_CREATED');
  end if;

  -- Step 2: Atomically enforce access block + revoke active auth sessions (R3-03 / R3-04)
  begin
    v_revoked := sba_internal.revoke_user_auth_sessions(v_uid);
    insert into public.sba_account_access_blocks (user_id, request_id, blocked_at, revoked_session_count)
    values (v_uid, v_req_id, v_now, v_revoked)
    on conflict (user_id) do update
      set revoked_session_count = public.sba_account_access_blocks.revoked_session_count + excluded.revoked_session_count;
    v_block_ok := true;
  exception when others then
    v_block_ok := false;
  end;

  if not v_block_ok then
    update public.sba_account_deletion_requests
       set status = 'failed_retryable',
           failure_code = 'ACCESS_BLOCK_ENFORCEMENT_FAILED',
           retry_count = retry_count + 1,
           updated_at = v_now
     where id = v_req_id;

    insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
    values (v_req_id, 'pending', 'failed_retryable', current_user::text, v_uid::text, 'ACCESS_BLOCK_ENFORCEMENT_FAILED');

    return jsonb_build_object(
      'requestId', v_req_id,
      'idempotencyKey', p_idempotency_key,
      'status', 'failed_retryable',
      'accessBlocked', false,
      'retryable', true,
      'failureCode', 'ACCESS_BLOCK_ENFORCEMENT_FAILED',
      'userMessage', 'Deletion processing'
    );
  end if;

  -- Only after enforcement succeeded: transition to access_blocked
  update public.sba_account_deletion_requests
     set status = 'access_blocked',
         access_blocked_at = v_now,
         revoked_session_count = v_revoked,
         failure_code = null,
         updated_at = v_now
   where id = v_req_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (v_req_id, coalesce(v_existing.status, 'pending'), 'access_blocked', current_user::text, v_uid::text, 'ACCESS_BLOCKED_AND_SESSIONS_REVOKED');

  -- Step 3: Transition to awaiting_approvals if DSAR ticket already attached
  if p_dsar_ticket_ref is not null then
    update public.sba_account_deletion_requests
       set status = 'awaiting_approvals',
           updated_at = v_now
     where id = v_req_id;

    insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
    values (v_req_id, 'access_blocked', 'awaiting_approvals', current_user::text, v_uid::text, 'DSAR_TICKET_BOUND');
  end if;

  return jsonb_build_object(
    'requestId', v_req_id,
    'idempotencyKey', p_idempotency_key,
    'status', case when p_dsar_ticket_ref is not null then 'awaiting_approvals' else 'access_blocked' end,
    'dsarTicketRef', p_dsar_ticket_ref,
    'accessBlocked', true,
    'accessBlockedAt', v_now,
    'revokedSessionCount', v_revoked,
    'idempotentReplay', false,
    'userMessage', 'Deletion processing'
  );
end;
$$;

alter function public.sba_create_deletion_request(uuid, text) owner to sba_definer_owner;
revoke all on function public.sba_create_deletion_request(uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.sba_create_deletion_request(uuid, text) to authenticated;

-- 8. Bind DSAR Ticket (Immutable Once Any Approval Exists — R3-13)
create or replace function sba_internal.bind_deletion_dsar_ticket(
  p_request_id uuid,
  p_dsar_ticket_ref text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req record;
  v_approval_ct int := 0;
begin
  if p_request_id is null or p_dsar_ticket_ref is null or p_dsar_ticket_ref !~ '^[A-Z]{2,8}-[0-9]{1,8}$' then
    raise exception 'INVALID_DSAR_TICKET_REF' using errcode = '22023';
  end if;

  select * into v_req from public.sba_account_deletion_requests where id = p_request_id for update;
  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;
  if v_req.status = 'completed' then
    raise exception 'ALREADY_COMPLETED' using errcode = 'P0409';
  end if;
  if v_req.status not in ('access_blocked', 'awaiting_approvals') then
    raise exception 'INVALID_DELETION_STATE_FOR_TICKET_BIND' using errcode = 'P0409';
  end if;

  select count(*) into v_approval_ct from public.sba_deletion_approvals where request_id = p_request_id;
  if v_approval_ct > 0 then
    raise exception 'TICKET_IMMUTABLE_AFTER_APPROVAL' using errcode = 'P0409';
  end if;

  if v_req.dsar_ticket_ref is not null and v_req.dsar_ticket_ref <> p_dsar_ticket_ref then
    raise exception 'DSAR_TICKET_ALREADY_BOUND' using errcode = 'P0409';
  end if;

  update public.sba_account_deletion_requests
     set dsar_ticket_ref = p_dsar_ticket_ref,
         status = 'awaiting_approvals',
         updated_at = pg_catalog.now()
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, v_req.status, 'awaiting_approvals', current_user::text, current_user::text, 'DSAR_TICKET_BOUND');

  return jsonb_build_object('requestId', p_request_id, 'dsarTicketRef', p_dsar_ticket_ref, 'status', 'awaiting_approvals');
end;
$$;

alter function sba_internal.bind_deletion_dsar_ticket(uuid, text) owner to sba_definer_owner;
revoke all on function sba_internal.bind_deletion_dsar_ticket(uuid, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.bind_deletion_dsar_ticket(uuid, text) to service_role;

-- 9. Authenticated, Attributable, Non-Spoofable Two-Person Approval (R3-05 / R3-06 / R3-07 / R3-13)
--    ZERO caller-supplied approver_id! Derives approver EXCLUSIVELY from authenticated auth.uid()!
--    REVOKED from public, anon, AND service_role — service_role CANNOT mint approvals!
drop function if exists sba_internal.record_deletion_approval(uuid, text, uuid);

create or replace function public.sba_submit_deletion_approval(
  p_request_id uuid,
  p_dsar_ticket_ref text,
  p_approval_statement text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_approver_id uuid := auth.uid();
  v_aal text := coalesce(nullif(pg_catalog.current_setting('request.jwt.claim.aal', true), ''), 'aal1');
  v_session_id text := nullif(pg_catalog.current_setting('request.jwt.claim.session_id', true), '');
  v_req record;
  v_is_admin boolean := false;
  v_approval_count int := 0;
  v_new_status text;
  v_stmt_hash text;
begin
  if v_approver_id is null then
    raise exception 'UNAUTHORIZED' using errcode = '28000';
  end if;
  if v_aal not in ('aal2', 'aal3') then
    raise exception 'APPROVER_MFA_REQUIRED' using errcode = '42501';
  end if;
  if public.sba_is_account_access_blocked(v_approver_id) then
    raise exception 'ACCOUNT_ACCESS_BLOCKED' using errcode = '42501';
  end if;
  if p_request_id is null or p_dsar_ticket_ref is null
     or p_dsar_ticket_ref !~ '^[A-Z]{2,8}-[0-9]{1,8}$'
     or p_approval_statement is null or length(btrim(p_approval_statement)) < 8 then
    raise exception 'INVALID_APPROVAL_ARGUMENTS' using errcode = '22023';
  end if;

  select exists (
    select 1 from public.profiles where id = v_approver_id and role = 'admin'
  ) into v_is_admin;
  if not v_is_admin then
    raise exception 'APPROVER_NOT_AUTHORISED' using errcode = '42501';
  end if;

  select * into v_req from public.sba_account_deletion_requests where id = p_request_id for update;
  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;

  -- R3-13: Approvals permitted ONLY while status = 'awaiting_approvals' (never after purge starts or completed)
  if v_req.status <> 'awaiting_approvals' then
    raise exception 'INVALID_DELETION_STATE_FOR_APPROVAL' using errcode = 'P0409';
  end if;

  if v_req.dsar_ticket_ref is null or v_req.dsar_ticket_ref <> p_dsar_ticket_ref then
    raise exception 'TICKET_REQUEST_MISMATCH' using errcode = '22023';
  end if;

  if v_approver_id = v_req.user_id then
    raise exception 'SELF_APPROVAL_PROHIBITED' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.sba_deletion_approvals
     where request_id = p_request_id and approver_id = v_approver_id
  ) then
    raise exception 'DUPLICATE_APPROVER_PROHIBITED' using errcode = 'P0409';
  end if;

  v_stmt_hash := pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(
        p_request_id::text || '|' || p_dsar_ticket_ref || '|' || v_approver_id::text || '|' || btrim(p_approval_statement),
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  );

  insert into public.sba_deletion_approvals (
    request_id, dsar_ticket_ref, approver_id, approver_aal, approver_session_id, approval_statement_sha256
  ) values (
    p_request_id, p_dsar_ticket_ref, v_approver_id, v_aal, v_session_id, v_stmt_hash
  );

  select count(distinct approver_id) into v_approval_count
    from public.sba_deletion_approvals
   where request_id = p_request_id
     and dsar_ticket_ref = p_dsar_ticket_ref;

  if v_approval_count >= 2 then
    v_new_status := 'approved_for_operator';
  else
    v_new_status := 'awaiting_approvals';
  end if;

  update public.sba_account_deletion_requests
     set status = v_new_status,
         updated_at = pg_catalog.now()
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, v_req.status, v_new_status, 'authenticated_admin', v_approver_id::text, 'APPROVAL_RECORDED_' || v_approval_count::text);

  return jsonb_build_object(
    'requestId', p_request_id,
    'dsarTicketRef', p_dsar_ticket_ref,
    'approverId', v_approver_id,
    'approverAal', v_aal,
    'approvalStatementSha256', v_stmt_hash,
    'approvalCount', v_approval_count,
    'status', v_new_status
  );
end;
$$;

alter function public.sba_submit_deletion_approval(uuid, text, text) owner to sba_definer_owner;
revoke all on function public.sba_submit_deletion_approval(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function public.sba_submit_deletion_approval(uuid, text, text) to authenticated;

-- 10. Cryptographic Operator MFA Attestation Verification (R3-08)
--     PostgreSQL does NOT perform interactive MFA; the trusted IdP/bastion control plane
--     authenticates the individual operator with MFA (aal2/webauthn|totp|fido2) and signs
--     a short-lived (<=15m) HMAC-SHA256 attestation verified fail-closed here via Vault secret.
create or replace function sba_internal.resolve_operator_mfa_secret(p_key_version text)
returns bytea
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret_name text;
  v_secret text;
begin
  if p_key_version is null or p_key_version !~ '^v[0-9]{1,4}$' then
    raise exception 'INVALID_KEY_VERSION' using errcode = '22023';
  end if;
  v_secret_name := 'sba_operator_mfa_hmac_key_' || p_key_version;
  if to_regclass('vault.decrypted_secrets') is null then
    raise exception 'OPERATOR_MFA_SECRET_UNAVAILABLE' using errcode = '55000';
  end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1'
     into v_secret
    using v_secret_name;
  if v_secret is null or length(v_secret) < 16 then
    raise exception 'OPERATOR_MFA_SECRET_UNAVAILABLE' using errcode = '55000';
  end if;
  return pg_catalog.convert_to(v_secret, 'UTF8');
end;
$$;

alter function sba_internal.resolve_operator_mfa_secret(text) owner to sba_purge_owner;
revoke all on function sba_internal.resolve_operator_mfa_secret(text) from public, anon, authenticated, service_role;

create or replace function sba_internal.verify_operator_mfa_attestation(
  p_request_id uuid,
  p_dsar_ticket_ref text,
  p_operator_id text,
  p_mfa_aal text,
  p_mfa_amr text,
  p_mfa_verified_at timestamptz,
  p_mfa_attestation_hmac text,
  p_key_version text default 'v1'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_secret bytea;
  v_canonical text;
  v_expected_hex text;
begin
  if p_operator_id is null
     or p_operator_id !~ '^op:[a-z0-9._-]{3,64}$'
     or lower(p_operator_id) in ('op:service_role', 'op:postgres', 'op:shared', 'op:admin') then
    raise exception 'INVALID_OPERATOR_IDENTITY' using errcode = '42501';
  end if;

  if p_mfa_aal is null or p_mfa_aal not in ('aal2', 'aal3') then
    raise exception 'MFA_ASSURANCE_REQUIRED' using errcode = '42501';
  end if;

  if p_mfa_amr is null or p_mfa_amr not in ('webauthn', 'totp', 'fido2') then
    raise exception 'MFA_AMR_UNSUPPORTED' using errcode = '42501';
  end if;

  if p_mfa_verified_at is null
     or p_mfa_verified_at > v_now + interval '30 seconds'
     or p_mfa_verified_at < v_now - interval '15 minutes' then
    raise exception 'MFA_ATTESTATION_EXPIRED_OR_INVALID' using errcode = '42501';
  end if;

  if p_mfa_attestation_hmac is null or p_mfa_attestation_hmac !~ '^[0-9a-f]{64}$' then
    raise exception 'INVALID_MFA_ATTESTATION' using errcode = '42501';
  end if;

  v_secret := sba_internal.resolve_operator_mfa_secret(p_key_version);
  v_canonical := p_request_id::text
    || '|' || p_dsar_ticket_ref
    || '|' || p_operator_id
    || '|' || p_mfa_aal
    || '|' || p_mfa_amr
    || '|' || to_char(p_mfa_verified_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');

  v_expected_hex := pg_catalog.encode(
    extensions.hmac(pg_catalog.convert_to(v_canonical, 'UTF8'), v_secret, 'sha256'),
    'hex'
  );

  if v_expected_hex <> lower(p_mfa_attestation_hmac) then
    raise exception 'INVALID_MFA_ATTESTATION' using errcode = '42501';
  end if;
end;
$$;

alter function sba_internal.verify_operator_mfa_attestation(uuid, text, text, text, text, timestamptz, text, text) owner to sba_purge_owner;
revoke all on function sba_internal.verify_operator_mfa_attestation(uuid, text, text, text, text, timestamptz, text, text) from public, anon, authenticated, service_role;

-- 11. Operator-Mediated Purge Execution & Ambiguous-Commit Reconciliation (R3-08 / R3-09 / R3-12)
--     Owned by sba_purge_owner; EXECUTE granted ONLY to sba_privacy_ops!
--     ZERO public wrapper; NEVER callable by browser, anon, authenticated, or service_role.
drop function if exists sba_internal.operator_execute_deletion_purge(uuid, text, text);

create or replace function sba_internal.operator_execute_deletion_purge(
  p_request_id uuid,
  p_operator_ticket_ref text,
  p_operator_id text,
  p_mfa_aal text,
  p_mfa_amr text,
  p_mfa_verified_at timestamptz,
  p_mfa_attestation_hmac text,
  p_key_version text default 'v1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req record;
  v_approval_count int := 0;
  v_hmac_secret bytea;
  v_expected_hmac bytea;
  v_existing_audit_id uuid;
  v_purge_res jsonb;
  v_audit_id uuid;
  v_now timestamptz := pg_catalog.now();
begin
  if p_request_id is null or p_operator_ticket_ref is null
     or p_operator_ticket_ref !~ '^[A-Z]{2,8}-[0-9]{1,8}$' then
    raise exception 'INVALID_PURGE_ARGUMENTS' using errcode = '22023';
  end if;

  select * into v_req from public.sba_account_deletion_requests where id = p_request_id for update;
  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;
  if v_req.status = 'completed' then
    raise exception 'ALREADY_COMPLETED' using errcode = 'P0409';
  end if;

  if v_req.dsar_ticket_ref is null or v_req.dsar_ticket_ref <> p_operator_ticket_ref then
    raise exception 'TICKET_REQUEST_MISMATCH' using errcode = '22023';
  end if;

  -- Verify individual operator MFA attestation cryptographically (R3-08)
  perform sba_internal.verify_operator_mfa_attestation(
    p_request_id, p_operator_ticket_ref, p_operator_id,
    p_mfa_aal, p_mfa_amr, p_mfa_verified_at, p_mfa_attestation_hmac, p_key_version
  );

  select count(distinct approver_id) into v_approval_count
    from public.sba_deletion_approvals
   where request_id = p_request_id
     and dsar_ticket_ref = p_operator_ticket_ref;

  if v_approval_count < 2 then
    raise exception 'TWO_PERSON_APPROVAL_REQUIRED' using errcode = '42501';
  end if;

  if v_req.status not in ('approved_for_operator', 'failed_retryable', 'reconciliation_required') then
    raise exception 'INVALID_DELETION_STATE_FOR_PURGE' using errcode = 'P0409';
  end if;

  -- Reconcile ambiguous commit BEFORE blindly re-running purge
  v_hmac_secret := sba_internal.resolve_purge_hmac_secret(p_key_version);
  v_expected_hmac := extensions.hmac(
    pg_catalog.convert_to(v_req.user_id::text, 'UTF8'),
    v_hmac_secret,
    'sha256'
  );

  select a.id into v_existing_audit_id
    from public.sba_privacy_purge_audit a
   where a.operator_ticket_ref = p_operator_ticket_ref
     and a.target_user_id_hmac = v_expected_hmac
   order by a.purged_at desc
   limit 1;

  if v_existing_audit_id is not null then
    update public.sba_account_deletion_requests
       set status = 'identity_deletion_pending',
           purge_audit_id = v_existing_audit_id,
           purge_verified_at = coalesce(purge_verified_at, v_now),
           operator_actor_id = p_operator_id,
           operator_mfa_aal = p_mfa_aal,
           operator_mfa_amr = p_mfa_amr,
           operator_mfa_verified_at = p_mfa_verified_at,
           failure_code = null,
           updated_at = v_now
     where id = p_request_id;

    insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
    values (p_request_id, v_req.status, 'purge_verified', session_user::text, p_operator_id, 'RECONCILED_EXISTING_AUDIT'),
           (p_request_id, 'purge_verified', 'identity_deletion_pending', session_user::text, p_operator_id, 'READY_FOR_IDENTITY_DELETE');

    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'identity_deletion_pending',
      'reconciledFromExistingAudit', true,
      'purgeAuditId', v_existing_audit_id,
      'operatorId', p_operator_id,
      'sessionUser', session_user::text
    );
  end if;

  update public.sba_account_deletion_requests
     set status = 'purge_in_progress',
         operator_actor_id = p_operator_id,
         operator_mfa_aal = p_mfa_aal,
         operator_mfa_amr = p_mfa_amr,
         operator_mfa_verified_at = p_mfa_verified_at,
         updated_at = v_now
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, v_req.status, 'purge_in_progress', session_user::text, p_operator_id, 'OPERATOR_PURGE_STARTED');

  v_purge_res := sba_internal.privacy_purge_user_data(v_req.user_id, p_operator_ticket_ref, p_key_version);

  select a.id into v_audit_id
    from public.sba_privacy_purge_audit a
   where a.operator_ticket_ref = p_operator_ticket_ref
     and a.target_user_id_hmac = v_expected_hmac
   order by a.purged_at desc
   limit 1;

  if v_audit_id is null then
    raise exception 'PURGE_AUDIT_VERIFICATION_FAILED' using errcode = '55000';
  end if;

  update public.sba_account_deletion_requests
     set status = 'identity_deletion_pending',
         purge_audit_id = v_audit_id,
         purge_verified_at = v_now,
         failure_code = null,
         updated_at = v_now
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, 'purge_in_progress', 'purge_verified', session_user::text, p_operator_id, 'PURGE_AUDIT_CONFIRMED'),
         (p_request_id, 'purge_verified', 'identity_deletion_pending', session_user::text, p_operator_id, 'READY_FOR_IDENTITY_DELETE');

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'identity_deletion_pending',
    'reconciledFromExistingAudit', false,
    'purgeAuditId', v_audit_id,
    'operatorId', p_operator_id,
    'sessionUser', session_user::text,
    'purgeResult', v_purge_res
  );
end;
$$;

alter function sba_internal.operator_execute_deletion_purge(uuid, text, text, text, text, timestamptz, text, text) owner to sba_purge_owner;
revoke all on function sba_internal.operator_execute_deletion_purge(uuid, text, text, text, text, timestamptz, text, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.operator_execute_deletion_purge(uuid, text, text, text, text, timestamptz, text, text) to sba_privacy_ops;

-- 12. Durable Retryable / Ambiguous-Commit State Marker (sba_privacy_ops ONLY)
create or replace function sba_internal.operator_record_deletion_issue(
  p_request_id uuid,
  p_target_state text,
  p_failure_code text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req record;
begin
  if p_target_state not in ('failed_retryable', 'reconciliation_required') then
    raise exception 'INVALID_ISSUE_STATE' using errcode = '22023';
  end if;

  select * into v_req from public.sba_account_deletion_requests where id = p_request_id for update;
  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;
  if v_req.status = 'completed' then
    raise exception 'ALREADY_COMPLETED' using errcode = 'P0409';
  end if;

  update public.sba_account_deletion_requests
     set status = p_target_state,
         failure_code = pg_catalog.left(coalesce(p_failure_code, 'UNKNOWN'), 128),
         retry_count = retry_count + 1,
         updated_at = pg_catalog.now()
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, v_req.status, p_target_state, session_user::text, coalesce(v_req.operator_actor_id, session_user::text), pg_catalog.left(coalesce(p_failure_code, 'UNKNOWN'), 64));

  return jsonb_build_object('requestId', p_request_id, 'status', p_target_state, 'failureCode', p_failure_code);
end;
$$;

alter function sba_internal.operator_record_deletion_issue(uuid, text, text) owner to sba_purge_owner;
revoke all on function sba_internal.operator_record_deletion_issue(uuid, text, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.operator_record_deletion_issue(uuid, text, text) to sba_privacy_ops;

-- 13. Operator-Controlled Profile & Auth Identity Deletion + Reconciliation (R3-10 / R3-11 / R3-12)
--     Strictly gated on verified purge audit row AND MFA-authenticated individual operator!
--     Deletes public.profiles and auth.users (and residual auth.sessions) while preserving
--     deletion request, approvals, transitions, and purge audit metadata for reconciliation.
drop function if exists sba_internal.operator_confirm_identity_deleted(uuid);

create or replace function sba_internal.operator_delete_user_identity(
  p_request_id uuid,
  p_operator_id text,
  p_mfa_aal text,
  p_mfa_amr text,
  p_mfa_verified_at timestamptz,
  p_mfa_attestation_hmac text,
  p_key_version text default 'v1',
  p_delete_profile boolean default true,
  p_delete_auth_user boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req record;
  v_now timestamptz := pg_catalog.now();
  v_profile_exists boolean := false;
  v_auth_exists boolean := false;
  v_audit_verified boolean := false;
begin
  select * into v_req from public.sba_account_deletion_requests where id = p_request_id for update;
  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND' using errcode = 'P0404';
  end if;
  if v_req.status = 'completed' then
    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'completed',
      'idempotentReplay', true,
      'userMessage', 'Account deletion complete'
    );
  end if;

  -- Verify operator MFA attestation (R3-08)
  perform sba_internal.verify_operator_mfa_attestation(
    p_request_id, v_req.dsar_ticket_ref, p_operator_id,
    p_mfa_aal, p_mfa_amr, p_mfa_verified_at, p_mfa_attestation_hmac, p_key_version
  );

  -- R3-11: Strict order enforcement — NEVER delete profile/Auth before purge audit is verified!
  select exists (
    select 1 from public.sba_privacy_purge_audit a
     where a.id = v_req.purge_audit_id
       and a.operator_ticket_ref = v_req.dsar_ticket_ref
  ) into v_audit_verified;

  if v_req.purge_audit_id is null
     or not v_audit_verified
     or v_req.status not in ('purge_verified', 'identity_deletion_pending', 'failed_retryable', 'reconciliation_required') then
    raise exception 'PURGE_AUDIT_REQUIRED_BEFORE_IDENTITY_DELETE' using errcode = '42501';
  end if;

  -- Step A: Delete public.profiles row (if requested and still present)
  if p_delete_profile then
    delete from public.profiles where id = v_req.user_id;
  end if;
  select exists (select 1 from public.profiles where id = v_req.user_id) into v_profile_exists;

  -- Step B: Delete residual auth.sessions and auth.users row (if requested and still present)
  if p_delete_auth_user then
    if to_regclass('auth.sessions') is not null then
      execute 'delete from auth.sessions where user_id = $1' using v_req.user_id;
    end if;
    if to_regclass('auth.refresh_tokens') is not null then
      execute 'delete from auth.refresh_tokens where user_id = $1::text' using v_req.user_id;
    end if;
    delete from auth.users where id = v_req.user_id;
  end if;
  select exists (select 1 from auth.users where id = v_req.user_id) into v_auth_exists;

  -- R3-12: Partial identity deletion reconciliation (profile deleted but auth remains, or vice versa)
  if v_profile_exists or v_auth_exists then
    update public.sba_account_deletion_requests
       set status = 'reconciliation_required',
           profile_deleted_at = case when not v_profile_exists then coalesce(profile_deleted_at, v_now) else profile_deleted_at end,
           auth_user_deleted_at = case when not v_auth_exists then coalesce(auth_user_deleted_at, v_now) else auth_user_deleted_at end,
           failure_code = case
             when v_profile_exists and not v_auth_exists then 'PROFILE_STILL_EXISTS_RECONCILE'
             when not v_profile_exists and v_auth_exists then 'AUTH_USER_STILL_EXISTS_RECONCILE'
             else 'IDENTITY_STILL_EXISTS_RECONCILE'
           end,
           retry_count = retry_count + 1,
           updated_at = v_now
     where id = p_request_id;

    insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
    values (p_request_id, v_req.status, 'reconciliation_required', session_user::text, p_operator_id, 'PARTIAL_IDENTITY_DELETE_RECONCILE');

    return jsonb_build_object(
      'requestId', p_request_id,
      'status', 'reconciliation_required',
      'profileDeleted', not v_profile_exists,
      'authUserDeleted', not v_auth_exists,
      'completed', false,
      'userMessage', 'Deletion processing'
    );
  end if;

  -- Both profile and Auth identity verified deleted -> terminal completed state
  update public.sba_account_deletion_requests
     set status = 'completed',
         profile_deleted_at = coalesce(profile_deleted_at, v_now),
         auth_user_deleted_at = coalesce(auth_user_deleted_at, v_now),
         identity_deleted_at = v_now,
         completed_at = v_now,
         failure_code = null,
         updated_at = v_now
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (request_id, from_status, to_status, actor_role, actor_id, note_code)
  values (p_request_id, v_req.status, 'completed', session_user::text, p_operator_id, 'IDENTITY_DELETED_AND_VERIFIED');

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'completed',
    'purgeAuditId', v_req.purge_audit_id,
    'profileDeleted', true,
    'authUserDeleted', true,
    'operatorId', p_operator_id,
    'completedAt', v_now,
    'userMessage', 'Account deletion complete'
  );
end;
$$;

alter function sba_internal.operator_delete_user_identity(uuid, text, text, text, timestamptz, text, text, boolean, boolean) owner to sba_purge_owner;
revoke all on function sba_internal.operator_delete_user_identity(uuid, text, text, text, timestamptz, text, text, boolean, boolean) from public, anon, authenticated, service_role;
grant execute on function sba_internal.operator_delete_user_identity(uuid, text, text, text, timestamptz, text, text, boolean, boolean) to sba_privacy_ops;
