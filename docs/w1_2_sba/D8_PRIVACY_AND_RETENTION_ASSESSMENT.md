# D8 — Privacy and Retention Assessment (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R4 `D8_PRIVACY_AND_RETENTION_ASSESSMENT.md` (updated for `R5-03` reproducible `sba_privacy_runner` login & role-switch proof)

## 1. Hard Privacy Invariants (Zero Raw Audio)

- **Zero Raw Audio Collection, Upload, or Retention:** All Web Audio DSP runs locally in the browser. PostgreSQL enforces `CHECK (raw_audio_retained = false AND raw_audio_uploaded = false)` on `public.assessment_evidence_ledger`.
- **Bounded Scalar Metrics Allowlist:** `metricsSummary` is restricted in both JSON Schema and PostgreSQL (`R4-07`) to 6 bounded numeric scalars (`pitchAccuracyPct`, `rhythmAccuracyPct`, `chordMatchPct`, `onsetCount`, `validWindowCount`, `snrDb`). Total attempt payload is capped at `8,192` bytes at Edge ingress.
- **Log Hygiene (`NON-05`):** Structured logs never include raw `challengeNonce`, JWTs, `Authorization` headers, raw audio, or full request bodies.

## 2. Privacy Purge RLS Design & Concrete Operator Role Chain (`R4-01`, `R4-09`, `PUR-R4-01..05`)

1. **RLS-Compliant Purge Without `BYPASSRLS` (`R4-01`):**
   - `sba_purge_owner` (`NOLOGIN NOINHERIT NOBYPASSRLS`) owns `sba_internal.privacy_purge_user_data` and `public.sba_privacy_purge_audit`.
   - Because table grants do not bypass RLS, `02_PROPOSED_sba_rls_grants_and_rpcs.sql` defines **10 explicit least-privilege role-targeted `SELECT` and `DELETE` RLS policies for `sba_purge_owner`** on the 5 user-data tables (`assessment_mastery_projections`, `assessment_evidence_supersessions`, `assessment_evidence_ledger`, `assessment_sessions`, `sba_rate_limit_buckets`).
   - Verified live on disposable local PostgreSQL 15.20 (`PUR-R4-01`..`PUR-R4-05`): purge succeeds cleanly under RLS with zero `BYPASSRLS`, while `authenticated`, `service_role`, and `anon` are all denied.
2. **Concrete Role Membership & Assume-Role Chain (`R4-09`, `PUR-R4-05`):**
   - `sba_privacy_ops` (`NOLOGIN NOINHERIT NOBYPASSRLS`) is the capability role granted `EXECUTE` on `sba_internal.privacy_purge_user_data(uuid, text)` and `SELECT` on `public.sba_privacy_purge_audit`.
   - `sba_privacy_runner` (`LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`) is the dedicated least-privilege login principal granted `GRANT sba_privacy_ops TO sba_privacy_runner;`.
   - Because `sba_privacy_runner` is `NOINHERIT`, it holds **zero** purge capability by default upon connection; the controlled privacy ops runner MUST open an explicit transaction and execute:
     ```sql
     BEGIN;
     SET LOCAL ROLE sba_privacy_ops;
     SELECT sba_internal.privacy_purge_user_data(:target_user_id, :operator_ticket_ref);
     COMMIT;
     ```
   - `public.sba_privacy_purge_audit` captures `database_session_role = 'sba_privacy_runner'` (`session_user`), `database_effective_role = 'sba_purge_owner'` (`current_user`), and `operator_ticket_ref` (`^[A-Z]{2,8}-[0-9]{1,8}$`).
3. **Operational Controls Required Before Production (`R4-09`):**
   - **Authentication & Approval:** Runner execution requires MFA-authenticated operator login plus two-person approval on the DSAR/privacy ticket (`operator_ticket_ref`) in the external ticketing system.
   - **Credential Custody & Short-Lived Secrets:** `sba_privacy_runner` credentials are stored exclusively in managed Secrets Manager / Vault (never in client code, GitHub, or standard Edge Function env vars) with short-lived credential issuance or strict automated rotation (TTL `<= 15 min` for ephemeral sessions or per-run rotation).
   - **Revocation:** Immediate kill-switch via `REVOKE sba_privacy_ops FROM sba_privacy_runner; ALTER ROLE sba_privacy_runner NOLOGIN;` and Vault secret revocation.
   - **Hosted Supabase `E0-T1` Contingency:** If hosted Supabase restricts creating custom `LOGIN` roles (`sba_privacy_runner`) or `SET LOCAL ROLE` chains, **production purge implementation remains `BLOCKED`** pending Security/Ops approval of a hosted-compatible isolated database connection/role alternative. `service_role` and `authenticated` MUST NEVER be granted purge execute rights.
