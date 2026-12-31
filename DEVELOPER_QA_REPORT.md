# QCoach Studio — W1.2-SBA-R8 Developer QA Report (Final Consolidated Correction)

**Date:** 31 December 2026  
**Remediation Scope:** W1.2-SBA-R8 Consumer Deletion Remediation — Final Consolidated Correction (`R8-01`, `R8-02`, `R8-02m`, `R8-03`, `MIG-09` Post-Completion Identifier Pseudonymisation & Doc Cleanup)  
**Verified Baseline:** `Tortoi-ship-it/qcoach-studio` `main` HEAD `a61e89b7c42a9e63aeceddb6e9b07a6bc295c8a9` (unchanged throughout work)  
**Review Status:** Developer-executed local QA only — **pending independent Architect review and Product Owner publication**. External runtime gates remain **NOT RUN**. Wave 1 remains **NOT_READY**.

---

## 1. Execution Environment & Tool Versions

- **Node.js:** `v18.20.4`
- **PostgreSQL (ephemeral non-root local cluster):** `15.20` (`/usr/lib/postgresql/15/bin`)
- **Browser:** `/usr/bin/chromium` (headless)
- **Python:** `3.11.2`
- **Absent in VM (External Gates = `NOT RUN`):** `docker`, `supabase` CLI, `deno`, `postgresql-17`, GitHub Actions runner

---

## 2. Exact Commands Executed & Exit Codes

| Command | Exit Code | Raw Log / Evidence |
|---|---:|---|
| `bash -n scripts/run_w1_2_sba_local_qa.sh scripts/run_w1_2_sba_external_runtime_ci.sh` | `0` | Syntax OK (2 shell scripts) |
| `node --test tests/w1_2_sba_consumer_deletion.test.mjs` | `0` | `21/21` tests PASS (`implementation/logs/02b_consumer_deletion_acceptance_matrix.log`) |
| `bash scripts/run_w1_2_sba_local_qa.sh` (includes `MIG-01`..`MIG-09`, `06d` consumer SQL suite, and `06e` pre-`MIG-09` historical scrub migration test) | `0` | `19/19` local QA steps PASS (`implementation/logs/01_*.log` .. `11_*.log`, including `06e`); `8` external gates logged `NOT RUN` (`12_external_runtime_gates_not_run.log`) |

---

## 3. Separate Executed Totals (100% Reconciled to Raw Logs — Zero Empty Files or Zero-Test Passes)

### 3A. Executed Node.js Test Suites (`node --test` TAP & Node Harnesses)

| Suite / Log File | Test Runner | Executed Tests | Pass | Fail | Log Size | Notes |
|---|---|---:|---:|---:|---:|---|
| `02_client_and_deletion_unit.log` (`tests/w1_2_sba_client_and_deletion.test.js`) | `node --test` | 9 | 9 | 0 | 2,431 B | Client SBA & deletion unit suite |
| `02b_consumer_deletion_acceptance_matrix.log` (`tests/w1_2_sba_consumer_deletion.test.mjs`) | `node --test` | **21** | **21** | **0** | 6,254 B | **R8-01** (10 direct behavioral tests executing real `account-delete/index.ts`), **DEL-01..DEL-15** (including `DEL-11b` post-completion `mode: "reconcile"` replay with `userId: null`), and **R8-02m** storage audit |
| `03_edge_functions_node_harness.log` (`tests/w1_2_sba_edge_functions.test.mjs`) | `node --test` | 6 | 6 | 0 | 1,627 B | Edge function contract & SQLSTATE mapping |
| `03b_inventory_traceability_and_path_audit.log` (`tests/w1_2_sba_inventory_traceability.test.mjs`) | `node --test` | 3 | 3 | 0 | 805 B | 29-table / 7-SBA-table / 9-RPC / 7-Edge inventory & `MIG-07`/`MIG-08`/`MIG-09` append-only governance audit |
| `10_repo_regression_qcoach_core_001.log` (`tests/qcoach_core_001_phase1_and_deletion.test.js`) | `node --test` | 7 | 7 | 0 | 1,931 B | Existing repo core deletion regression suite |
| `11_repo_regression_w1_2_r11_browser.log` (`tests/w1_2_r11_browser_origin_and_persistence.test.js`) | `node --test` + Chromium | 4 | 4 | 0 | 1,617 B | Existing repo R11 Chromium browser regression |
| **Subtotal (`node --test` TAP suites)** | — | **50** | **50** | **0** | — | Zero empty suites; zero 0-test passes |
| `07_local_pg_and_idp_issuer_harness_historical.log` | Node script + PG 15.20 | 1 harness | 1 | 0 | 578 B | Historical IdP/PG15 regression harness |
| `07b_pg15_notification_bridge_historical.log` | Node script + PG 15.20 | 1 harness | 1 | 0 | 191 B | Historical DSAR outbox regression harness |

### 3B. Real Headless Chromium Browser Tests

| Suite / Log File | Executed | Pass | Fail | Log Size | Scope |
|---|---|---:|---:|---:|---|
| `08_chromium_browser_deletion_ui.log` (`tests/w1_2_sba_browser_deletion_ui.test.mjs`) | 1 end-to-end UI suite | 1 | 0 | 357 B | Real Chromium: bootstrap, cancel path, Settings consumer deletion -> `/functions/v1/account-delete` (no `userId`), global sign-out, `localStorage` isolation (guest + User B preserved), truthful receipt status |
| `11_repo_regression_w1_2_r11_browser.log` (`tests/w1_2_r11_browser_origin_and_persistence.test.js`) | 4 browser tests (also counted in 3A) | 4 | 0 | 1,617 B | Existing R11 browser origin & persistence regression |

