# QCoach Studio W1.2-SBA — Baseline & File Inventory (R4)

- **Repository (Read-Only):** `https://github.com/Tortoi-ship-it/qcoach-studio`
- **Branch / Commit:** `main` @ `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`2026-12-29T10:30:54Z`)
- **Return Package:** `QCoach_W1_2_SBA_Implementation_Return_R4_2026-12-30.zip`
- **Status:** Developer R4 implementation return (pending independent Architect review; `Wave 1 = NOT_READY`).

## 1. SQL Migrations & Tests
- `supabase/migrations/20261230120000_w1_2_sba_schema_and_rls.sql` (MIG-01)
- `supabase/migrations/20261230120100_w1_2_sba_security_definer_and_roles.sql` (MIG-02)
- `supabase/migrations/20261230120200_w1_2_sba_rollback_plan.sql` (MIG-03 — updated for MIG-05 rollback)
- `supabase/migrations/20261230120300_w1_2_sba_dec_sba_11a_deletion_and_dual_control.sql` (MIG-04)
- `supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql` (MIG-05 — **NEW in R4**)
- `supabase/tests/w1_2_sba_security_and_logic.sql` (updated for real `schema.sql` `profiles_role_check`)
- `supabase/tests/w1_2_sba_wrappers_and_privileges.sql` (updated for real `schema.sql` + M6.1 scoping)
- `supabase/tests/w1_2_sba_r4_security_and_access_tests.sql` (**NEW in R4**)

## 2. Edge Functions & Deno Tests
- `supabase/functions/assessment-session-start/index.ts`
- `supabase/functions/assessment-attempt-submit/index.ts`
- `supabase/functions/assessment-supersede-attempt/index.ts`
- `supabase/functions/assessment-maintenance/index.ts`
- `supabase/functions/assessment-deletion-approve/index.ts` (fixed `R4-12` verified JWT AAL check)
- `supabase/functions/entitlements/index.ts` (hardened `R4-07` blocked-account `403`)
- `supabase/functions/tests/assessment_deletion_approve_deno_test.ts` (**NEW in R4**; authored-only / `NOT RUN` in VM)

## 3. Client, Bootstrap & Operator Control Plane
- `index.html` (added `sba-client.js` script tag + live `QCoach.bootstrap.getAccountDeletionExecutor()`)
- `src/app/bootstrap.js` (added `getAccountDeletionExecutor()`)
- `src/core/account-deletion.js` (added `issueServerReauthProof`, signed-out receipt persistence & status check, dynamic client resolution)
- `src/core/sba-client.js`
- `scripts/operator_attestation_provider_client.mjs (and test-only tests/fixtures/fake_operator_attestation_issuer.mjs)` (**NEW in R4** — isolated trusted IdP/bastion attestation issuer)
- `scripts/operator_sba_deletion_runner.mjs` (refactored in R4 — zero HMAC/signing logic; throws `RUNNER_SECRET_FORBIDDEN`)
- `scripts/run_w1_2_sba_local_qa.sh` (upgraded in R4 — 12 local checks + negative-fixture scan + explicit `NOT RUN` log)

## 4. Test Suites
- `tests/w1_2_sba_client_and_deletion.test.js`
- `tests/w1_2_sba_edge_functions.test.mjs`
- `tests/w1_2_sba_dec_sba_11a_local_pg_harness.test.mjs` (**NEW in R4** — replaces overclaimed R3 test name)
- `tests/w1_2_sba_browser_deletion_ui.test.mjs` (**NEW in R4** — real headless Chromium test against `index.html`)

## 5. R4 Mandatory Evidence, Reports, Schemas & Docs
- `implementation/R4_DEVELOPER_SELF_QC_REPORT.md` (**NEW in R4**)
- `implementation/R4_REQUIREMENT_TRACEABILITY_MATRIX.md` (**NEW in R4**)
- `implementation/R4_ACCESS_SURFACE_INVENTORY.md` (**NEW in R4**)
- `implementation/R4_SECURITY_ATTESTATION_DESIGN.md` (**NEW in R4**)
- `implementation/W1_2_SBA_IMPLEMENTATION_REPORT.md`
- `implementation/W1_2_SBA_PRIVACY_AND_ROLLBACK_RUNBOOK.md`
- `implementation/W1_2_SBA_UNRESOLVED_GATES.md`
- `implementation/BASELINE_AND_FILE_INVENTORY.md`
- `implementation/logs/*.log` (13 fresh R4 logs: `01`..`11` PASS + `12_external_runtime_gates_not_run.log`)
- `docs/w1_2_sba/schemas/*.json` (all 8 schemas updated to remove `"PROPOSED"` / `"NOT APPROVED"` markers)
- `docs/w1_2_sba/*.md` and 6 root docs (`README.md`, `DEVELOPMENT_PLAN.md`, `PROJECT_MANIFEST.md`, `ROADMAP.md`, `SESSION_HANDOFF.md`, `OPEN_GATES_AND_DECISIONS.md`)
- `MANIFEST_SHA256.txt` (100% file checksum coverage; zero unlisted entries)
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