4. **No Caller-Settable GUC Bypass (`PUR-R4-04`):** `sba_internal.prevent_immutable_table_mutation` checks `current_user = 'sba_purge_owner'` exclusively and ignores `app.sba_allow_purge` and all other session GUCs.
5. **Account Deletion Sequence (`STATE-03`, `DEC-SBA-10`):** Fix `src/core/account-deletion.js:75` (`QCoach.supabaseAuth` -> `QCoach.auth`), execute `sba_internal.privacy_purge_user_data` as `sba_privacy_runner` (`SET LOCAL ROLE sba_privacy_ops`), and only after commit delete `public.profiles` and `auth.users` (otherwise blocked by `ON DELETE RESTRICT`).

## 3. Pseudonymisation Classification of `target_user_id_sha256` (`PUR-03`)

- `public.sba_privacy_purge_audit.target_user_id_sha256` is **pseudonymised deterministic identifier data**, **NOT** automatically anonymous data.
- Before implementation approval (`DEC-SBA-07`), Counsel/Privacy and Security/Ops must decide between unsalted `SHA-256(uuid)` with strict RBAC + bounded audit retention vs. **keyed `HMAC-SHA256(kms_audit_pepper, uuid)`** stored in an external KMS/Vault.

## 4. Data Lifecycle & Retention Matrix (`DEC-SBA-07`, `DEC-SBA-08` — OPEN)

All retention TTLs, backup-deletion schedules, and purge runbooks remain **PROPOSALS — OPEN PENDING COUNSEL/PRIVACY AND SECURITY/OPS APPROVAL**:
- **Evidence Ledger / Supersessions / Projections:** Hard-deleted via `sba_internal.privacy_purge_user_data`; active vs. 24/36-month inactivity TTL pending `DEC-SBA-07`.
- **Expired Unconsumed Sessions:** Cleaned via `sba_internal.cleanup_expired_sessions` after approved grace period (proposed 24h; `DEC-SBA-08`). Consumed sessions retained while ledger rows exist (`ON DELETE RESTRICT`).
- **Rate-Limit Buckets:** Cleaned via `sba_internal.cleanup_rate_limit_buckets` with hard `>= 1 hour` floor protecting the active UTC minute bucket.
- **Privacy Purge Audit:** Immutable; retention schedule and keyed `HMAC-SHA256` decision pending `DEC-SBA-07`.
- **Supabase Backups (PITR / Snapshots):** Ages out per Supabase backup retention window; alignment pending Counsel/Privacy & Security/Ops (`DEC-SBA-07`).

## Privacy Runner Verification Runbook (test IDs `PUR-R5-01..04` retained for traceability)

- **Executable Proof Script:** `tests/privacy/privacy_runner_role_chain.sh` (invoked automatically by `scripts/run_all_local_qa.sh`).
- **Credential Hygiene:** Zero hardcoded passwords. Uses local Unix socket authentication in disposable testing and supports external secret injection (`PGPASSWORD` / short-lived IAM/vault credentials) in hosted staging/production.
- **Verified Assertions:**
  1. `PUR-R5-01`: Direct connection as `PGUSER=sba_privacy_runner` authenticates cleanly (`session_user = 'sba_privacy_runner'`).
  2. `PUR-R5-02`: `NOINHERIT` blocks direct purge before `SET LOCAL ROLE sba_privacy_ops`; explicit `BEGIN; SET LOCAL ROLE sba_privacy_ops; SELECT sba_internal.privacy_purge_user_data(...); COMMIT;` succeeds and resets `current_user` back to `sba_privacy_runner` on `COMMIT`.
  3. `PUR-R5-03`: `public.sba_privacy_purge_audit` records `database_session_role = 'sba_privacy_runner'`, `database_effective_role = 'sba_purge_owner'`, and exact `operator_ticket_ref`, with 0 remaining rows across all 4 user-scoped tables.
  4. `PUR-R5-04`: `anon`, `authenticated`, and `service_role` are denied execution, and `public` contains 0 purge wrappers.

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
