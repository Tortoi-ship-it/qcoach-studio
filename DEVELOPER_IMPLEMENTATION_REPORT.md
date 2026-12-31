# QCoach Studio — W1.2-SBA-R8 Developer Implementation Report

**Date:** 31 December 2026  
**Task:** W1.2-SBA-R8 Consumer Deletion Remediation — Final Consolidated Correction (`R8-01`, `R8-02`, `R8-02m`, `R8-03`, `MIG-09` Post-Completion Identifier Pseudonymisation & Doc Cleanup)  
**Verified Baseline:** `Tortoi-ship-it/qcoach-studio` `main` HEAD `a61e89b7c42a9e63aeceddb6e9b07a6bc295c8a9` (confirmed unchanged; read-only GitHub access; zero commits/pushes; zero hosted Supabase operations)  
**Disposition:** Developer remediation return packaged — **pending independent Architect review and Product Owner publication**. **Wave 1 remains `NOT_READY`.**

---

## 1. Summary of R8 Remediation Items Addressed

### R8-01 — Fail-Closed Auth Identity Verification (`supabase/functions/account-delete/index.ts`)
- **Defect Closed:** Previously `deleteAndVerifyAuthIdentity()` only checked `checkRes.data.user.id` and ignored `checkRes.error`, allowing HTTP 500/503 service errors, empty `{ data: { user: null }, error: null }`, malformed responses, or mismatched IDs to be misclassified as proof of Auth deletion.
- **Fix Implemented:**
  - Added and exported `isDefinitiveAuthUserNotFoundError(err)`: returns `true` **only** on explicit HTTP `404` (`Number(err.status) === 404`) or (when status is absent) explicit `code === 'user_not_found'` / exact `'user not found'` message. Any non-404 status (500, 502, 503, 429, 400, 401, 403), even if the message contains `"not found"`, returns `false`.
  - Hardened and exported `deleteAndVerifyAuthIdentity(authAdmin, userId, logger, requestId)`:
    - On `deleteUser(userId)`: rejects malformed responses, non-404 errors (`AUTH_DELETE_USER_FAILED`), and exceptions (`AUTH_DELETE_USER_EXCEPTION`). If `deleteUser` reports definitive 404 (already absent), it still runs `getUserById(userId)`.
    - On `getUserById(userId)`: returns `{ ok: true }` **only** when `checkRes.error` satisfies `isDefinitiveAuthUserNotFoundError(checkRes.error)` and no user object is returned. Fails closed on: user still present (`AUTH_DELETE_VERIFICATION_FAILED`), mismatched user ID (`AUTH_VERIFY_USER_MISMATCH`), non-404 service error (`AUTH_VERIFY_SERVICE_ERROR`), network/timeout exception (`AUTH_VERIFY_EXCEPTION`), and null/empty/malformed responses (`AUTH_VERIFY_MALFORMED_RESPONSE`).
  - Preserved all existing security boundaries: live `auth.getUser(jwt)`, strict server-derived target identity (`400 FORBIDDEN_USER_ID_OVERRIDE`), `service_role` rejection (`403 SERVICE_ROLE_FORBIDDEN`), recent reauthentication without MFA requirement for ordinary users (`403 REAUTH_REQUIRED`), rate limiting (`429 RATE_LIMITED`), pending/reconcilable state (`503 DELETION_RECONCILIATION_REQUIRED`), and zero PII/secrets in logs.
  - Updated `supabase/functions/tests/account_delete_deno_test.ts` with all R8-01 fail-closed tests for native Deno execution in CI.

