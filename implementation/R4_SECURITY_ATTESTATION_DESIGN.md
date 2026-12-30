# QCoach Studio W1.2-SBA — R4 Security Attestation, Reauthentication & Notification Design

- **Document Role:** Developer R4 Security Architecture & Implementation Design Record (pending independent Architect review)
- **Baseline:** `https://github.com/Tortoi-ship-it/qcoach-studio`, branch `main`, commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`2026-12-29T10:30:54Z`)
- **Decision Alignment:** `DEC-SBA-01` through `DEC-SBA-11 Option A` verbatim (zero Option B privileged worker; purge remains strictly private via `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops -> sba_internal.*`)
- **Primary Migration:** `supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql` (MIG-05)

## 1. Threat Model & R3 Failure Modes Closed

R3 failed Architect review because the operator runner (`scripts/operator_sba_deletion_runner.mjs`) held the HMAC signing key and minted its own operator MFA attestations, allowing a compromised runner process or host to forge MFA assertions. R4 separates attestation issuance from execution, binds all security-critical claims, enforces durable server-side replay protection, replaces client-trusted user reauthentication timestamps with server-issued single-use proofs, closes access across every QCoach data/API surface upon account block, and delivers completion status/notifications without requiring a revoked session or storing PII in the outbox.

## 2. Operator MFA Attestation Architecture (`R4-01` – `R4-04`, `R4-15`)

### 2.1 Trust Boundary: Separate Trusted IdP/Bastion Issuer vs. Secret-Free Runner
- **Trusted Issuer (`scripts/operator_attestation_provider_client.mjs (production contract; synthetic test fixture moved to tests/fixtures/fake_operator_attestation_issuer.mjs)`):** Represents the isolated enterprise IdP/bastion service. Encapsulates the signing secret inside a private closure (`createTrustedIdpBastionIssuer`) and never returns or exposes the key to callers. Issues short-lived (default 180s, max 300s) signed attestations only after verifying an individual non-shared `operatorSubject` (rejecting shared identities such as `admin`, `root`, `service`, `sba_privacy_runner`, `system`, `bot`, `shared`) and `aal2`/`aal3` with MFA `amr` factors (`webauthn`/`totp`/`hardware_key`/`fido2`/`mfa`).
- **Secret-Free Operator Runner (`scripts/operator_sba_deletion_runner.mjs`):** Contains **zero** HMAC, `crypto.createHmac`, signing-key, or secret-derivation logic. Explicitly throws `RUNNER_SECRET_FORBIDDEN` if any signing secret (`signingSecret`, `hmacSecret`, `privateKey`, `mfaSecret`, `attestationSecret`) is passed via arguments or environment. Accepts only a pre-issued opaque attestation object from the external IdP/bastion issuer and forwards its fields to `sba_internal.operator_execute_deletion_purge` and `sba_internal.operator_delete_user_identity` under `SET LOCAL ROLE sba_privacy_ops`.

### 2.2 Key Custody, Rotation & Revocation
- **Key Registry (`sba_internal.sba_operator_attestation_keys`):** Stores `key_id`, `issuer`, `algorithm` (`hmac-sha256-v2`), `key_status` (`active` | `revoked`), `vault_secret_ref` (Supabase Vault reference name for staging/production; local test key material stored only in restricted `sba_internal` column inaccessible to `public`, `anon`, `authenticated`, `service_role`, or `sba_privacy_runner`), `valid_from`, `valid_until`, and `revoked_at`.
- **Environment & Audience Binding (`sba_internal.sba_operator_attestation_config`):** Single-row (`id = 1`) immutable environment anchor binding `expected_issuer`, `expected_audience`, `expected_environment`, and `max_ttl_seconds` (capped at `300`).
- **Rotation & Revocation:** Adding a new `active` `key_id` enables zero-downtime key rotation; marking an old `key_id` as `revoked` (or past `valid_until`) causes `sba_internal.verify_operator_mfa_attestation_v2` to fail closed immediately with `42501: OPERATOR_ATTESTATION_KEY_REVOKED`.

### 2.3 Canonical UTC-Second Signing Contract v1 (`R4-15`)
Both JavaScript (`canonicalizeUtcSecond` in `scripts/operator_attestation_provider_client.mjs (production contract; synthetic test fixture moved to tests/fixtures/fake_operator_attestation_issuer.mjs)`) and PostgreSQL (`sba_internal.canonical_utc_second(timestamptz)` in MIG-05) normalize any timezone offset or fractional-second timestamp to exact UTC second precision: `YYYY-MM-DDTHH:MM:SSZ` (`date_trunc('second', ts AT TIME ZONE 'UTC')`).

