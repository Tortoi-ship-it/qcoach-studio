> **HISTORICAL / SUPERSEDED — R4**
>
> Retained as historical evidence only; not the current operating procedure for normal consumer deletion. The operator-mediated dual-approval, enterprise IdP/bastion and external DSAR-bridge flow is retired from the normal consumer self-service path. Destructive rollback instructions must not be used. Use `implementation/W1_2_SBA_PRIVACY_AND_ROLLBACK_RUNBOOK_R8.md`. Security controls must not be dropped as rollback convenience; recover through reviewed forward-fix migrations. Specialist approvals remain open and hosted operations remain unauthorised.

---

# QCoach Studio W1.2-SBA — Privacy Purge, Operator Attestation & Rollback Runbook (R4)

- **Document Role:** Developer R4 Operational Runbook (pending independent Architect review)
- **Decision Lock:** `DEC-SBA-11 Option A` (strictly private operator-executed purge via `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops -> sba_internal.*`; zero Option B privileged background worker).

## 1. End-to-End Deletion & Privacy Purge Procedure (Option A)

1. **User Request & Immediate Access Block (`public.sba_issue_reauth_proof` -> `public.sba_create_deletion_request`):**
   - Authenticated user completes recent provider re-authentication (`<= 5 minutes`).
   - Client calls `public.sba_issue_reauth_proof(p_session_id)` to obtain a server-verified, single-use proof token bound to `(user_id, session_id)`.
   - Client calls `public.sba_create_deletion_request(p_idempotency_key, p_reason, p_reauth_proof_token, p_session_id)`.
   - Server consumes the proof, records `sba_account_deletion_requests` (`status = 'awaiting_approvals'`), activates `sba_account_access_blocks`, and returns an opaque 64-hex `receiptToken`.
   - Client persists the opaque receipt token locally, triggers `signOut({ scope: 'global' })`, and displays `"Deletion processing"` (never `"complete"`).
   - Existing valid access JWTs are immediately denied across all 29 protected tables (restrictive RLS), all 9 wrapped `SECURITY DEFINER` RPCs, `is_admin()`, and the `entitlements` Edge Function (`403 ACCOUNT_DELETION_PENDING`).

2. **Dual-Control Admin Approval (`supabase/functions/assessment-deletion-approve`):**
   - Two distinct active admin approvers authenticate with `aal2`/`aal3` MFA and call `assessment-deletion-approve` with the matching `requestId` and `dsarTicketRef`.
   - Edge Function verifies the caller's JWT via `callerClient.auth.getUser(jwt)`, rejects `service_role`, enforces `aal2`/`aal3` from the verified JWT payload, enforces `public.is_admin()`, and calls `public.sba_record_deletion_approval`.
   - Upon second distinct approval, request transitions to `approved_for_purge`.

3. **Trusted IdP/Bastion Operator MFA Attestation Issuance (`scripts/operator_attestation_provider_client.mjs (and test-only tests/fixtures/fake_operator_attestation_issuer.mjs)` / Enterprise Bastion):**
   - **Critical Separation of Duty:** The operator runner (`scripts/operator_sba_deletion_runner.mjs`) MUST NEVER hold or receive any signing key or HMAC secret.
   - An individual operator (non-shared identity) authenticates with `aal2`/`aal3` MFA on the trusted IdP/bastion service, which mints a short-lived (`<= 300s`), single-use (`jti`) signed attestation bound to `(key_id, issuer, audience, environment, action, request_id, dsar_ticket_ref, operator_subject, aal, amr, issued_at_utc_sec, expires_at_utc_sec, jti)`.

4. **Private Purge & Identity Deletion Execution (`scripts/operator_sba_deletion_runner.mjs`):**
   - Operator invokes the secret-free runner with the pre-issued opaque attestation.
   - Runner connects strictly as `sba_privacy_runner`, executes `SET LOCAL ROLE sba_privacy_ops`, and calls:
     1. `sba_internal.operator_execute_deletion_purge(...)` — validates attestation v2 (including one-time JTI insert), purges user data, writes verified `sba_privacy_purge_audit`.
     2. `sba_internal.operator_delete_user_identity(...)` — requires a fresh separate attestation (new `jti`), verifies completed purge audit, deletes `public.profiles` and `auth.users` (revoking `auth.sessions`/`auth.refresh_tokens`), and marks request `completed` (or `partial_identity_cleanup_required` on partial failure for idempotent retry).

5. **Post-Completion Notification & Signed-Out Receipt Check:**
   - Only after `status = 'completed'`, operator/workflow calls `sba_internal.enqueue_deletion_completion_notice(p_request_id)`. Any call before `completed` fails closed (`42501: COMPLETION_NOTICE_BEFORE_COMPLETE`).
   - Zero-PII row in `public.sba_deletion_notifications` (`request_id`, `dsar_ticket_ref`) is consumed by the external DSAR email bridge, which calls `sba_internal.record_notification_delivery_attempt(...)` on delivery/retry.
   - Signed-out user may check progress at any time via `public.sba_check_deletion_receipt_status(p_receipt_token)` using their local 64-hex receipt token.

## 2. Key Rotation & Emergency Revocation

