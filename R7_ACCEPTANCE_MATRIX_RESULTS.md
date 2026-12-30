# QCoach Studio W1.2-SBA — R7 Acceptance Matrix Results (Sections A–F)

**Date:** 30 December 2026  
**VM Environment:** `node v18.20.4`, `PostgreSQL 15.20` (ephemeral local non-root cluster), `/usr/bin/chromium`, `python3 3.11.2`  
**Missing External Runtimes in VM:** `docker`, `supabase` CLI, `deno`, `postgresql-17` (`17.12`)

## A. External-Runtime HTTP Matrix (`tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs`)

| ID | Case | Command | Exit Code | Environment / Version | Log Path | Status |
|---|---|---|---|---|---|---|
| A1 | Expired GoTrue JWT against `assessment-deletion-approve` (`401`) | `node tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` | N/A | Requires Docker + Supabase CLI `2.22.6` + Deno `v2.1.4` | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (syntax verified in `01_js_syntax.log`) |
| A2 | Unauthenticated calls across all 6 Edge Functions (exact `expectedUnauthStatus`) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (contract verified in `03b_inventory_traceability_and_path_audit.log`) |
| A3 | Blocked account across all 6 Edge Functions reusing same JWT (exact `expectedBlockedStatus`) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |
| A4 | Service-role bearer across all 6 Edge Functions (exact `expectedServiceRoleStatus`) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |
| A5 | Active authenticated user across all 6 Edge Functions (exact `expectedActiveUserStatus` + classification) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |
| A6 | 9-case admin approval matrix with real GoTrue `aal1`/`aal2` TOTP sessions | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |
| A7 | Real GoTrue JWT identity claims (`sub`, `aal`, `auth_time`/`amr`, `session_id`, `iss`, `exp`) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |
| A8 | Redacted JSON evidence output (zero JWT/token/secret/PII) | Same as A1 | N/A | Same as A1 | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** |

## B. PostgreSQL Catalog Audit (`supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql`)

| ID | Case | Command | Exit Code | Environment / Version | Log Path | Status |
|---|---|---|---|---|---|---|
| B1 | 29 protected tables: exists in `public`, `pg_class.relrowsecurity = true`, exact 1 `RESTRICTIVE` policy `p_sba_restrictive_block_access`; plus 7 operational SBA tables, 9 wrapped RPCs, `is_admin()`, safe receipt exception, 0 uninventoried tables, 0 storage buckets | `psql -v ON_ERROR_STOP=1 -d w12_sba_r4_qa -f supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql` | `0` | `PostgreSQL 15.20` | `implementation/logs/06c_pg15_r6_catalog_inventory_audit.log` | **PASS** |
| B2 | Same catalog audit on PostgreSQL 17.12 | `psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql` | N/A | Requires `PostgreSQL 17.12` | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (`postgresql-17` absent in VM) |

## C. Inventory Traceability (`tests/fixtures/access_surface_inventory.json`)

| ID | Case | Command | Exit Code | Environment / Version | Log Path | Status |
|---|---|---|---|---|---|---|
| C1 | Every `verifiedAgainst` path resolves to a real repository/SBA file (including `20261230120100` and `20261230120600`), counts match, and all 6 Edge Function status contracts & source files exist | `QCOACH_REPO_ROOT=/tmp/qcoach_repo_inspect node --test tests/w1_2_sba_inventory_traceability.test.mjs` | `0` | `node v18.20.4` | `implementation/logs/03b_inventory_traceability_and_path_audit.log` | **PASS** |

## D. Append-Only Migration Governance

| ID | Case | Command | Exit Code | Environment / Version | Log Path | Status |
|---|---|---|---|---|---|---|
| D1 | R5 MIG-06 (`20261230120500`) restored byte-for-byte; new forward-only MIG-07 (`20261230120600`) applies cleanly after MIG-06; rollback docs specify forward-fix-only recovery | `bash scripts/run_w1_2_sba_local_qa.sh` (steps `03b`, `04`, `06c`) | `0` | `node v18.20.4` + `PostgreSQL 15.20` | `implementation/logs/03b_inventory_traceability_and_path_audit.log`, `implementation/logs/04_pg15_full_schema_bootstrap.log` | **PASS** |

## E. Regression and Runtime Execution

