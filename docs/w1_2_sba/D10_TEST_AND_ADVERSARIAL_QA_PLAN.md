# D10 — Test and Adversarial QA Plan (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R4 `D10_TEST_AND_ADVERSARIAL_QA_PLAN.md` (updated for `R5-03`, `R5-04`, `QA-R5-01..04` one-command bootstrap & honest provenance)

## 1. Honest Five-Category Test Classification (legacy control ID `R4-10`, retained for traceability)

Every test in `qc/R7_TEST_RESULTS.md` is strictly classified into one of five non-overlapping execution categories — **a simulated test is never reported as an integration test, a function definition is never reported as an executed test, and `py_compile` is never reported as a concurrency test pass**:

> Legacy `R4-*` / `R5-*` identifiers below are historical test/control IDs retained for traceability; the active report is `qc/R7_TEST_RESULTS.md`.


1. **Local Executed Unit & Static Validation (`tests/consistency/test_consistency_and_contracts.py`):** Nonce round-trip & SHA-256, 8/8 JSON schema parsing, schema/SQL validation parity (`VAL-R4-07`), 5/5 Mermaid syntax check, governance & terminology sweep.
2. **Local Executed Edge Contract Simulation (`tests/edge/edge_handlers_sim.mjs` + `tests/edge/test_all_edge_workflows.mjs`):** Dependency-injected unit simulation of the exact R7 request sequence (`TR-R4-01..04`, `RL-R4-01..05`, `RL-R4-07`). Explicitly labelled **SIMULATION ONLY** — does NOT verify real Supabase Auth JWTs or deployed Edge Functions.
3. **Disposable Local PostgreSQL 15.20 Runtime SQL Assertions (`tests/sql/sql_security_and_logic_tests.sql`):** Executed against an isolated, zero-network disposable local PostgreSQL 15.20 cluster with synthetic UUIDs only (`PUR-R4-01..05`, `MAS-R4-01..09`, `CAN-R4-01..07`, `VAL-R4-01..06`, `QC-R4-01..02`).
4. **Disposable Local PostgreSQL 15.20 True Multi-Connection Concurrency Harness (`tests/sql/concurrency_harness.py`):** Executed end-to-end via `main()` using two independent `psycopg` connections + `threading.Barrier(2)` + explicit `lock_timeout`/`statement_timeout` (`HAR-01..12`: `CON-01`, `CON-03`, `CON-04`, `CON-05`, `CON-06`, `RL-04`, `RL-06`, cleanup).
5. **Real Hosted Supabase Auth / Edge Integration & Live `E0-T1` Catalog Reconciliation (`BLOCKED — NOT EXECUTED`):** Real `supabase.auth.getUser(token)` verification (`TR-R4-05`), deployed Edge Function integration (`TR-R4-06`), and live hosted Supabase role/PostgREST verification (`E0-T1`) remain `BLOCKED — NOT EXECUTED` until an authorised implementation work order is opened.

## 2. Exact Staging / Local Disposable Execution Commands

```bash
# 1. Disposable/staging PostgreSQL 15+ DDL & RPC setup
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/01_PROPOSED_sba_ledger_and_sessions.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migrations/02_PROPOSED_sba_rls_grants_and_rpcs.sql

# 2. PostgreSQL runtime security, mastery, canonicalization, validation & purge-RLS suite
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/sql/sql_security_and_logic_tests.sql

# 3. Multi-connection concurrency harness (HAR-01 missing-DSN exit=2; HAR-02..12 with DSN exit=0)
python3 -B tests/sql/concurrency_harness.py
DATABASE_URL="$DATABASE_URL" python3 -B tests/sql/concurrency_harness.py

# 4. Local Python unit/static checks & simulated Edge contract unit tests
python3 -B tests/consistency/test_consistency_and_contracts.py
node tests/edge/test_all_edge_workflows.mjs
```

## R5 Reproducible Local Bootstrap & Provenance Policy (`R5-04` / `QA-R5-01..04`)

1. **One-Command Disposable PostgreSQL Bootstrap (`QA-R5-01`):** Run `bash scripts/run_all_local_qa.sh`. It creates an ephemeral PostgreSQL 15+ cluster, prints exact PostgreSQL and `pgcrypto` versions, applies `01_PROPOSED` and `02_PROPOSED`, runs `tests/sql/sql_security_and_logic_tests.sql` (`QA-R5-02`), `tests/privacy/privacy_runner_role_chain.sh` (`PUR-R5-01..04`), `tests/sql/concurrency_harness.py` (`QA-R5-03`), `tests/consistency/test_consistency_and_contracts.py`, `tests/edge/test_all_edge_workflows.mjs`, verifies `03_PROPOSED` rollback cleanly, and destroys the temp cluster on exit.
2. **Honest Provenance Separation (`QA-R5-04`):**
   - **Independently Runnable Local Unit / Static / Contract Simulation Tests (`PASS`):** `tests/consistency/test_consistency_and_contracts.py` and `tests/edge/test_all_edge_workflows.mjs` (require only Python 3 and Node.js; zero DB needed).
   - **Local Disposable PostgreSQL Runtime, Privacy Runner & Concurrency Suites:** Executed by developer on PostgreSQL 15.20 via `scripts/run_all_local_qa.sh` (logged verbatim in `qc/R5_TEST_RESULTS.md`). For an Architect reviewing in an environment without PostgreSQL, these are honestly labelled `DEVELOPER-REPORTED — NOT REPRODUCED` until the reviewer runs `scripts/run_all_local_qa.sh` locally.
   - **Hosted Supabase Auth JWT / Deployed Edge Function / Staging Role Feasibility (`E0-T1`):** `BLOCKED — NOT EXECUTED` in design-only mode.
   - Syntax-only checks (`py_compile`, `node --check`) are NEVER counted as functional tests.

## R6 Six-Category Mandatory Test Classification (`A14`, `A15`)

Every test in `qc/R7_TEST_RESULTS.md` is explicitly labelled as one of:
1. **Static inspection** (`tests/consistency/test_consistency_and_contracts.py` package sweep & contract parity)
2. **Local unit test** (`tests/consistency/test_consistency_and_contracts.py` nonce/schema checks & negative R5 fixture)
3. **Local simulation** (`tests/edge/test_all_edge_workflows.mjs` covering session start, attempt submit, and supersede)
4. **Disposable PostgreSQL runtime test** (`migrations/01..02`, `tests/sql/test_six_wrappers_and_privileges.sql`, `tests/sql/sql_security_and_logic_tests.sql`, `tests/privacy/privacy_runner_role_chain.sh`, `migrations/03` Phase B rollback)
5. **Multi-connection PostgreSQL concurrency test** (`tests/sql/concurrency_harness.py`)
6. **Hosted Supabase / deployed Edge integration test** (`BLOCKED — NOT EXECUTED` in design-only mode)

One-command local runner (Linux with PostgreSQL 15+, Python 3 + `psycopg`, Node.js 18+): `bash scripts/run_all_local_qa.sh`.

> **DEC-SBA-02 Option B Update (2026-12-30, PO Approved):** A new server practice-session bucket is created **only** when the server UTC calendar date changes. Same-day idle gaps (including 30+ minutes) share the same bucket. The earlier R7 proposal of `>= 30 minutes idle OR distinct UTC calendar day` is superseded.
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
