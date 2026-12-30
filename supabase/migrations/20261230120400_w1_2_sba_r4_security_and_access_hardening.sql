-- =============================================================================
-- QCoach Studio — W1.2-SBA Migration 05 (R4 Comprehensive Hardening)
-- File: supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql
--
-- Addresses R4 Blocking Workstreams A, B, C, E, and G while preserving all 10
-- binding R3 deletion lifecycle states and DEC-SBA-01..11 Option A invariants:
--   A / G (R4-01..04, R4-15): Separate IdP/bastion operator MFA attestation
--         verification with key registry/revocation, durable one-time JTI replay
--         protection, and canonical UTC-second timestamp serialization.
--         Removes legacy self-signed operator attestation functions.
--   B     (R4-05): Server-enforced single-use user reauthentication proof bound
--         to (user_id, session_id) and server-observed auth_time (<= 5 min).
--         Removes reliance on client-supplied reauthentication timestamp.
--   C     (R4-06..08): Application-wide fail-closed account access block across
--         all inventoried QCoach tables (RESTRICTIVE RLS policies), public.is_admin(),
--         and all user-callable SECURITY DEFINER RPCs.
--   E     (R4-13..14): Durable idempotent signed-out completion notification
--         outbox (zero PII in SBA ledger; strictly gated on status = 'completed')
--         and privacy-preserving opaque receipt status check.
--
-- GOVERNANCE:
--   - SOURCE ONLY. Do NOT apply to hosted Supabase without explicit PO approval.
--   - Purge remains strictly private (sba_privacy_runner -> SET LOCAL ROLE
--     sba_privacy_ops -> sba_internal.*); zero public purge wrappers.
-- =============================================================================

begin;

grant usage on schema auth, extensions, sba_internal to sba_definer_owner, sba_purge_owner;
grant select on auth.users to sba_definer_owner;

-- Explicit RLS policies on public.profiles for NOBYPASSRLS sba_definer_owner / sba_purge_owner
-- (required when public.profiles has RLS enabled in real QCoach schema.sql)
do $$
begin
  if to_regclass('public.profiles') is not null then
    execute 'drop policy if exists p_profiles_sba_definer_read on public.profiles';
    execute 'create policy p_profiles_sba_definer_read on public.profiles for select to sba_definer_owner using (true)';
    execute 'drop policy if exists p_profiles_sba_purge_ops on public.profiles';
    execute 'create policy p_profiles_sba_purge_ops on public.profiles for all to sba_purge_owner using (true) with check (true)';
  end if;
end;
$$;

-- =============================================================================
-- 1. WORKSTREAM A & G: OPERATOR MFA ATTESTATION KEY REGISTRY, REPLAY PROTECTION,
--    AND CANONICAL UTC-SECOND SERIALIZATION (R4-01..04, R4-15)
-- =============================================================================

create table if not exists sba_internal.sba_operator_attestation_config (
  id integer primary key check (id = 1),
  expected_issuer text not null,
  expected_audience text not null,
  expected_environment text not null,
  max_ttl_seconds integer not null default 900 check (max_ttl_seconds between 60 and 900),
  max_clock_skew_seconds integer not null default 30 check (max_clock_skew_seconds between 0 and 60),
  updated_at timestamptz not null default now()
);

insert into sba_internal.sba_operator_attestation_config (
  id, expected_issuer, expected_audience, expected_environment, max_ttl_seconds, max_clock_skew_seconds
) values (
  1, 'https://idp.qcoach.internal/bastion', 'qcoach-sba-privacy-purge', 'production', 900, 30
) on conflict (id) do nothing;