### R8-02 — Real Executable JS & PostgreSQL Acceptance Suites + R8-02m Browser Storage Audit
- **`tests/w1_2_sba_consumer_deletion.test.mjs`:** Replaced the 0-byte file with a real executable Node 18 `node --test` suite (**21/21 tests PASS**) that strips TypeScript annotations from the actual production `supabase/functions/account-delete/index.ts` and `supabase/functions/_shared/sba.ts` and executes them directly alongside `src/core/account-deletion.js`. Covers all 10 `R8-01` Auth verification cases (including handler-level `503 reconciliation_required` & no-PII/secret log verification), `DEL-01`–`DEL-15` (including `DEL-11b` verifying post-completion `mode: "reconcile"` replay when `userId` is scrubbed to `null`), and `R8-02m`.
- **`supabase/tests/w1_2_sba_consumer_self_service_deletion_tests.sql`:** Replaced the 0-byte file with a real executable PostgreSQL assertion suite (**124/124 SQL assertions PASS**, `ON_ERROR_STOP=1`, non-zero exit on any violation) seeding User A and User B across the full `MIG-08`/`MIG-09` user-linked table inventory and asserting all SQL invariants (User A deleted across all 21 tables including `profiles`, User B preserved across all seeded tables, session/refresh-token revocation & access block, FK-safe SBA deletion order with supersessions, community/governance `SET NULL` unlinking, idempotency & cross-user collision rejection, partial-failure reconciliation & receipt status check, 5/min `account_delete` rate limit, post-completion `user_id IS NULL` scrubbing + SHA-256 `user_id_hash` retention + full `row_to_json` prohibited-PII sweep across all 4 retained tables, `PUBLIC`/`anon`/`authenticated` privilege denial on all 4 consumer deletion RPCs, and RLS enabled on 16 protected tables).
- **R8-02m Browser Storage Inventory Audit:** Audited `QCoachDB_v7` (`index.html:9816–9957`), `qcoach_fw01_mic_calibration_profiles` (`src/core/mic-readiness-calibration.js:38–40, 517–549`), and `sw.js` Cache API (`sw.js:554–586`). Confirmed all three are browser/device-global with zero account-scoped PII and intentionally preserved them so guest and other-user data remain intact, while `purgeLocalAccountStorage(userId)` deletes strictly account-scoped `localStorage` keys (`qcoach_u_<uid>_*`, `qcoach_acct_<uid>_*`, `qcoach_guest_migration_v1_<uid>`, and matching `qcoach_cached_cloud_user_v1`). Updated `src/core/account-deletion.js` and `DELETION_DATA_INVENTORY_TRACEABILITY.md` with exact evidence.

### Final Correction — Post-Completion Retained Identifier Pseudonymisation (`MIG-09`, Forward-Only)
- **Defect Closed:** `public.sba_account_deletion_requests` and `public.sba_account_access_blocks` previously retained raw `user_id` UUIDs after deletion completion, contradicting privacy minimisation expectations.
- **Forward-Only Migration Implemented (`MIG-09`):** Created `supabase/migrations/20261231120000_w1_2_sba_post_completion_identifier_pseudonymisation.sql` (leaving published `MIG-01`–`MIG-08` untouched):
  - Adds SHA-256 `user_id_hash` and auto-populating `BEFORE INSERT OR UPDATE` triggers (`sba_internal.populate_deletion_user_id_hash()`) to `sba_account_deletion_requests` and `sba_account_access_blocks`.
  - Backfills `user_id_hash` for all existing records, upgrades `sba_account_access_blocks` to surrogate PK `block_id uuid` + `UNIQUE(user_id_hash)` + nullable `UNIQUE(user_id)`, and **scrubs raw `user_id = NULL` from all previously completed historical deletion requests and their corresponding access-block records** (preserving `user_id` for pending and `reconciliation_required` requests).
  - Enforces a tightened completed-state `CHECK` constraint (`sba_del_req_user_id_presence_check`): `status = 'completed'` MUST have `user_id IS NULL` and a valid 64-hex `user_id_hash`, while non-completed statuses (`identity_deletion_pending`, `reconciliation_required`, etc.) MUST retain `user_id IS NOT NULL` and a valid 64-hex `user_id_hash` (legacy `sba_internal.operator_delete_user_identity` is also updated to comply).
  - Added executable two-phase migration test (`supabase/tests/w1_2_sba_mig09_pre_seed.sql` + `supabase/tests/w1_2_sba_mig09_historical_scrub_assertions.sql`, wired as step `06e` in `scripts/run_w1_2_sba_local_qa.sh`): seeds completed (`H1`, `H2`), pending (`H3`), and `reconciliation_required` (`H4`) records on a fresh `MIG-01`–`MIG-08` database before `MIG-09`, applies `MIG-09`, and passes **51/51 explicit SQL assertions** proving historical scrub, pending preservation, 5 negative constraint violations, stale-JWT blocking, post-completion idempotency/collision rejection, and signed-out receipt verification.
  - Updates `public.sba_is_account_access_blocked(uuid)` to check both `user_id = p_user_id` (pending) and `user_id_hash = sha256(p_user_id)` (completed), preserving stale-JWT blocking after raw UUID scrubbing.
  - Updates `sba_internal.consumer_complete_self_deletion()` to scrub `user_id = NULL` in both tables on terminal completion, and updates `consumer_execute_self_deletion_purge()` / `consumer_mark_deletion_retryable()` to verify post-completion idempotency ownership via `user_id_hash`.
  - Updated `supabase/functions/account-delete/index.ts` so signed-out `mode: 'reconcile'` handles already-completed rows with `userId: null` cleanly (`200 OK { idempotentReplay: true }`).
