# QCoach Studio W1.2-SBA — R7 Changed Files & Rationale

**Baseline Anchor:** `https://github.com/Tortoi-ship-it/qcoach-studio` (`main`, commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`)  
**Packaging Rule:** Zero unchanged baseline repository files are included. All files in this ZIP are either modified relative to `main` or newly added for W1.2-SBA.

## 1. Files Changed or Added Specifically in R7 (Delta vs R6)

| File Path | Action vs R6 | Rationale |
|---|---|---|
| `supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql` | **Restored to exact R5** | Section D append-only migration governance: removed R6 catalog-closure block so previously issued R5 MIG-06 is byte-for-byte unchanged. |
| `supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql` | **Added (NEW)** | Section D append-only forward migration (MIG-07): idempotently enables RLS, revokes direct writes, and creates RESTRICTIVE `p_sba_restrictive_block_access` on `assessment_task_catalog` and `assessment_evidence_supersessions`. |
| `supabase/tests/w1_2_sba_r6_catalog_inventory_audit.sql` | **Modified** | Section B: added explicit `pg_class.relrowsecurity = true` and relation-existence checks for all 29 protected tables + `sba_account_deletion_requests`, plus safe receipt-status exception and `storage.buckets` checks. |
| `tests/fixtures/access_surface_inventory.json` | **Modified** | Section C & A2–A5: replaced nonexistent migration paths with real repo + MIG-07 paths; added exact numeric HTTP status contracts (`expectedUnauthStatus`, `expectedBlockedStatus`, `expectedServiceRoleStatus`, `expectedActiveUserStatus`, `expectedActiveUserClassification`, `statusContractNote`) for all 6 Edge Functions. |
| `tests/w1_2_sba_inventory_traceability.test.mjs` | **Added (NEW)** | Section C & D: automated Node test verifying every `verifiedAgainst` path exists, inventory counts & Edge status contracts are complete, MIG-07 exists, and R5 MIG-06 is unmodified. |
| `tests/external_runtime/w1_2_sba_local_supabase_auth_integration.test.mjs` | **Modified** | Section A1–A8: added actual expired GoTrue-signed JWT case (`A1`), exact inventory status assertions across all 6 Edge Functions (`A2`–`A5`), fixed `approvalStatement` payload + 9-case admin approval matrix (`A6`), real GoTrue JWT claim assertions (`A7`), and redacted JSON evidence output (`A8`). |
| `scripts/run_w1_2_sba_local_qa.sh` | **Modified** | Section D & E: wired `03b_inventory_traceability_and_path_audit`, applied `MIG-07` in PG 15 bootstrap, and refreshed R7 external-gates log output. |
| `scripts/run_w1_2_sba_external_runtime_ci.sh` | **Modified** | Section A1 & E: checks all 6 Edge Functions with `deno check` and passes `LOCAL_GOTRUE_JWT_SECRET="${JWT_SECRET}"` for A1 expired-JWT proof. |
| `.github/workflows/w1_2_sba_external_runtime_matrix.yml` | **Modified** | Section A1, C & E: runs `w1_2_sba_inventory_traceability.test.mjs`, `deno check` on all 6 Edge Functions, and passes `LOCAL_GOTRUE_JWT_SECRET="$JWT_SECRET"`. |
| `implementation/W1_2_SBA_PRIVACY_AND_ROLLBACK_RUNBOOK.md` | **Modified** | Section D: documented MIG-07 and forward-fix-only security recovery policy (never drop RLS or restrictive policies as rollback convenience). |
| `docs/w1_2_sba/D11_ROLLOUT_MIGRATION_AND_ROLLBACK.md` | **Modified** | Section D: synchronized MIG-07 and forward-fix-only recovery policy. |
| `implementation/R4_ACCESS_SURFACE_INVENTORY.md` | **Modified** | Section D: synchronized MIG-07 inventory reference. |
| `R7_IMPLEMENTATION_REPORT.md` | **Added (NEW)** | Mandatory R7 work-order closure report. |
| `R7_DEVELOPER_SELF_QC_REPORT.md` | **Added (NEW)** | Mandatory R7 self-QC declaration (`NOT READY` / `Wave 1 = NOT_READY`). |
| `R7_REQUIREMENT_TRACEABILITY_MATRIX.md` | **Added (NEW)** | Mandatory R7 requirement traceability matrix (`R7-A1`..`R7-F`, `R5-02`, `R5-10`). |
| `R7_ACCEPTANCE_MATRIX_RESULTS.md` | **Added (NEW)** | Mandatory R7 acceptance matrix results with exact commands, exit codes, versions, and log paths. |
| `R7_CHANGED_FILES.md` | **Added (NEW)** | Mandatory R7 changed-files list with rationale. |
| `implementation/logs/*.log` | **Regenerated** | Fresh scrubbed R7 execution logs (`01`..`12`, `16 PASS / 0 FAIL`, external gates honestly logged `NOT RUN`). |
| `MANIFEST_SHA256.txt` | **Regenerated** | Complete SHA-256 checksum manifest covering every file in the R7 return ZIP. |

## 2. Prior W1.2-SBA Files Carried Forward (All Changed/Added Relative to `main`)

Because GitHub `main` (`bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`) remains read-only and has not yet merged R1–R6, all prior W1.2-SBA modified baseline files (`index.html`, `src/app/bootstrap.js`, `src/core/account-deletion.js`, `src/core/assessment-runtime.js`, `supabase/functions/entitlements/index.ts`, and the 6 synchronized root docs) and newly added W1.2-SBA migrations (`MIG-01`..`MIG-06`), Edge Functions, client modules, scripts, tests, and evidence docs are carried forward unchanged from R6 so the Product Owner can apply one complete, conflict-free return ZIP to `main`.


## 3. Product Owner documentation reconciliation (30 December 2026)

The following documentation updates were made after the R7 Architect acceptance so the repository's controlling records no longer describe R6 as pending review or R7 as merely developer-claimed:

| File Path | Action | Rationale |
|---|---|---|
| `DEVELOPMENT_PLAN.md` | Updated to Revision 3.16 | Records R7 acceptance, evidence qualification, remaining gates and publication authority. |
| `ROADMAP.md` | Updated to Revision 4.16 | Adds current R7 disposition and separates implementation acceptance from release readiness. |
| `PROJECT_MANIFEST.md` | Updated to Revision 4.16 | Records R7 contents, baseline, migration sequence and open gates. |
| `README.md` | Updated | Replaces stale top-level W1.2 status with R7 current status. |
| `SESSION_HANDOFF.md` | Updated to Revision 6.5 | Gives the next architect/operator the current R7 disposition and exact next actions. |
| `OPEN_GATES_AND_DECISIONS.md` | Updated to Revision 3.5 | Records closed R6 engineering findings and remaining runtime/provider/specialist gates. |
| `implementation/W1_2_SBA_IMPLEMENTATION_REPORT.md` | Replaced stale R4/R6 current-status summary | Makes R7 the canonical current implementation status while preserving historical R4/R5/R6 evidence elsewhere. |
| `implementation/W1_2_SBA_UNRESOLVED_GATES.md` | Replaced stale R4/R6 open-gate summary | Lists only current R7 runtime, provider, specialist-approval and hosted-operation gates. |
| `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md` | Added | Records the Architect's R7 acceptance and its limits. |
| `R7_IMPLEMENTATION_REPORT.md` | Updated | Appends Architect disposition without changing developer test provenance. |
| `UPLOAD_TO_GITHUB_MAIN.md` | Added | Provides exact upload procedure, safeguards and repository-relative paths. |