Canonical signing payload (pipe-delimited, 14 fixed fields):
```text
w12_sba_op_mfa_v2|<key_id>|<issuer>|<audience>|<environment>|<action>|<request_id>|<dsar_ticket_ref>|<operator_subject>|<aal>|<amr_sorted_csv>|<issued_at_utc_sec>|<expires_at_utc_sec>|<jti>
```

### 2.4 Durable One-Time JTI Replay Protection (`R4-03`)
- Table `sba_internal.sba_operator_attestation_jtis` enforces `PRIMARY KEY (jti)`.
- `sba_internal.verify_operator_mfa_attestation_v2` validates:
  1. Non-empty, non-shared individual `operator_subject`.
  2. Matching `issuer`, `audience`, `environment` against `sba_operator_attestation_config`.
  3. `aal IN ('aal2', 'aal3')` and valid MFA `amr` method.
  4. `issued_at <= now() + 30s` (rejects future-dated assertions), `expires_at > now()`, `expires_at > issued_at`, and `(expires_at - issued_at) <= max_ttl_seconds`.
  5. Active, unrevoked, within-validity-window `key_id` in `sba_operator_attestation_keys`.
  6. Constant-time HMAC-SHA256 verification over the canonical UTC-second payload.
  7. Atomic `INSERT INTO sba_internal.sba_operator_attestation_jtis ... ON CONFLICT (jti) DO NOTHING`; zero rows inserted immediately fails closed with `42501: OPERATOR_ATTESTATION_REPLAYED`.
- Legacy R3 `verify_operator_mfa_attestation` (which accepted self-signed runner assertions) is explicitly dropped in MIG-05.

## 3. Server-Side User Reauthentication Proof (`R4-05`)

- **Table:** `sba_internal.sba_user_reauth_proofs` (inaccessible to `anon`/`authenticated`; stores `proof_hash = sha256(proof_token)`, `user_id`, `session_id`, `auth_time`, `expires_at`, `consumed_at`).
- **Issuance RPC (`public.sba_issue_reauth_proof(p_session_id text)`):**
  - Requires `auth.uid() IS NOT NULL` and denies `service_role`.
  - Resolves authoritative `auth_time` strictly server-side from verified JWT claims (`auth_time` / `iat` when valid) or `auth.users.last_sign_in_at` — **never** from a client-supplied timestamp.
  - Rejects stale sign-ins (`now() - auth_time > interval '5 minutes'`) or future timestamps with `42501: REAUTH_EXPIRED`.
  - Binds the proof to `(auth.uid(), session_id)` (checking JWT `session_id` claim when present so mismatched session IDs fail with `REAUTH_SESSION_MISMATCH`).
  - Generates a 32-byte cryptographically random hex `proofToken`, stores only its SHA-256 hash, and returns the single-use proof with a 5-minute TTL.
- **Consumption (`public.sba_create_deletion_request(p_idempotency_key, p_reason, p_reauth_proof_token, p_session_id)`):**
  - Requires a non-empty `p_reauth_proof_token`.
  - Atomically locks and consumes the matching unconsumed, unexpired proof bound to `(auth.uid(), session_id)` (`UPDATE ... SET consumed_at = now() WHERE proof_hash = ... AND user_id = auth.uid() AND consumed_at IS NULL AND expires_at > now()`).
  - Direct RPC bypasses without a proof, with an expired proof, with a replayed proof, with another user's proof, or with a mismatched session ID all fail closed (`42501`).

## 4. Edge Function Approver MFA Verification (`R4-12`)

- `supabase/functions/assessment-deletion-approve/index.ts` previously called `callerClient.auth.mfa.getAuthenticatorAssuranceLevel()` on a client created with `persistSession: false`, where no stored session exists.
- R4 replaces this with:
  1. Verifying the caller's Bearer JWT directly via `callerClient.auth.getUser(jwt)`.
  2. Decoding the verified JWT payload (`decodeVerifiedJwtPayload(jwt)`), rejecting `role === 'service_role'` with `403 SERVICE_ROLE_FORBIDDEN`.
  3. Reading `aal` from the verified JWT payload (or verified user `aal` claim) and rejecting anything other than `aal2`/`aal3` with `403 APPROVER_MFA_REQUIRED`.
  4. Checking `public.is_admin()` (which also checks `NOT public.sba_is_account_access_blocked(auth.uid())`) and delegating dual-control approval recording to `public.sba_record_deletion_approval`.

