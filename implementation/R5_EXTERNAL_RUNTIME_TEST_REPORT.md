# QCoach Studio W1.2-SBA — R5 External Runtime & Test Provenance Report

- **Document Role:** Developer R5 Runtime Environment & Test Provenance Report (pending independent Architect review)
- **Date/Time UTC:** `2026-12-30T05:37:00Z`
- **Overall Declaration:** **NOT READY** (`Wave 1 = NOT_READY`) — 14 local QA suites passed in this VM, while 6 external-runtime / external-provider gates remain **NOT RUN / OPEN**.

## 1. Runtime Environment Inventory

| Runtime | Version | Actual Command | Executed? | Result | Log |
|---|---|---|---|---|---|
| Node | `v18.20.4` | `node --check`, `node tests/...` | YES | PASS (`0` fail) | `implementation/logs/01`–`03`, `07`, `07b`, `08`, `10`, `11` |
| Chromium | `/usr/bin/chromium` (headless) | `node tests/w1_2_sba_browser_deletion_ui.test.mjs` | YES | PASS (controlled fake Supabase client) | `implementation/logs/08_chromium_browser_deletion_ui.log` |
| PostgreSQL 15 | `15.20` (ephemeral non-root cluster) | `psql -v ON_ERROR_STOP=1 -f ...` | YES | PASS (`04`, `05a`, `05b`, `06`, `06b`, `07`, `07b`) | `implementation/logs/04`–`07b` |
| PostgreSQL 17.12 | **NOT INSTALLED** | N/A | **NO** | **NOT RUN (`R5-15`)** | `implementation/logs/12_external_runtime_gates_not_run.log` |
| Supabase CLI + Docker | **NOT INSTALLED** | N/A | **NO** | **NOT RUN (`R5-13`)** | `implementation/logs/12_external_runtime_gates_not_run.log` |
| GoTrue/Auth + PostgREST | **NOT INSTALLED** | N/A | **NO** | **NOT RUN (`R5-07`, `R5-12`, `R5-13`, `R5-16`)** | `implementation/logs/12_external_runtime_gates_not_run.log` |
| Native Deno | **NOT INSTALLED** | N/A | **NO** | **NOT RUN (`R5-14`)** | `implementation/logs/12_external_runtime_gates_not_run.log` |
| Actual local Edge HTTP | **NOT INSTALLED** | N/A | **NO** | **NOT RUN (`R5-14`, `R5-17`)** | `implementation/logs/12_external_runtime_gates_not_run.log` |

## 2. Explicit Test Provenance (Real vs. Mocked Boundaries)

| Test Suite | Real Browser UI | Fake Supabase Client | Real GoTrue JWT | Manual JWT Claims | Mocked `getUser` | Real PostgREST | Direct `psql` | Real Deno | Fake Operator Issuer | Real IdP/Bastion |
|---|---|---|---|---|---|---|---|---|---|---|
| `tests/w1_2_sba_client_and_deletion.test.js` (`02`) | No | Yes | No | No | No | No | No | No | No | No |
| `tests/w1_2_sba_edge_functions.test.mjs` (`03`) | No | Yes | No | Yes | Yes | No | No | No (Node) | No | No |
| `supabase/tests/w1_2_sba_*` (`05a`, `05b`, `06`, `06b`) | No | No | No | Yes | No | No | Yes (PG15) | No | No | No |
| `tests/w1_2_sba_dec_sba_11a_local_pg_harness.test.mjs` (`07`) | No | Local PG adapter | No | Yes | No | No | Yes (PG15) | No | **Yes (synthetic)** | **No** |
| `tests/w1_2_sba_notification_bridge.test.mjs` (`07b`) | No | No | No | Yes | No | No | Yes (PG15) | No | **Yes (synthetic)** + fake DSAR bridge | **No** |
| `tests/w1_2_sba_browser_deletion_ui.test.mjs` (`08`) | **Yes (Chromium)** | **Yes (controlled fake)** | No | No | No | No | No | No | No | No |
| `supabase/functions/tests/assessment_deletion_approve_deno_test.ts` | No | Yes | No | Yes (unsigned) | Yes | No | No | **NOT RUN** | No | No |
| `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` | No | No | **Intended (NOT RUN)** | No | No | **Intended (NOT RUN)** | No | **Intended (NOT RUN)** | No | No |

## 3. Disposable CI Workflow Provided for External Runtime Closure

To close `R5-07`, `R5-13`, `R5-14`, `R5-15`, `R5-16`, and `R5-17` on any Docker + Supabase CLI + Deno + PG17 runner (strictly local/disposable, zero hosted Supabase mutations):
- Workflow: `.github/workflows/w1_2_sba_external_runtime_matrix.yml`
- Local Supabase config (PG 17): `supabase/config.toml`
- Real GoTrue + PostgREST + Edge HTTP integration script: `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs`
