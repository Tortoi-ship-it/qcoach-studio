# D11 — Rollout, Migration and Rollback Plan (W1.2-SBA R7)

**Status:** LOCAL IMPLEMENTATION AUTHORISED (R2) — NOT AUTHORISED FOR HOSTED APPLICATION  
**Supersedes:** R4 `D11_ROLLOUT_MIGRATION_AND_ROLLBACK.md` (updated for `R5-01` Option B wrappers, `NOTIFY pgrst, 'reload schema'`, and `03_PROPOSED` wrapper drops)

## 1. Mandatory Pre-Implementation Gates (Zero Execution in Design Phase)

No SQL migration, Edge Function deployment, or client code change may begin until ALL gates below are closed under a separate implementation work order:

1. **Product Owner Decisions (`DEC-SBA-01` through `DEC-SBA-10`):** Formal written sign-off from Joy Tuscano (Product Owner). *(Under controlling `DEC-R11-01`, mastery requires two qualifying independent demos in separate sessions with no multi-day gap between Demo 1 and Demo 2, plus exact 7 elapsed UTC days after Demo 2 for retention.)*
2. **Counsel/Privacy & Security/Ops Approvals (`DEC-SBA-07`, `DEC-SBA-08`):** Formal approval of ledger/backup retention TTLs, expired-session cleanup grace period, purge runbook, and `target_user_id_sha256` vs. keyed `HMAC-SHA256` pseudonymisation strategy (`D8`).
3. **Live Supabase Reconciliation (`E0-T1`, `DEC-SBA-09`, `R4-08`, `R4-09`):** Read-only live catalog audit comparing all `9` repository SQL files and `entitlements/index.ts` against hosted Supabase, PLUS explicit catalog queries verifying:
   - Custom role creation feasibility for `sba_definer_owner`, `sba_purge_owner`, `sba_privacy_ops`, and `sba_privacy_runner` (`LOGIN NOINHERIT NOBYPASSRLS`) and `SET LOCAL ROLE sba_privacy_ops;` execution. **If hosted Supabase cannot support this role chain, production purge implementation remains `BLOCKED` pending an approved hosted-compatible alternative.**
   - Exact `rolbypassrls` attributes of hosted `service_role`, `authenticated`, and `anon`.
   - PostgREST `pgrst.db_schemas` exclusion of `sba_internal`.
4. **Account Deletion Defect Fix (`DISC-07`, `DEC-SBA-10`):** Fix `src/core/account-deletion.js:75` (`QCoach.supabaseAuth` -> `QCoach.auth`) and integrate `sba_internal.privacy_purge_user_data` prior to `profiles`/`auth.users` deletion.

## 2. Phased Rollout & Rollback Summary

- **Phase 0 (`E0`):** Complete `E0-T1` live catalog reconciliation and close `DEC-SBA-01..10`.
- **Phase 1 (`E1–E2`):** Apply `01_PROPOSED` and `02_PROPOSED` to isolated staging DB; deploy DI Edge Functions; run all 60 acceptance tests including real Supabase Auth (`TR-R4-05`) and deployed Edge (`TR-R4-06`) integration tests.
- **Phase 2 (`E3`):** Integrate online-only Wave 1 Ukulele + Guitar client behind feature flag (no offline queue, no guest backfill, progression gates/capstones inactive) + fix `account-deletion.js`.
- **Phase 3 (`E4`):** Canary and production cutover only after Counsel/Privacy + Security/Ops sign-off.
- **Rollback:** Disable feature flag in production without dropping real learner evidence; use `migrations/03_PROPOSED_sba_rollback_plan.sql` on staging/pre-traffic environments only.

## R5 Migration & Rollback Additions (`R5-01`)

- **Post-Apply Step:** Immediately after `02_PROPOSED_sba_rls_grants_and_rpcs.sql`, execute `NOTIFY pgrst, 'reload schema';` so PostgREST exposes the 6 `public.sba_rpc_*` wrappers to `service_role` without `PGRST202`.
- **Rollback Verification:** `03_PROPOSED_sba_rollback_plan.sql` explicitly drops all 6 `public.sba_rpc_*` wrappers before dropping `sba_internal` and SBA tables, verified in `scripts/run_all_local_qa.sh`.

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

## R7 Append-Only Migration Governance (`MIG-07`)

- Added forward-only migration `supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql` (`MIG-07`) to enforce `relrowsecurity = true`, write revokes, and `RESTRICTIVE` policy `p_sba_restrictive_block_access` on `public.assessment_task_catalog` and `public.assessment_evidence_supersessions`.
- `MIG-06` (`20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql`) and all prior migrations remain unmodified.
- Recovery policy: reviewed forward-fix migration only; never drop security controls (`relrowsecurity` or `p_sba_restrictive_block_access`) as a rollback convenience.