- **Truthful Privacy Classification & Open Approval:** Retained operational/audit tables (`sba_account_deletion_requests`, `sba_account_access_blocks`, `sba_deletion_state_transitions`, `sba_privacy_purge_audit`) contain zero raw user UUIDs, zero emails, zero plaintext receipt tokens, and zero JWTs/secrets, are protected by RLS + `REVOKE ALL` from `PUBLIC`/`anon`/`authenticated`, and are documented truthfully as **minimised pseudonymised operational/audit records** (never falsely described as zero-PII). Exact retention duration and pseudonymisation sufficiency remain **OPEN** for Counsel/Privacy and Product Owner approval.

### R8-03 — QA Evidence Integrity & Six-Document Reconciliation
- Fixed the top-of-file contradiction in `README.md` and reconciled all six controlling documents together (`README.md`, `DEVELOPMENT_PLAN.md`, `ROADMAP.md`, `PROJECT_MANIFEST.md`, `SESSION_HANDOFF.md`, `OPEN_GATES_AND_DECISIONS.md`):
  - Baseline `main` verified at `a61e89b7c42a9e63aeceddb6e9b07a6bc295c8a9`.
  - `R5-02` (enterprise IdP/bastion) and `R5-10` (external DSAR email bridge) explicitly **RETIRED** as blockers for the normal consumer deletion path (historical records preserved).
  - Original R7 acceptance text in `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md` preserved verbatim with a dated R8 remediation note appended.
  - Genuine Counsel/Privacy retention/deletion/audit/analytics/backup approvals remain **OPEN**; external runtime gates remain **NOT RUN**; Wave 1 remains **NOT_READY**; R8 is marked **pending Architect review & PO publication** (never self-declared accepted or published).
- Corrected all remaining references that mislabelled the `18/18` local QA steps as test suites, clearly labelled earlier 30 Dec 2026 consumer-deletion sections as historical/superseded by this 31 Dec 2026 final correction, and updated document revision/date metadata consistently across all six controlling documents.
- Rewrote `DEVELOPER_QA_REPORT.md` so every test and assertion count reconciles 100% to non-empty raw logs under `implementation/logs/`.

---

## 2. Exact Verification Commands Executed

```bash
bash -n scripts/run_w1_2_sba_local_qa.sh scripts/run_w1_2_sba_external_runtime_ci.sh
node --test tests/w1_2_sba_consumer_deletion.test.mjs
bash scripts/run_w1_2_sba_local_qa.sh
```

See `DEVELOPER_QA_REPORT.md` for full per-suite counts, tool versions, exit codes, and `NOT RUN` external runtime gates.

---

## 3. Known Limitations & Remaining Open Blockers

1. **External Runtime Gates (`NOT RUN` in VM):** Real local Supabase/GoTrue/PostgREST/Edge HTTP integration, native `deno check` / `deno test`, PostgreSQL `17.12` parity, and live GitHub Actions workflow dispatch remain `NOT RUN` due to missing `docker`, `supabase` CLI, `deno`, and `postgresql-17` in the local VM.
2. **Open Policy & Operational Approvals:** Counsel/Privacy & Product Owner sign-off on post-completion pseudonymisation and retention periods (`sba_account_deletion_requests`, `sba_account_access_blocks`, `sba_deletion_state_transitions`, `sba_privacy_purge_audit`, `analytics_governance_audit_log`, `community_song_submissions`, backup expiry, statutory billing retention) and Security/Ops runbook approval remain **OPEN**.
3. **Publication & Hosted Operations:** GitHub publication requires Product Owner review/upload after Architect review; hosted Supabase migrations, Edge Function deployments, secret provisioning, and live data testing remain **NOT AUTHORISED / NOT PERFORMED**.