| ID | Test / Suite | Command | Exit Code | Environment / Version | Log Path | Status |
|---|---|---|---|---|---|---|
| E1 | JS syntax check (all 16 `.js`/`.mjs` files) | `node --check ...` (via `run_w1_2_sba_local_qa.sh` step `01`) | `0` | `node v18.20.4` | `implementation/logs/01_js_syntax.log` | **PASS** |
| E2 | Client & deletion unit tests | `node --test tests/w1_2_sba_client_and_deletion.test.js` | `0` | `node v18.20.4` | `implementation/logs/02_client_and_deletion_unit.log` | **PASS** |
| E3 | Edge Functions contract & R4-12/R4-07 tests (Node harness) | `node --test tests/w1_2_sba_edge_functions.test.mjs` | `0` | `node v18.20.4` | `implementation/logs/03_edge_functions_node_harness.log` | **PASS** |
| E4 | Inventory traceability & append-only migration test | `node --test tests/w1_2_sba_inventory_traceability.test.mjs` | `0` | `node v18.20.4` | `implementation/logs/03b_inventory_traceability_and_path_audit.log` | **PASS** |
| E5 | Notification bridge synthetic fixture test (PG 15) | `node tests/w1_2_sba_notification_bridge.test.mjs` | `0` | `node v18.20.4` + `PostgreSQL 15.20` | `implementation/logs/07b_pg15_notification_bridge_synthetic_fixture.log` | **PASS** |
| E6 | Real Chromium browser Settings deletion UI test | `node tests/w1_2_sba_browser_deletion_ui.test.mjs` | `0` | `node v18.20.4` + `/usr/bin/chromium` | `implementation/logs/08_chromium_browser_deletion_ui.log` | **PASS** |
| E7 | Controller-to-local-PostgreSQL & separated issuer harness | `node tests/w1_2_sba_dec_sba_11a_local_pg_harness.test.mjs` | `0` | `node v18.20.4` + `PostgreSQL 15.20` | `implementation/logs/07_local_pg_and_idp_issuer_harness.log` | **PASS** |
| E8 | Full local QA runner (16 local suites including PG 15 SQL tests, stale/secret scan, and `main` regressions `qcoach_core_001` & `w1_2_r11_browser`) | `bash scripts/run_w1_2_sba_local_qa.sh` | `0` | `node v18.20.4`, `PG 15.20`, `chromium`, `python3 3.11.2` | `implementation/logs/01_*.log` .. `11_*.log` | **PASS** (`16 PASS / 0 FAIL`) |
| E9 | Native Deno `deno check` (6 Edge Functions) & `deno test` | `deno check ... && deno test --allow-env supabase/functions/tests/assessment_deletion_approve_deno_test.ts` | N/A | Requires `deno v2.1.4` | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (`deno` not installed in VM) |
| E10 | Clean-start local Supabase stack + real GoTrue/PostgREST/Edge integration test | `bash scripts/run_w1_2_sba_external_runtime_ci.sh` | N/A | Requires Docker + Supabase CLI `2.22.6` + Deno `v2.1.4` | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (`docker`, `supabase`, `deno` absent in VM) |
| E11 | PostgreSQL 17.12 full migration & SQL suite parity | Included in `scripts/run_w1_2_sba_external_runtime_ci.sh` | N/A | Requires `PostgreSQL 17.12` | `implementation/logs/12_external_runtime_gates_not_run.log` | **NOT RUN** (`postgresql-17` absent in VM) |
| E12 | Disposable CI workflow execution | `.github/workflows/w1_2_sba_external_runtime_matrix.yml` (`workflow_dispatch`) | N/A | Requires Product Owner GitHub Actions trigger | `implementation/logs/12_external_runtime_gates_not_run.log` | **BLOCKED** (developer has read-only GitHub access; PO owns dispatch) |

## F. Security and Scope Regression

| ID | Invariant | Verification Evidence | Status |
|---|---|---|---|
| F1 | Zero raw audio upload/retention; zero retroactive guest-evidence transfer; authenticated-at-completion only; zero offline evidence queue | `02_client_and_deletion_unit.log`, `03_edge_functions_node_harness.log`, `10_repo_regression_qcoach_core_001.log`, `11_repo_regression_w1_2_r11_browser.log` | **PASS** |
| F2 | Phase 1 `server_attested` / `client_calculated` (never `server_verified`), 15-minute TTL, 3000 ms weak signal only, UTC calendar date bucketing, approved rate limits, admin-only atomic one-time cycle-free supersession | `05a_pg15_sba_security_and_logic.log`, `03_edge_functions_node_harness.log` | **PASS** |
| F3 | DEC-SBA-11A asynchronous deletion, attributable dual approval, controlled `sba_privacy_runner -> sba_privacy_ops -> sba_internal.*` purge chain, zero public/`service_role` purge path | `05b_pg15_sba_wrappers_and_privileges.log`, `06_pg15_r4_security_and_access_tests.log`, `07_local_pg_and_idp_issuer_harness.log` | **PASS** |
| F4 | Zero secrets/PII/stale markers; zero production imports of test fixtures; external provider gates `R5-02` & `R5-10` unchanged (`OPEN`) | `09_stale_and_secret_scan_with_negative_fixture.log`, `12_external_runtime_gates_not_run.log` | **PASS** (`R5-02`/`R5-10` remain **OPEN**) |