- **Rotation:** Insert a new `active` row into `sba_internal.sba_operator_attestation_keys` with a new `key_id` and `vault_secret_ref`, switch the trusted IdP/bastion issuer to sign with the new `key_id`, then mark the prior `key_id` as `revoked`.
- **Emergency Revocation:** `UPDATE sba_internal.sba_operator_attestation_keys SET key_status = 'revoked', revoked_at = now() WHERE key_id = '<compromised_key_id>';` — takes effect immediately; all assertions signed with that key fail closed (`OPERATOR_ATTESTATION_KEY_REVOKED`).

## 3. Rollback Procedure

- Execute `supabase/migrations/20261230120200_w1_2_sba_rollback_plan.sql` in a controlled maintenance window to cleanly unwind MIG-05 (`p_sba_restrictive_block_access` policies, 9 wrapped RPCs restored to original bodies, `sba_deletion_notifications`, `sba_user_reauth_proofs`, `sba_operator_attestation_*` tables) and MIG-04..MIG-01 objects in reverse dependency order.
- Re-run regression suites after rollback and preserve `sba_privacy_purge_audit` per statutory retention requirements before any table drop.
## W1.2-SBA R6 Closure Status (Developer Claim — Pending Independent Architect Review)

- **Package:** `QCoach_W1_2_SBA_Implementation_Return_R6_2026-12-30.zip` (read-only baseline `Tortoi-ship-it/qcoach-studio` `main` `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`).
- **Authority Distinction:** All R6 closure artifacts and local QA results are **developer implementation claims**; independent Architect review and acceptance remain **PENDING**.
- **R6 Closure Deliverables Implemented:**
  - Machine-readable access-surface fixture (`tests/fixtures/access_surface_inventory.json`) and live PostgreSQL catalog audit (`supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql`), which caught and closed a real MIG-05 gap by adding `RESTRICTIVE` policy `p_sba_restrictive_block_access` to `assessment_task_catalog` and `assessment_evidence_supersessions` in MIG-06 (`R6-10` PASS on PG 15.20).
  - Expanded `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` to exercise all 29 protected tables, all 9 wrapped RPCs, all 6 Edge Functions, and real GoTrue TOTP MFA (`aal1 -> aal2` via RFC 6238 TOTP) + full 8-case admin approval Edge HTTP matrix (`R6-01`–`R6-06`).
  - Pinned disposable CI workflow (`.github/workflows/w1_2_sba_external_runtime_matrix.yml`: Supabase CLI `2.22.6`, Deno `v2.1.4`, Node `18.20.4`, zero hosted refs/secrets verified by static scan `R6-12`, `if: always()` artifact upload & `supabase stop --no-backup`) plus clean-start local runner `scripts/run_w1_2_sba_external_runtime_ci.sh`.
- **Local QA (`15 PASS / 0 FAIL / 10 EXTERNAL GATES NOT RUN`):** Executed on Node `v18.20.4`, PostgreSQL `15.20`, and headless Chromium (controlled fake Supabase client).
- **Open External Runtime & Provider Gates (`NOT RUN` in VM):** `R6-01`–`R6-08` (real GoTrue/PostgREST/MFA/Deno Edge HTTP — `docker`, `supabase` CLI, and `deno` absent), `R6-09` (PostgreSQL `17.12` parity — `postgresql-17` absent), `R6-11` execution (read-only GitHub + no local Docker), plus external provider dependencies `R5-02` (enterprise IdP/bastion) and `R5-10` (live DSAR email bridge).
- **Developer Self-QC Declaration:** `NOT READY — one or more Critical criteria failed or remain untested` (see `implementation/R6_DEVELOPER_SELF_QC_REPORT.md` and `implementation/R6_REQUIREMENT_TRACEABILITY_MATRIX.md`).
- **Launch Gate:** `Wave 1 = NOT_READY`. Zero GitHub writes and zero hosted Supabase mutations performed.

## R7 Append-Only Migration Governance & Forward-Fix Recovery Policy (`MIG-07`)

- **New Forward-Only Migration:** `supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql` (`MIG-07`) applies `ENABLE ROW LEVEL SECURITY`, explicit write revokes (`INSERT, UPDATE, DELETE` from `anon, authenticated`), and the `RESTRICTIVE` account-block policy `p_sba_restrictive_block_access` to `public.assessment_task_catalog` and `public.assessment_evidence_supersessions`.
- **Previously Issued Migrations Unchanged:** `20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql` (`MIG-06`) and all earlier migrations remain byte-for-byte unchanged in the append-only migration stream.
- **No Destructive Security Rollback:** Recovery from any issue in `MIG-07` or any other W1.2-SBA security migration MUST be performed via a reviewed forward-fix migration. **Security controls (`relrowsecurity = true` and `p_sba_restrictive_block_access` RESTRICTIVE policies) must NEVER be dropped as a rollback convenience in an active environment.**


## R8 Privacy and Retention Addendum — 31 December 2026

MIG-09 scrubs raw identifiers from completed deletion records and corresponding completed access-block records after pseudonym backfill. Pending and reconciliation-required records retain identifiers only while required for safe completion and access blocking. SHA-256 pseudonyms are not anonymous data. Counsel/Privacy must still approve retention duration, pseudonymisation treatment and user-facing disclosures. Do not infer approval from R8 implementation acceptance.