### 3C. Local PostgreSQL `15.20` SQL Suites (`psql -v ON_ERROR_STOP=1`)

| Suite / Log File | PG Version | Status | Explicit Assertions / PASS Notices | Log Size |
|---|---|---|---|---:|
| `04_pg15_full_schema_bootstrap.log` | `15.20` | PASS (exit 0) | Full QCoach baseline (`schema.sql`, M0–M6.4) + forward-only `MIG-01`..`MIG-09` applied cleanly | 46,279 B |
| `05a_pg15_sba_security_and_logic.log` | `15.20` | PASS (exit 0) | 21 `PASS` notices | 4,045 B |
| `05b_pg15_sba_wrappers_and_privileges.log` | `15.20` | PASS (exit 0) | 6 `PASS` notices | 1,311 B |
| `06_pg15_r4_security_and_access_tests.log` | `15.20` | PASS (exit 0) | 6 `PASS` notices | 1,224 B |
| `06b_pg15_r5_reauth_and_notification_tests.log` | `15.20` | PASS (exit 0) | 1 `PASS` notice | 221 B |
| `06c_pg15_r6_catalog_inventory_audit.log` | `15.20` | PASS (exit 0) | 1 `PASS` notice (29 protected tables, `relrowsecurity = true`) | 387 B |
| `06d_pg15_consumer_self_service_deletion_tests.log` (`supabase/tests/w1_2_sba_consumer_self_service_deletion_tests.sql`) | `15.20` | **PASS (exit 0)** | **124 explicit SQL assertions, 0 failures** (10 invariant `PASS` notices + explicit summary line across User A deletion of 21 tables, User B preservation, session/token revocation & access block, FK-safe SBA order, community/governance unlinking, idempotency & post-completion cross-user collision rejection, partial-failure reconciliation, 5/min rate limit, `MIG-09` post-completion `user_id IS NULL` + SHA-256 `user_id_hash` retention + stale-JWT block persistence + full `row_to_json` prohibited-PII sweep across all 4 retained tables, `PUBLIC`/`anon`/`authenticated` privilege denial, and RLS enabled on 16 tables) | 2,673 B |
| `06e_pg15_mig09_historical_scrub_migration_test.log` (`w1_2_sba_mig09_pre_seed.sql` -> `MIG-09` -> `w1_2_sba_mig09_historical_scrub_assertions.sql`) | `15.20` | **PASS (exit 0)** | **51 explicit SQL assertions, 0 failures** on a fresh pre-`MIG-09` (`MIG-01`..`MIG-08`) database: verifies pre-existing completed requests (`H1`, `H2`) and access blocks are scrubbed to `user_id IS NULL` with valid SHA-256 `user_id_hash`, pending (`H3`) and `reconciliation_required` (`H4`) identifiers are preserved, tightened `CHECK` constraint rejects all 5 negative cases, and stale-JWT blocking, post-completion idempotency/cross-user `42501` rejection, signed-out receipt check, and zero raw `H1`/`H2` UUID sweep all pass | 37,668 B |

### 3D. Static, Syntax & Governance Checks

| Check / Log File | Result | Scope |
|---|---|---|
| `01_js_syntax.log` (`node --check`) | PASS (17/17 files) | All W1.2-SBA JS/MJS source, script, and test files (1,252 B log) |
| `bash -n scripts/run_w1_2_sba_local_qa.sh scripts/run_w1_2_sba_external_runtime_ci.sh` | PASS (2/2 scripts) | Shell syntax validation (exit 0) |
| `09_stale_secret_inventory_and_workflow_scan.log` | PASS | 0 stale markers, 0 secrets, synthetic negative fixture verified, 29 tables / 7 SBA tables / 9 RPCs / 7 Edge Functions, pinned local-only CI workflow verified (403 B log) |

---

## 4. External Runtime Gates Remaining `NOT RUN` (`implementation/logs/12_external_runtime_gates_not_run.log`, 2,287 B)

The following **8 external runtime gates** were **NOT RUN** in this VM and are **NOT** counted as passing:

1. **R6-01 / R6-02:** All 29 protected tables tested via live GoTrue JWT before/after access block (`supabase` CLI + `docker` absent).
2. **R6-03:** All 9 wrapped RPCs tested via live GoTrue JWT before/after block (`supabase` CLI + `docker` absent).
3. **R6-04:** All 7 Edge Functions (including consumer `account-delete`) HTTP caller-class matrix (`supabase` CLI + `docker` + `deno` absent).
4. **Live GoTrue/Edge Consumer Deletion E2E:** `POST /functions/v1/account-delete` against real GoTrue `auth.admin.deleteUser` and `auth.admin.getUserById` (`supabase` CLI + `docker` + `deno` absent).
5. **R6-07:** Native `deno check` (7 Edge Functions) and `deno test` (`account_delete_deno_test.ts`, `assessment_deletion_approve_deno_test.ts`) (`deno` absent).
6. **R6-08:** Clean-start `supabase start` health & live GoTrue/PostgREST (`supabase` CLI + `docker` absent).
7. **R6-09:** PostgreSQL `17.12` full migration (`MIG-01`..`MIG-09`) and SQL suite parity (`postgresql-17` absent; VM ran PG `15.20` only).
8. **R6-11 (Live Dispatch):** Disposable GitHub Actions workflow `.github/workflows/w1_2_sba_external_runtime_matrix.yml` live execution (read-only GitHub access; not dispatched).
