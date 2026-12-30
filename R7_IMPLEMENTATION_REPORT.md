# QCoach Studio W1.2-SBA — R7 Final Engineering Closure Implementation Report

**Date:** 30 December 2026  
**Baseline Anchor (Read-Only):** `https://github.com/Tortoi-ship-it/qcoach-studio`, branch `main`, commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`  
**Closure Brief:** `QCoach_W1_2_SBA_Final_Engineering_Closure_Brief_R7_2026-12-30.zip`  
**Wave 1 Readiness:** `NOT_READY` (external runtime and external provider gates remain open)

## 1. Baseline Reconciliation

Reconciled the R6 return staging tree against the read-only `main` checkout (`bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`):
- Zero baseline drift on `main` (`git rev-parse HEAD` confirmed `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`).
- Zero unchanged repository files are included in this return ZIP (every file is either modified relative to `main` or newly added for W1.2-SBA).
- Reconciled all `supabase/migrations/` filenames against actual baseline files in `main` (`20261201094402` through `20261207120000`) plus W1.2-SBA migrations (`20261230120000` through `20261230120600`).

## 2. Five R6 Defects Closed in R7

1. **External-Runtime HTTP Matrix (`tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` — A1–A8):**
   - Added an **actually expired** GoTrue-signed JWT case (`A1:expired_jwt`) cloned from a real GoTrue `aal2` JWT with `exp = now - 60` signed using local `LOCAL_GOTRUE_JWT_SECRET` (never substituting a tampered signature).
   - Replaced broad `[401, 403]` acceptance across all 6 Edge Functions with exact per-function HTTP status assertions loaded from `tests/fixtures/access_surface_inventory.json` for `unauthenticated` (A2), `blocked` (A3), `service_role` (A4), and `active` (A5).
   - Fixed the `assessment-deletion-approve` test payload to send `approvalStatement` (matching the Edge Function contract) and asserted exact HTTP statuses across all 9 admin approval cases (`403`, `403`, `403`, `403`, `401`, `401`, `200`, `409`, `200`) (A6).
   - Added strict real GoTrue JWT claim provenance assertions (`sub`, `aal`, `auth_time`/`amr`, `session_id`, `iss`, `exp`) (A7) and redacted JSON evidence output (`caseId`, `function`, `expectedStatus`, `actualStatus`, `classification`, `pass`, zero secrets/tokens/PII) (A8).
2. **PostgreSQL Catalog Audit (`supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql` — Section B):**
   - Added explicit `pg_class JOIN pg_namespace` verification asserting relation existence (`relkind IN ('r','p')`) and `pg_class.relrowsecurity = true` for every one of the 29 `protectedTables` and `sba_account_deletion_requests`, failing with exact table name and condition on any mismatch.
   - Retained exact-count `pg_policies` verification (`count = 1`, `RESTRICTIVE`, `p_sba_restrictive_block_access`), 7 operational SBA table grant checks, 9 wrapped `SECURITY DEFINER` RPC checks, `public.is_admin()`, documented safe receipt-status exception `public.sba_check_deletion_receipt_status(text)`, zero uninventoried public tables, and zero `storage.buckets` check.
3. **Inventory Traceability (`tests/fixtures/access_surface_inventory.json` + `tests/w1_2_sba_inventory_traceability.test.mjs` — Section C):**
   - Replaced all nonexistent migration references with actual baseline and W1.2-SBA migration paths, including `20261230120100_w1_2_sba_rls_grants_and_rpcs.sql` and `20261230120600_w1_2_sba_r7_catalog_rls_closure.sql`.
   - Added exact numeric status contracts (`expectedUnauthStatus`, `expectedBlockedStatus`, `expectedServiceRoleStatus`, `expectedActiveUserStatus`, `expectedActiveUserClassification`, `statusContractNote`) for all 6 Edge Functions, explicitly documenting why `assessment-maintenance` returns `401` for user JWTs and `assessment-deletion-approve` returns `403` for `service_role` and `aal1` users.
   - Added `tests/w1_2_sba_inventory_traceability.test.mjs` to validate that every `verifiedAgainst` path exists, all surface counts and Edge status contracts are complete, and append-only migration governance holds.
4. **Append-Only Migration Governance (`supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql` — Section D):**
   - Restored `supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql` (`MIG-06`) byte-for-byte to its issued R5 version.
   - Created new forward-only migration `supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql` (`MIG-07`) delivering idempotent `ENABLE ROW LEVEL SECURITY`, defensive write revokes, and `RESTRICTIVE` policy `p_sba_restrictive_block_access` on `assessment_task_catalog` and `assessment_evidence_supersessions`.
   - Updated `implementation/W1_2_SBA_PRIVACY_AND_ROLLBACK_RUNBOOK.md`, `docs/w1_2_sba/D11_ROLLOUT_MIGRATION_AND_ROLLBACK.md`, and `implementation/R4_ACCESS_SURFACE_INVENTORY.md` with the forward-fix-only security recovery policy (never drop security controls as a rollback convenience).
5. **Local QA & Reproducible External-Runtime Runners (Section E):**
   - Executed `bash scripts/run_w1_2_sba_local_qa.sh`: **`PASS=16, FAIL=0, EXTERNAL_GATES_NOT_RUN=10`** on `node v18.20.4`, `PostgreSQL 15.20`, `/usr/bin/chromium`, `python3 3.11.2`.
   - Updated `.github/workflows/w1_2_sba_external_runtime_matrix.yml` and `scripts/run_w1_2_sba_external_runtime_ci.sh` to run `tests/w1_2_sba_inventory_traceability.test.mjs`, `deno check` across all 6 Edge Functions, and pass `LOCAL_GOTRUE_JWT_SECRET="$JWT_SECRET"` for A1 expired-JWT proof when run in a Docker/Supabase/Deno environment.

## 3. Security & Scope Regression Verification (Section F)

All approved W1.2-SBA invariants remain intact and verified:
- Zero raw audio upload or retention (`02_client_and_deletion_unit.log`, `03_edge_functions_node_harness.log`).
- Zero retroactive guest-evidence transfer after login; only authenticated-at-completion assessments become durable evidence (`02_client_and_deletion_unit.log`, `10_repo_regression_qcoach_core_001.log`, `11_repo_regression_w1_2_r11_browser.log`).
- Zero offline evidence queue (`02_client_and_deletion_unit.log`).
- Phase 1 remains `server_attested`, score origin `client_calculated`, never `server_verified` (`05a_pg15_sba_security_and_logic.log`).
- Session TTL remains 15 minutes; minimum duration 3000 ms remains a weak abuse signal only; UTC calendar date bucketing (`DEC-SBA-02 Option B`) and approved rate limits remain unchanged (`05a_pg15_sba_security_and_logic.log`, `03_edge_functions_node_harness.log`).
- Admin-only, atomic, one-time, cycle-free supersession (`05a_pg15_sba_security_and_logic.log`).
- `DEC-SBA-11A` operator-mediated asynchronous deletion, attributable dual approval, controlled `sba_privacy_runner -> SET LOCAL ROLE sba_privacy_ops -> sba_internal.*` purge chain, and zero public/`service_role` purge path (`05b_pg15_sba_wrappers_and_privileges.log`, `06_pg15_r4_security_and_access_tests.log`, `07_local_pg_and_idp_issuer_harness.log`).
- No progression gates or capstones activated; external provider gates (`R5-02`, `R5-10`) remain `OPEN / NOT RUN`.


## 6. Architect disposition (30 December 2026)

The Architect reviewed the R7 return and **accepted the implementation for Product Owner publication**. The five R6 engineering findings are closed. This does not change the developer's test provenance: 16/16 local QA is developer-reported evidence; the Architect independently reran the two core Node suites (14/14) and external-runtime test syntax only. Real local Supabase/GoTrue/PostgREST/Edge HTTP, native Deno, PostgreSQL 17.12 parity and disposable CI execution remain NOT RUN. R5-02 and R5-10 remain OPEN external provider dependencies. Wave 1 remains NOT_READY. See `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`.
