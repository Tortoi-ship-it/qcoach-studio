-- =============================================================================
-- QCoach Studio — W1.2-SBA Migration 06 (R5 Forward Hardening)
-- File: 20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql
--
-- R5 CORRECTIONS (DOES NOT REWRITE MIG-05 HISTORY):
-- - R5-05: `public.sba_issue_reauth_proof` STRICTLY requires numeric JWT `auth_time`
--   claim from `request.jwt.claims`. Removes unsafe fallback to `auth.users.last_sign_in_at`
--   and never falls back to JWT `iat`.
-- - R5-06: Both `public.sba_issue_reauth_proof` and `public.sba_create_deletion_request`
--   STRICTLY require non-empty JWT `session_id` claim from `request.jwt.claims`.
--   Removes unsafe fallback to caller-supplied `p_session_id`. If caller passes
--   `p_session_id`, exact equality with JWT `session_id` is enforced.
-- - R5-09 / R5-11: Hardens `sba_internal.record_notification_delivery_attempt` to
--   reject email-like PII in `provider_message_id` or `error_code`, and adds
--   `sba_internal.get_deletion_notification_outbox(uuid)` for zero-PII bridge reads
--   under `sba_privacy_ops`.
-- =============================================================================

begin;

-- 1. Hardened `public.sba_issue_reauth_proof` (R5-05, R5-06)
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
  v_raw_auth_time text;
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

  -- R5-06: STRICT JWT session_id requirement; NO caller-supplied fallback
  v_jwt_session_id := nullif(btrim(coalesce(v_claims->>'session_id', '')), '');
  if v_jwt_session_id is null or char_length(v_jwt_session_id) < 4 then
    raise exception 'REAUTH_SESSION_REQUIRED: Verified JWT session_id claim is required; caller fallback is forbidden.'
      using errcode = '42501';
  end if;

  if p_session_id is not null and btrim(p_session_id) <> '' and v_jwt_session_id <> btrim(p_session_id) then
    raise exception 'REAUTH_SESSION_MISMATCH: Supplied session_id does not match authenticated JWT session.'
      using errcode = '42501';
  end if;

  -- R5-05: STRICT numeric JWT auth_time requirement; NO fallback to auth.users.last_sign_in_at or iat
  if not (v_claims ? 'auth_time') then
    raise exception 'REAUTH_REQUIRED: Verified JWT auth_time claim is required; account-level last_sign_in_at fallback is forbidden.'
      using errcode = '42501';
  end if;

  v_raw_auth_time := btrim(coalesce(v_claims->>'auth_time', ''));
  if v_raw_auth_time !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'REAUTH_INVALID_TIMESTAMP: Verified JWT auth_time claim must be a numeric Unix timestamp.'
      using errcode = '42501';
  end if;

  v_auth_time := to_timestamp(v_raw_auth_time::double precision);

  if v_auth_time > v_now + interval '30 seconds' then
    raise exception 'REAUTH_INVALID_TIMESTAMP: Verified JWT auth_time is in the future.'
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
    v_uid, v_jwt_session_id, v_hash, v_auth_time, v_now, v_expires_at
  ) returning proof_id into v_proof_id;

  return jsonb_build_object(
    'proofId', v_proof_id,
    'proofToken', v_token,
    'sessionId', v_jwt_session_id,
    'authTime', sba_internal.canonical_utc_second(v_auth_time),
    'expiresAt', sba_internal.canonical_utc_second(v_expires_at)
  );
end;
$$;

alter function public.sba_issue_reauth_proof(text) owner to sba_definer_owner;
revoke all on function public.sba_issue_reauth_proof(text) from public, anon, service_role;
grant execute on function public.sba_issue_reauth_proof(text) to authenticated;

-- 2. Hardened `public.sba_create_deletion_request` (R5-06, R5-08)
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

  -- R5-06: STRICT JWT session_id requirement; NO caller-supplied fallback
  v_jwt_session_id := nullif(btrim(coalesce(v_claims->>'session_id', '')), '');
  if v_jwt_session_id is null or char_length(v_jwt_session_id) < 4 then
    raise exception 'REAUTH_SESSION_REQUIRED: Verified JWT session_id claim is required; caller fallback is forbidden.'
      using errcode = '42501';
  end if;

  if p_session_id is not null and btrim(p_session_id) <> '' and v_jwt_session_id <> btrim(p_session_id) then
    raise exception 'REAUTH_SESSION_MISMATCH: Supplied session_id does not match authenticated JWT session.'
      using errcode = '42501';
  end if;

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

  if v_proof.session_id <> v_jwt_session_id then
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
    'SERVER_REAUTH_JWT_VERIFIED_ACCESS_BLOCKED'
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

-- 3. Zero-PII guard on `sba_internal.record_notification_delivery_attempt` (R5-11)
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

  if (p_provider_message_id is not null and p_provider_message_id ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}')
     or (p_error_code is not null and p_error_code ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}')
  then
    raise exception 'PII_FORBIDDEN_IN_NOTIFICATION_RECORD: Email-like PII is forbidden in provider_message_id or error_code.'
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

-- 4. Private read helper for zero-PII DSAR bridge outbox inspection (R5-10, R5-11)
create or replace function sba_internal.get_deletion_notification_outbox(
  p_request_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_notif public.sba_deletion_notifications%rowtype;
begin
  select * into v_notif
    from public.sba_deletion_notifications
   where request_id = p_request_id
   limit 1;

  if not found then
    return jsonb_build_object('not_found', true);
  end if;

  return jsonb_build_object(
    'notification_id', v_notif.notification_id,
    'request_id', v_notif.request_id,
    'dsar_ticket_ref', v_notif.dsar_ticket_ref,
    'channel', v_notif.channel,
    'status', v_notif.status,
    'attempt_count', v_notif.attempt_count,
    'provider_message_id', v_notif.provider_message_id,
    'last_error_code', v_notif.last_error_code,
    'enqueued_at', v_notif.enqueued_at,
    'sent_at', v_notif.sent_at
  );
end;
$$;

alter function sba_internal.get_deletion_notification_outbox(uuid) owner to sba_purge_owner;
revoke all on function sba_internal.get_deletion_notification_outbox(uuid) from public, anon, authenticated, service_role;
grant execute on function sba_internal.get_deletion_notification_outbox(uuid) to sba_privacy_ops;

commit;