## 5. Full-Surface Account Access Block (`R4-06` – `R4-08`)

- **Trigger:** Immediately upon `sba_create_deletion_request` acceptance, a row is written to `public.sba_account_access_blocks` (`is_active = true`).
- **Database Enforcement (Already-Issued Valid Access JWTs):**
  - `AS RESTRICTIVE FOR ALL TO authenticated` policy `p_sba_restrictive_block_access` (`USING (NOT public.sba_is_account_access_blocked(auth.uid())) WITH CHECK (NOT public.sba_is_account_access_blocked(auth.uid()))`) attached across all 24 non-SBA public tables and all user-facing SBA public tables (29 tables total).
  - `public.is_admin()` updated to return `false` when `public.sba_is_account_access_blocked(auth.uid())` is true.
  - All 9 user-callable M2/M5/M6.1/M6.4 `SECURITY DEFINER` RPCs wrapped via `sba_internal.<fn>_r4_impl` so every call fails closed with `42501: ACCOUNT_DELETION_PENDING` when blocked.
- **Edge Function Enforcement:** `supabase/functions/entitlements/index.ts` detects `42501`/`ACCOUNT_DELETION_PENDING` from `get_my_entitlements` and returns `403 ACCOUNT_DELETION_PENDING` with `capabilities: []`.
- **Client & Session Revocation:** After `sba_create_deletion_request` succeeds, client calls `signOut({ scope: 'global' })`, clears local user data, and stores only the opaque signed-out receipt token. Server-side `auth.sessions` / `auth.refresh_tokens` revocation runs during operator identity deletion (and live Supabase Auth GoTrue verification remains an open local-Supabase runtime gate `R4-08`/`R4-10`).

## 6. Post-Completion Notification Outbox & Signed-Out Receipt Recovery (`R4-13`, `R4-14`)

- **Zero-PII Outbox (`public.sba_deletion_notifications`):** Stores only `(notification_id, request_id, dsar_ticket_ref, event_type, status, attempt_count, last_error, created_at, sent_at)` — zero email addresses, zero names, zero phone numbers. The external DSAR ticket system resolves the user's contact address from `dsar_ticket_ref` outside the purged QCoach database.
- **Strict Completion Gate (`sba_internal.enqueue_deletion_completion_notice`):** Fails closed with `42501: COMPLETION_NOTICE_BEFORE_COMPLETE` if `request.status <> 'completed'`. Idempotent via `UNIQUE (request_id, event_type)`.
- **Retryable Delivery Tracking (`sba_internal.record_notification_delivery_attempt`):** Transitions `queued -> failed_retryable -> sent` on retry; once `sent`, subsequent calls are idempotent no-ops returning `already_sent`.
- **Privacy-Preserving Signed-Out Status Check (`public.sba_check_deletion_receipt_status(p_receipt_token text)`):**
  - `sba_create_deletion_request` returns a 32-byte (64-hex) cryptographically random `receiptToken` (stored hashed as `receipt_token_hash = sha256(token)` on `sba_account_deletion_requests`).
  - Callable by `anon` or `authenticated` without requiring a revoked session.
  - Returns `{ found: true, status, submittedAt, completedAt, notificationStatus }` only on exact 64-hex SHA-256 match; for any unknown/malformed token returns uniform `{ found: false }` — never disclosing whether any email or user account exists.

## R5 Trust-Anchor & MIG-06 Addendum (2026-12-30)
- **Operator Attestation Trust Anchor (`R5-01`/`R5-02`):** See `implementation/R5_OPERATOR_ATTESTATION_TRUST_BOUNDARY.md`. An HMAC secret in a local script is NOT an acceptable production trust anchor; `tests/fixtures/fake_operator_attestation_issuer.mjs` is synthetic test infrastructure only, and live enterprise IdP/bastion integration remains **OPEN / NOT RUN**.
- **Strict JWT Reauth (`R5-05`/`R5-06`):** Forward migration MIG-06 (`20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql`) removes all `auth.users.last_sign_in_at` and caller-supplied `p_session_id` fallbacks; verified numeric JWT `auth_time` and non-empty JWT `session_id` are strictly mandatory.
- **Notification Delivery (`R5-09`/`R5-10`):** Outbox rows in `public.sba_deletion_notifications` are NOT delivered notifications; live DSAR email bridge integration remains **OPEN / NOT RUN**.