create table if not exists sba_internal.sba_operator_attestation_keys (
  key_id text primary key check (char_length(btrim(key_id)) >= 4),
  issuer text not null,
  audience text not null,
  environment text not null,
  key_status text not null check (key_status in ('active', 'revoked')),
  vault_secret_name text not null check (char_length(btrim(vault_secret_name)) >= 4),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists sba_internal.sba_operator_attestation_jtis (
  jti text primary key check (char_length(btrim(jti)) >= 16),
  request_id uuid not null references public.sba_account_deletion_requests(id) on delete restrict,
  dsar_ticket_ref text not null,
  operator_id text not null,
  key_id text not null references sba_internal.sba_operator_attestation_keys(key_id) on delete restrict,
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz not null default now()
);

revoke all on sba_internal.sba_operator_attestation_config from public, anon, authenticated, service_role;
revoke all on sba_internal.sba_operator_attestation_keys from public, anon, authenticated, service_role;
revoke all on sba_internal.sba_operator_attestation_jtis from public, anon, authenticated, service_role;

grant select on sba_internal.sba_operator_attestation_config to sba_purge_owner;
grant select on sba_internal.sba_operator_attestation_keys to sba_purge_owner;
grant select, insert on sba_internal.sba_operator_attestation_jtis to sba_purge_owner;

-- Canonical UTC whole-second timestamp serializer (R4-15)
-- Matches JS: new Date(Math.floor(Date.parse(ts)/1000)*1000).toISOString().replace(/\.\d{3}Z$/, 'Z')
create or replace function sba_internal.canonical_utc_second(p_ts timestamptz)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select to_char(date_trunc('second', p_ts at time zone 'UTC'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
$$;

alter function sba_internal.canonical_utc_second(timestamptz) owner to sba_purge_owner;
revoke all on function sba_internal.canonical_utc_second(timestamptz) from public, anon, authenticated, service_role;
grant execute on function sba_internal.canonical_utc_second(timestamptz) to sba_purge_owner, sba_definer_owner;

-- Strict verifier for IdP/bastion-issued v1 operator MFA assertions (R4-01..04, R4-15)
create or replace function sba_internal.verify_operator_mfa_attestation_v2(
  p_request_id uuid,
  p_dsar_ticket_ref text,
  p_operator_id text,
  p_attestation jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg sba_internal.sba_operator_attestation_config%rowtype;
  v_key sba_internal.sba_operator_attestation_keys%rowtype;
  v_version text;
  v_issuer text;
  v_audience text;
  v_environment text;
  v_key_id text;
  v_jti text;
  v_req_str text;
  v_ticket text;
  v_op text;
  v_aal text;
  v_amr text;
  v_issued_raw text;
  v_expires_raw text;
  v_sig text;
  v_issued_at timestamptz;
  v_expires_at timestamptz;
  v_canon_issued text;
  v_canon_expires text;
  v_payload text;
  v_secret text;
  v_expected_sig text;
  v_now timestamptz := now();
begin
  if p_attestation is null or jsonb_typeof(p_attestation) <> 'object' then
    raise exception 'OPERATOR_ATTESTATION_MISSING: Signed IdP/bastion MFA attestation object is required.'
      using errcode = '42501';
  end if;

  if p_operator_id is null
     or char_length(btrim(p_operator_id)) < 4
     or lower(btrim(p_operator_id)) in ('admin', 'root', 'service_role', 'postgres', 'ops', 'system', 'operator', 'shared', 'anonymous')
     or lower(btrim(p_operator_id)) ~ '^(shared|generic|bot|svc|service|automation|team)[-_:]'
  then
    raise exception 'OPERATOR_IDENTITY_INVALID: Individual named operator identity is required; shared/generic IDs are forbidden.'
      using errcode = '42501';
  end if;

  select * into v_cfg from sba_internal.sba_operator_attestation_config where id = 1;
  if not found then
    raise exception 'OPERATOR_ATTESTATION_CONFIG_MISSING: Attestation verifier configuration is missing.'
      using errcode = '42501';
  end if;

  v_version := coalesce(p_attestation->>'version', '');
  v_issuer := coalesce(p_attestation->>'issuer', '');
  v_audience := coalesce(p_attestation->>'audience', '');
  v_environment := coalesce(p_attestation->>'environment', '');
  v_key_id := coalesce(p_attestation->>'key_id', '');
  v_jti := coalesce(p_attestation->>'jti', '');
  v_req_str := coalesce(p_attestation->>'request_id', '');
  v_ticket := coalesce(p_attestation->>'dsar_ticket_ref', '');
  v_op := coalesce(p_attestation->>'operator_id', '');
  v_aal := lower(coalesce(p_attestation->>'aal', ''));
  v_amr := lower(coalesce(p_attestation->>'amr', ''));
  v_issued_raw := coalesce(p_attestation->>'issued_at', '');
  v_expires_raw := coalesce(p_attestation->>'expires_at', '');
  v_sig := lower(coalesce(p_attestation->>'signature', ''));

  if v_version <> 'v1' then
    raise exception 'OPERATOR_ATTESTATION_UNSUPPORTED_VERSION: Attestation version must be v1.'
      using errcode = '42501';
  end if;

  if v_req_str <> p_request_id::text or v_ticket <> p_dsar_ticket_ref or v_op <> p_operator_id then
    raise exception 'OPERATOR_ATTESTATION_CLAIM_MISMATCH: Attestation claims do not match request, ticket, or operator.'
      using errcode = '42501';
  end if;

  if v_issuer <> v_cfg.expected_issuer then
    raise exception 'OPERATOR_ATTESTATION_ISSUER_MISMATCH: Untrusted attestation issuer.'
      using errcode = '42501';
  end if;

  if v_audience <> v_cfg.expected_audience then
    raise exception 'OPERATOR_ATTESTATION_AUDIENCE_MISMATCH: Attestation audience does not match target service.'
      using errcode = '42501';
  end if;

  if v_environment <> v_cfg.expected_environment then
    raise exception 'OPERATOR_ATTESTATION_ENV_MISMATCH: Attestation environment does not match target environment.'
      using errcode = '42501';
  end if;

  if v_aal not in ('aal2', 'aal3') then
    raise exception 'OPERATOR_MFA_AAL_REQUIRED: Attestation must prove aal2 or aal3.'
      using errcode = '42501';
  end if;

  if v_amr not in ('webauthn', 'totp', 'fido2', 'hardware_key') then
    raise exception 'OPERATOR_MFA_AMR_REQUIRED: Attestation must prove strong MFA method (webauthn, fido2, hardware_key, or totp).'
      using errcode = '42501';
  end if;

  if char_length(btrim(v_jti)) < 16 then
    raise exception 'OPERATOR_ATTESTATION_JTI_INVALID: Unique jti (>= 16 chars) is required.'
      using errcode = '42501';
  end if;

  begin
    if v_issued_raw = '' or v_expires_raw = '' then
      raise exception 'empty_ts';
    end if;
    v_issued_at := v_issued_raw::timestamptz;
    v_expires_at := v_expires_raw::timestamptz;
  exception when others then
    raise exception 'OPERATOR_ATTESTATION_INVALID_TIMESTAMP: Malformed issued_at or expires_at timestamp.'
      using errcode = '42501';
  end;

  if v_issued_at > v_now + make_interval(secs => v_cfg.max_clock_skew_seconds) then
    raise exception 'OPERATOR_ATTESTATION_FUTURE_TIMESTAMP: Attestation issued_at is in the future.'
      using errcode = '42501';
  end if;

  if v_expires_at <= v_issued_at then
    raise exception 'OPERATOR_ATTESTATION_INVALID_WINDOW: Attestation expires_at must be after issued_at.'
      using errcode = '42501';
  end if;

  if v_expires_at > v_issued_at + make_interval(secs => v_cfg.max_ttl_seconds) then
    raise exception 'OPERATOR_ATTESTATION_TTL_EXCEEDED: Attestation lifetime exceeds maximum allowed TTL.'
      using errcode = '42501';
  end if;

  if v_expires_at <= v_now then
    raise exception 'OPERATOR_ATTESTATION_EXPIRED: Attestation has expired.'
      using errcode = '42501';
  end if;

  select * into v_key from sba_internal.sba_operator_attestation_keys where key_id = v_key_id;
  if not found then
    raise exception 'OPERATOR_ATTESTATION_KEY_UNKNOWN: Signing key_id is not registered.'
      using errcode = '42501';
  end if;

  if v_key.key_status <> 'active' or v_key.revoked_at is not null then
    raise exception 'OPERATOR_ATTESTATION_KEY_REVOKED: Signing key_id has been revoked.'
      using errcode = '42501';
  end if;

  if v_key.issuer <> v_issuer or v_key.audience <> v_audience or v_key.environment <> v_environment then
    raise exception 'OPERATOR_ATTESTATION_KEY_SCOPE_MISMATCH: Key scope does not match attestation claims.'
      using errcode = '42501';
  end if;

  select ds.decrypted_secret into v_secret
    from vault.decrypted_secrets ds
   where ds.name = v_key.vault_secret_name
   limit 1;

  if v_secret is null or char_length(v_secret) < 16 then
    raise exception 'OPERATOR_ATTESTATION_SECRET_UNAVAILABLE: Verification key material unavailable in Vault.'
      using errcode = '42501';
  end if;

  v_canon_issued := sba_internal.canonical_utc_second(v_issued_at);
  v_canon_expires := sba_internal.canonical_utc_second(v_expires_at);

  v_payload := concat_ws('|',
    'v1',
    v_issuer,
    v_audience,
    v_environment,
    v_key_id,
    v_jti,
    v_req_str,
    v_ticket,
    v_op,
    v_aal,
    v_amr,
    v_canon_issued,
    v_canon_expires
  );

  v_expected_sig := encode(extensions.hmac(convert_to(v_payload, 'UTF8'), convert_to(v_secret, 'UTF8'), 'sha256'), 'hex');

  if v_sig = '' or char_length(v_sig) <> char_length(v_expected_sig) or v_sig <> v_expected_sig then
    raise exception 'OPERATOR_ATTESTATION_INVALID_SIGNATURE: Cryptographic signature verification failed.'
      using errcode = '42501';
  end if;

  begin
    insert into sba_internal.sba_operator_attestation_jtis (
      jti, request_id, dsar_ticket_ref, operator_id, key_id, issued_at, expires_at
    ) values (
      v_jti, p_request_id, p_dsar_ticket_ref, p_operator_id, v_key_id, v_issued_at, v_expires_at
    );
  exception when unique_violation then
    raise exception 'OPERATOR_ATTESTATION_REPLAYED: Attestation jti has already been consumed.'
      using errcode = '42501';
  end;

  return jsonb_build_object(
    'version', 'v1',
    'issuer', v_issuer,
    'audience', v_audience,
    'environment', v_environment,
    'keyId', v_key_id,
    'jti', v_jti,
    'aal', v_aal,
    'amr', v_amr,
    'issuedAt', v_canon_issued,
    'expiresAt', v_canon_expires
  );
end;
$$;

alter function sba_internal.verify_operator_mfa_attestation_v2(uuid, text, text, jsonb) owner to sba_purge_owner;
revoke all on function sba_internal.verify_operator_mfa_attestation_v2(uuid, text, text, jsonb) from public, anon, authenticated, service_role;

-- Remove legacy R3 self-signed operator attestation verifier and entrypoints
drop function if exists sba_internal.operator_execute_deletion_purge(uuid, text, text, text, text, timestamptz, text, text);
drop function if exists sba_internal.operator_delete_user_identity(uuid, text, text, text, timestamptz, text, text, boolean, boolean);
drop function if exists sba_internal.verify_operator_mfa_attestation(uuid, text, text, text, text, timestamptz, text, text);
drop function if exists sba_internal.resolve_operator_mfa_secret(text);

-- =============================================================================
-- 2. WORKSTREAM E: DURABLE SIGNED-OUT COMPLETION NOTIFICATION OUTBOX &
--    PRIVACY-PRESERVING RECEIPT STATUS CHECK (R4-13, R4-14)
-- =============================================================================

alter table public.sba_account_deletion_requests
  add column if not exists status_receipt_hash text;

create unique index if not exists idx_sba_del_req_receipt_hash
  on public.sba_account_deletion_requests(status_receipt_hash)
  where status_receipt_hash is not null;

create table if not exists public.sba_deletion_notifications (
  notification_id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique references public.sba_account_deletion_requests(id) on delete restrict,
  dsar_ticket_ref text not null,
  channel text not null default 'dsar_ticket_email_bridge'
    check (channel in ('dsar_ticket_email_bridge', 'privacy_portal_receipt')),
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed_retryable', 'failed_terminal')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_error_code text,
  provider_message_id text,
  enqueued_at timestamptz not null default now(),
  sent_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.sba_deletion_notifications enable row level security;
revoke all on public.sba_deletion_notifications from public, anon, authenticated, service_role;
grant select, insert, update on public.sba_deletion_notifications to sba_definer_owner, sba_purge_owner;

drop policy if exists p_sba_del_notif_definer on public.sba_deletion_notifications;
create policy p_sba_del_notif_definer on public.sba_deletion_notifications
  for all to sba_definer_owner using (true) with check (true);

drop policy if exists p_sba_del_notif_purge on public.sba_deletion_notifications;
create policy p_sba_del_notif_purge on public.sba_deletion_notifications
  for all to sba_purge_owner using (true) with check (true);

create or replace function sba_internal.enqueue_deletion_completion_notice(
  p_request_id uuid,
  p_channel text default 'dsar_ticket_email_bridge'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.sba_account_deletion_requests%rowtype;
  v_notif public.sba_deletion_notifications%rowtype;
begin
  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND: Unknown deletion request.'
      using errcode = 'P0002';
  end if;

  if v_req.status <> 'completed'
     or v_req.purge_audit_id is null
     or v_req.identity_deleted_at is null
  then
    raise exception 'COMPLETION_REQUIRED_BEFORE_NOTICE: Completion notification cannot be enqueued until purge audit and identity deletion are verified complete (current status: %).', v_req.status
      using errcode = '42501';
  end if;

  if v_req.dsar_ticket_ref is null or char_length(btrim(v_req.dsar_ticket_ref)) = 0 then
    raise exception 'DSAR_TICKET_REQUIRED: Completion notification requires a bound DSAR ticket reference.'
      using errcode = '42501';
  end if;

  insert into public.sba_deletion_notifications (
    request_id, dsar_ticket_ref, channel, status
  ) values (
    p_request_id, v_req.dsar_ticket_ref, coalesce(nullif(btrim(p_channel), ''), 'dsar_ticket_email_bridge'), 'pending'
  )
  on conflict (request_id) do nothing;

  select * into v_notif
    from public.sba_deletion_notifications
   where request_id = p_request_id;

  return jsonb_build_object(
    'notificationId', v_notif.notification_id,
    'requestId', v_notif.request_id,
    'dsarTicketRef', v_notif.dsar_ticket_ref,
    'channel', v_notif.channel,
    'status', v_notif.status,
    'attemptCount', v_notif.attempt_count,
    'enqueuedAt', v_notif.enqueued_at,
    'sentAt', v_notif.sent_at
  );
end;
$$;

alter function sba_internal.enqueue_deletion_completion_notice(uuid, text) owner to sba_purge_owner;
revoke all on function sba_internal.enqueue_deletion_completion_notice(uuid, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.enqueue_deletion_completion_notice(uuid, text) to sba_privacy_ops;

create or replace function sba_internal.record_notification_delivery_attempt(
  p_request_id uuid,
  p_outcome text,
  p_provider_message_id text default null,
  p_error_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_notif public.sba_deletion_notifications%rowtype;
  v_outcome text := lower(btrim(coalesce(p_outcome, '')));
begin
  if v_outcome not in ('sent', 'failed_retryable', 'failed_terminal') then
    raise exception 'INVALID_NOTIFICATION_OUTCOME: Outcome must be sent, failed_retryable, or failed_terminal.'
      using errcode = '22023';
  end if;

  select * into v_notif
    from public.sba_deletion_notifications
   where request_id = p_request_id
   for update;

  if not found then
    raise exception 'NOTIFICATION_NOT_FOUND: No completion notification enqueued for this request.'
      using errcode = 'P0002';
  end if;

  if v_notif.status = 'sent' then
    return jsonb_build_object(
      'notificationId', v_notif.notification_id,
      'requestId', v_notif.request_id,
      'status', v_notif.status,
      'attemptCount', v_notif.attempt_count,
      'providerMessageId', v_notif.provider_message_id,
      'sentAt', v_notif.sent_at,
      'alreadySent', true
    );
  end if;

  if v_outcome = 'sent' then
    update public.sba_deletion_notifications
       set status = 'sent',
           attempt_count = attempt_count + 1,
           provider_message_id = coalesce(nullif(btrim(p_provider_message_id), ''), provider_message_id),
           last_error_code = null,
           sent_at = now(),
           updated_at = now()
     where request_id = p_request_id
     returning * into v_notif;
  else
    update public.sba_deletion_notifications
       set status = v_outcome,
           attempt_count = attempt_count + 1,
           last_error_code = coalesce(nullif(btrim(p_error_code), ''), 'DELIVERY_FAILED'),
           updated_at = now()
     where request_id = p_request_id
     returning * into v_notif;
  end if;

  return jsonb_build_object(
    'notificationId', v_notif.notification_id,
    'requestId', v_notif.request_id,
    'status', v_notif.status,
    'attemptCount', v_notif.attempt_count,
    'lastErrorCode', v_notif.last_error_code,
    'providerMessageId', v_notif.provider_message_id,
    'sentAt', v_notif.sent_at,
    'alreadySent', false
  );
end;
$$;

alter function sba_internal.record_notification_delivery_attempt(uuid, text, text, text) owner to sba_purge_owner;
revoke all on function sba_internal.record_notification_delivery_attempt(uuid, text, text, text) from public, anon, authenticated, service_role;
grant execute on function sba_internal.record_notification_delivery_attempt(uuid, text, text, text) to sba_privacy_ops;

-- Privacy-preserving signed-out receipt status check (R4-14)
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

  v_hash := encode(extensions.digest(convert_to(v_tok, 'UTF8'), 'sha256'), 'hex');

  select * into v_req
    from public.sba_account_deletion_requests
   where status_receipt_hash = v_hash
   limit 1;

  if not found then
    return jsonb_build_object('found', false);
  end if;

  select n.status into v_notif_status
    from public.sba_deletion_notifications n
   where n.request_id = v_req.id
   limit 1;

  return jsonb_build_object(
    'found', true,
    'status', v_req.status,
    'submittedAt', sba_internal.canonical_utc_second(v_req.created_at),
    'completedAt', case when v_req.completed_at is not null then sba_internal.canonical_utc_second(v_req.completed_at) else null end,
    'notificationStatus', coalesce(v_notif_status, case when v_req.status = 'completed' then 'pending' else 'not_applicable' end)
  );
end;
$$;

alter function public.sba_check_deletion_receipt_status(text) owner to sba_definer_owner;
revoke all on function public.sba_check_deletion_receipt_status(text) from public, service_role;
grant execute on function public.sba_check_deletion_receipt_status(text) to anon, authenticated;

-- =============================================================================
-- 3. UPGRADED OPERATOR PURGE & IDENTITY DELETION ENTRYPOINTS USING V2 VERIFIER
--    (R4-01..04, R4-13, R4-17)
-- =============================================================================

create or replace function sba_internal.operator_execute_deletion_purge(
  p_request_id uuid,
  p_dsar_ticket_ref text,
  p_operator_id text,
  p_attestation jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_req public.sba_account_deletion_requests%rowtype;
  v_approval_count integer;
  v_verified_meta jsonb;
  v_purge_res jsonb;
  v_audit_id uuid;
begin
  if current_user <> 'sba_purge_owner' and not pg_has_role(session_user, 'sba_privacy_ops', 'member') then
    raise exception 'UNAUTHORIZED_OPERATOR_ROLE: Purge must run via sba_privacy_ops role.'
      using errcode = '42501';
  end if;

  select * into v_req
    from public.sba_account_deletion_requests
   where id = p_request_id
   for update;

  if not found then
    raise exception 'DELETION_REQUEST_NOT_FOUND: Deletion request % not found.', p_request_id
      using errcode = 'P0002';
  end if;

  if v_req.dsar_ticket_ref is distinct from p_dsar_ticket_ref then
    raise exception 'DSAR_TICKET_MISMATCH: Bound DSAR ticket does not match.'
      using errcode = '42501';
  end if;

  if v_req.status not in ('approved_for_operator', 'purge_in_progress', 'failed_retryable') then
    raise exception 'INVALID_STATE_FOR_PURGE: Request must be approved_for_operator before purge (current: %).', v_req.status
      using errcode = '42501';
  end if;

  select count(distinct approver_id) into v_approval_count
    from public.sba_deletion_approvals
   where request_id = p_request_id
     and dsar_ticket_ref = p_dsar_ticket_ref;

  if v_approval_count < 2 then
    raise exception 'TWO_PERSON_APPROVAL_REQUIRED: Two distinct admin approvals are required (found %).', v_approval_count
      using errcode = '42501';
  end if;

  v_verified_meta := sba_internal.verify_operator_mfa_attestation_v2(
    p_request_id, p_dsar_ticket_ref, p_operator_id, p_attestation
  );

  update public.sba_account_deletion_requests
     set status = 'purge_in_progress',
         operator_actor_id = p_operator_id,
         operator_mfa_aal = v_verified_meta->>'aal',
         operator_mfa_amr = v_verified_meta->>'amr',
         operator_mfa_verified_at = now(),
         updated_at = now()
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, v_req.status, 'purge_in_progress', 'sba_privacy_ops', p_operator_id,
    'ATTESTATION_V2_VERIFIED:' || (v_verified_meta->>'keyId')
  );

  v_purge_res := sba_internal.privacy_purge_user_data(
    v_req.user_id,
    p_dsar_ticket_ref,
    'v1'
  );
  select a.id into v_audit_id
    from public.sba_privacy_purge_audit a
   where a.operator_ticket_ref = p_dsar_ticket_ref
   order by a.purged_at desc
   limit 1;

  if v_audit_id is null then
    raise exception 'PURGE_AUDIT_MISSING: Private purge did not return a verified audit_id.'
      using errcode = '42501';
  end if;

  update public.sba_account_deletion_requests
     set status = 'purge_verified',
         purge_audit_id = v_audit_id,
         purge_verified_at = now(),
         updated_at = now()
   where id = p_request_id;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    p_request_id, 'purge_in_progress', 'purge_verified', 'sba_privacy_ops', p_operator_id,
    'PURGE_AUDIT_VERIFIED'
  );

  return jsonb_build_object(
    'requestId', p_request_id,
    'status', 'purge_verified',
    'auditId', v_audit_id,
    'attestation', v_verified_meta,
    'purgeResult', v_purge_res
  );
end;
$$;

alter function sba_internal.operator_execute_deletion_purge(uuid, text, text, jsonb) owner to sba_purge_owner;
revoke all on function sba_internal.operator_execute_deletion_purge(uuid, text, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function sba_internal.operator_execute_deletion_purge(uuid, text, text, jsonb) to sba_privacy_ops;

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
           profile_deleted_at = coalesce(profile_deleted_at, v_now),
           auth_user_deleted_at = coalesce(auth_user_deleted_at, v_now),
           identity_deleted_at = v_now,
           completed_at = v_now,
           updated_at = v_now
     where id = p_request_id;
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

-- =============================================================================
-- 4. WORKSTREAM B: SERVER-ENFORCED USER REAUTHENTICATION PROOF (R4-05)
-- =============================================================================

create table if not exists sba_internal.sba_user_reauth_proofs (
  proof_id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  session_id text not null check (char_length(btrim(session_id)) >= 4),
  proof_hash text not null unique check (proof_hash ~ '^[0-9a-f]{64}$'),
  auth_time timestamptz not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  consumed_by_request_id uuid references public.sba_account_deletion_requests(id) on delete restrict
);

revoke all on sba_internal.sba_user_reauth_proofs from public, anon, authenticated, service_role;
grant select, insert, update on sba_internal.sba_user_reauth_proofs to sba_definer_owner;

create or replace function public.sba_issue_reauth_proof(
  p_session_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_claims jsonb := '{}'::jsonb;
  v_jwt_session_id text;
  v_session_id text;
  v_auth_time timestamptz;
  v_now timestamptz := now();
  v_token text;
  v_hash text;
  v_expires_at timestamptz;
  v_proof_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED: Authenticated user session required.'
      using errcode = '42501';
  end if;

  if public.sba_is_account_access_blocked(v_uid) then
    raise exception 'ACCOUNT_DELETION_PENDING: Account access is blocked pending deletion.'
      using errcode = '42501';
  end if;

  begin
    v_claims := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_claims := '{}'::jsonb;
  end;

  v_jwt_session_id := nullif(btrim(coalesce(v_claims->>'session_id', '')), '');
  if v_jwt_session_id is not null and p_session_id is not null and btrim(p_session_id) <> '' and v_jwt_session_id <> btrim(p_session_id) then
    raise exception 'REAUTH_SESSION_MISMATCH: Supplied session_id does not match authenticated JWT session.'
      using errcode = '42501';
  end if;
  v_session_id := coalesce(v_jwt_session_id, nullif(btrim(coalesce(p_session_id, '')), ''));

  if v_session_id is null or char_length(v_session_id) < 4 then
    raise exception 'REAUTH_SESSION_REQUIRED: Active session identifier is required.'
      using errcode = '42501';
  end if;

  -- Server-observed auth_time ONLY (JWT auth_time claim, else auth.users.last_sign_in_at)
  if v_claims ? 'auth_time' and (v_claims->>'auth_time') ~ '^[0-9]+(\.[0-9]+)?$' then
    v_auth_time := to_timestamp((v_claims->>'auth_time')::double precision);
  else
    select u.last_sign_in_at into v_auth_time
      from auth.users u
     where u.id = v_uid;
  end if;

  if v_auth_time is null then
    raise exception 'REAUTH_REQUIRED: Server cannot verify recent authentication timestamp.'
      using errcode = '42501';
  end if;

  if v_auth_time > v_now + interval '30 seconds' then
    raise exception 'REAUTH_INVALID_TIMESTAMP: Server authentication timestamp is in the future.'
      using errcode = '42501';
  end if;

  if (v_now - v_auth_time) > interval '5 minutes' then
    raise exception 'REAUTH_EXPIRED: Recent reauthentication within 5 minutes is required before account deletion.'
      using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');
  v_expires_at := least(v_now + interval '5 minutes', v_auth_time + interval '5 minutes');

  insert into sba_internal.sba_user_reauth_proofs (
    user_id, session_id, proof_hash, auth_time, issued_at, expires_at
  ) values (
    v_uid, v_session_id, v_hash, v_auth_time, v_now, v_expires_at
  ) returning proof_id into v_proof_id;

  return jsonb_build_object(
    'proofId', v_proof_id,
    'proofToken', v_token,
    'sessionId', v_session_id,
    'authTime', sba_internal.canonical_utc_second(v_auth_time),
    'expiresAt', sba_internal.canonical_utc_second(v_expires_at)
  );
end;
$$;

alter function public.sba_issue_reauth_proof(text) owner to sba_definer_owner;
revoke all on function public.sba_issue_reauth_proof(text) from public, anon, service_role;
grant execute on function public.sba_issue_reauth_proof(text) to authenticated;

drop function if exists public.sba_create_deletion_request(uuid, text);

create or replace function public.sba_create_deletion_request(
  p_idempotency_key uuid,
  p_reauth_proof_token text,
  p_confirmation_phrase text default 'DELETE',
  p_session_id text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_claims jsonb := '{}'::jsonb;
  v_jwt_session_id text;
  v_effective_session_id text;
  v_existing public.sba_account_deletion_requests%rowtype;
  v_proof sba_internal.sba_user_reauth_proofs%rowtype;
  v_proof_hash text;
  v_req_id uuid;
  v_receipt_token text;
  v_receipt_hash text;
  v_revoked_count integer := 0;
  v_now timestamptz := now();
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED: Authenticated user session required.'
      using errcode = '42501';
  end if;

  if p_idempotency_key is null then
    raise exception 'IDEMPOTENCY_KEY_REQUIRED: Valid UUID idempotency key is required.'
      using errcode = '22023';
  end if;

  select * into v_existing
    from public.sba_account_deletion_requests
   where user_id = v_uid
     and idempotency_key = p_idempotency_key
   limit 1;

  if found then
    return jsonb_build_object(
      'requestId', v_existing.id,
      'idempotencyKey', v_existing.idempotency_key,
      'status', v_existing.status,
      'completed', (v_existing.status = 'completed'),
      'idempotentReplay', true,
      'submittedAt', sba_internal.canonical_utc_second(v_existing.created_at)
    );
  end if;

  if btrim(coalesce(p_confirmation_phrase, '')) <> 'DELETE' then
    raise exception 'CONFIRMATION_PHRASE_REQUIRED: Exact confirmation phrase DELETE is required.'
      using errcode = '22023';
  end if;

  if p_reauth_proof_token is null or btrim(p_reauth_proof_token) !~ '^[0-9a-fA-F]{64}$' then
    raise exception 'REAUTH_PROOF_REQUIRED: Valid server-issued reauthentication proof token is required.'
      using errcode = '42501';
  end if;

  begin
    v_claims := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  exception when others then
    v_claims := '{}'::jsonb;
  end;

  v_jwt_session_id := nullif(btrim(coalesce(v_claims->>'session_id', '')), '');
  if v_jwt_session_id is not null and p_session_id is not null and btrim(p_session_id) <> '' and v_jwt_session_id <> btrim(p_session_id) then
    raise exception 'REAUTH_SESSION_MISMATCH: Supplied session_id does not match authenticated JWT session.'
      using errcode = '42501';
  end if;
  v_effective_session_id := coalesce(v_jwt_session_id, nullif(btrim(coalesce(p_session_id, '')), ''));

  v_proof_hash := encode(extensions.digest(convert_to(lower(btrim(p_reauth_proof_token)), 'UTF8'), 'sha256'), 'hex');

  select * into v_proof
    from sba_internal.sba_user_reauth_proofs
   where proof_hash = v_proof_hash
   for update;

  if not found then
    raise exception 'REAUTH_PROOF_INVALID: Server-issued reauthentication proof was not found.'
      using errcode = '42501';
  end if;

  if v_proof.user_id <> v_uid then
    raise exception 'REAUTH_PROOF_CROSS_ACCOUNT: Reauthentication proof belongs to a different account.'
      using errcode = '42501';
  end if;

  if v_effective_session_id is null or v_proof.session_id <> v_effective_session_id then
    raise exception 'REAUTH_SESSION_MISMATCH: Reauthentication proof is bound to a different session.'
      using errcode = '42501';
  end if;

  if v_proof.consumed_at is not null then
    raise exception 'REAUTH_PROOF_REPLAYED: Reauthentication proof has already been consumed.'
      using errcode = '42501';
  end if;

  if v_proof.expires_at <= v_now or (v_now - v_proof.auth_time) > interval '5 minutes' then
    raise exception 'REAUTH_PROOF_EXPIRED: Reauthentication proof has expired; reauthenticate again.'
      using errcode = '42501';
  end if;

  select * into v_existing
    from public.sba_account_deletion_requests
   where user_id = v_uid
     and status <> 'completed'
   limit 1;

  if found then
    return jsonb_build_object(
      'requestId', v_existing.id,
      'idempotencyKey', v_existing.idempotency_key,
      'status', v_existing.status,
      'completed', false,
      'alreadyPending', true,
      'submittedAt', sba_internal.canonical_utc_second(v_existing.created_at)
    );
  end if;

  v_receipt_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_receipt_hash := encode(extensions.digest(convert_to(v_receipt_token, 'UTF8'), 'sha256'), 'hex');

  v_revoked_count := sba_internal.revoke_user_auth_sessions(v_uid);

  insert into public.sba_account_deletion_requests (
    user_id, idempotency_key, status, access_blocked_at, revoked_session_count, status_receipt_hash
  ) values (
    v_uid, p_idempotency_key, 'awaiting_approvals', v_now, v_revoked_count, v_receipt_hash
  ) returning id into v_req_id;

  update sba_internal.sba_user_reauth_proofs
     set consumed_at = v_now,
         consumed_by_request_id = v_req_id
   where proof_id = v_proof.proof_id;

  insert into public.sba_account_access_blocks (
    user_id, request_id, blocked_at, revoked_session_count, reason
  ) values (
    v_uid, v_req_id, v_now, v_revoked_count, 'account_deletion_requested'
  )
  on conflict (user_id) do update
    set request_id = excluded.request_id,
        blocked_at = excluded.blocked_at,
        revoked_session_count = excluded.revoked_session_count,
        reason = excluded.reason;

  insert into public.sba_deletion_state_transitions (
    request_id, from_status, to_status, actor_role, actor_id, note_code
  ) values (
    v_req_id, null, 'awaiting_approvals', 'authenticated', v_uid::text,
    'SERVER_REAUTH_VERIFIED_ACCESS_BLOCKED'
  );

  return jsonb_build_object(
    'requestId', v_req_id,
    'idempotencyKey', p_idempotency_key,
    'status', 'awaiting_approvals',
    'completed', false,
    'receiptToken', v_receipt_token,
    'revokedSessionCount', v_revoked_count,
    'accessBlockedAt', sba_internal.canonical_utc_second(v_now),
    'submittedAt', sba_internal.canonical_utc_second(v_now)
  );
end;
$$;

alter function public.sba_create_deletion_request(uuid, text, text, text) owner to sba_definer_owner;
revoke all on function public.sba_create_deletion_request(uuid, text, text, text) from public, anon, service_role;
grant execute on function public.sba_create_deletion_request(uuid, text, text, text) to authenticated;

-- =============================================================================
-- 5. WORKSTREAM C: APPLICATION-WIDE FAIL-CLOSED ACCOUNT ACCESS BLOCK
--    (R4-06, R4-07, R4-08)
-- =============================================================================

do $$
begin
  if to_regprocedure('public.is_admin()') is not null then
    execute $fn$
      create or replace function public.is_admin()
      returns boolean
      language sql
      security definer
      stable
      set search_path = ''
      as $body$
        select
          not public.sba_is_account_access_blocked(auth.uid())
          and exists (
            select 1
              from public.profiles p
             where p.id = auth.uid()
               and p.role = 'admin'
          );
      $body$;
    $fn$;
  end if;
end;
$$;

do $$
declare
  v_tables text[] := array[
    'profiles',
    'song_progress',
    'drill_scorecards',
    'practice_events',
    'community_song_submissions',
    'instrument_learning_states',
    'guest_progress_migrations',
    'subscription_plans',
    'user_subscriptions',
    'account_achievement_preferences',
    'achievement_drill_thresholds',
    'achievement_event_inbox',
    'achievement_ledger',
    'achievement_day_facts',
    'achievement_guest_imports',
    'achievement_guest_import_batches',
    'account_analytics_preferences',
    'analytics_events',
    'analytics_daily_rollups',
    'analytics_governance_audit_log',
    'experiment_definitions',
    'experiment_assignments',
    'analytics_reporting_domains',
    'analytics_disclosure_ledger',
    'assessment_sessions',
    'assessment_evidence_ledger',
    'assessment_mastery_projections',
    'sba_rate_limit_buckets',
    'sba_account_deletion_requests'
  ];
  v_tbl text;
begin
  foreach v_tbl in array v_tables loop
    if to_regclass('public.' || v_tbl) is not null then
      execute format('alter table public.%I enable row level security', v_tbl);
      execute format('drop policy if exists p_sba_restrictive_block_access on public.%I', v_tbl);
      execute format(
        'create policy p_sba_restrictive_block_access on public.%I as restrictive for all to authenticated using (not public.sba_is_account_access_blocked(auth.uid())) with check (not public.sba_is_account_access_blocked(auth.uid()))',
        v_tbl
      );
    end if;
  end loop;
end;
$$;

do $$
declare
  v_target record;
  v_proc oid;
  v_args text;
  v_identity_args text;
  v_call_args text;
  v_ret text;
  v_vol text;
  v_impl_name text;
begin
  for v_target in
    select * from (values
      ('get_my_entitlements'),
      ('set_account_achievement_timezone'),
      ('submit_achievement_event'),
      ('sync_client_reported_achievements'),
      ('import_guest_achievements'),
      ('get_my_analytics_preferences'),
      ('set_analytics_consent'),
      ('ingest_analytics_events'),
      ('get_or_create_experiment_assignment')
    ) as t(fn_name)
  loop
    for v_proc in
      select p.oid
        from pg_proc p
        join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'
         and p.proname = v_target.fn_name
    loop
      select oidvectortypes(proargtypes) into v_identity_args from pg_proc where oid = v_proc;
      v_impl_name := v_target.fn_name || '_r4_impl';

      if to_regprocedure(format('sba_internal.%I(%s)', v_impl_name, v_identity_args)) is null then
        v_args := pg_get_function_arguments(v_proc);
        v_ret := pg_get_function_result(v_proc);
        select case p.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end
          into v_vol
          from pg_proc p where p.oid = v_proc;

        select coalesce(string_agg('$' || gs::text, ', '), '')
          into v_call_args
          from generate_series(1, (select pronargs from pg_proc where oid = v_proc)) as gs;

        execute format('alter function public.%I(%s) set schema sba_internal', v_target.fn_name, v_identity_args);
        execute format('alter function sba_internal.%I(%s) rename to %I', v_target.fn_name, v_identity_args, v_impl_name);
        execute format('revoke all on function sba_internal.%I(%s) from public, anon, authenticated, service_role', v_impl_name, v_identity_args);

        execute format($wrap$
          create or replace function public.%I(%s)
          returns %s
          language plpgsql
          security definer
          %s
          set search_path = ''
          as $body$
          begin
            if auth.uid() is not null and public.sba_is_account_access_blocked(auth.uid()) then
              raise exception 'ACCOUNT_DELETION_PENDING: Account access is blocked pending deletion.'
                using errcode = '42501';
            end if;
            return sba_internal.%I(%s);
          end;
          $body$;
        $wrap$, v_target.fn_name, v_args, v_ret, v_vol, v_impl_name, v_call_args);

        execute format('revoke all on function public.%I(%s) from public, anon', v_target.fn_name, v_identity_args);
        execute format('grant execute on function public.%I(%s) to authenticated', v_target.fn_name, v_identity_args);
      end if;
    end loop;
  end loop;
end;
$$;

commit;
