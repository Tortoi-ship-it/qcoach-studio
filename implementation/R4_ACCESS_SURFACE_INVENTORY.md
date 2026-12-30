# QCoach Studio W1.2-SBA — R4 Complete Access-Surface Inventory (`R4-06`, `R4-07`)

- **Document Role:** Developer R4 Access-Surface Inventory (pending independent Architect review)
- **Source Baseline:** `https://github.com/Tortoi-ship-it/qcoach-studio`, branch `main`, commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f` (`2026-12-29T10:30:54Z`)
- **Enforcement Migration:** `supabase/migrations/20261230120400_w1_2_sba_r4_security_and_access_hardening.sql` (MIG-05)
- **Verification Evidence:** `supabase/tests/w1_2_sba_r4_security_and_access_tests.sql` (`implementation/logs/06_pg15_r4_security_and_access_tests.log`) and `tests/w1_2_sba_edge_functions.test.mjs` (`implementation/logs/03_edge_functions_node_harness.log`)

## 1. Non-SBA Public Tables (24 Tables — 100% Inventoried & Protected)

Every non-SBA public table across `schema.sql` (`m0`) and milestones `M2`, `M5`, `M6.1`, and `M6.4` has `AS RESTRICTIVE FOR ALL TO authenticated` policy `p_sba_restrictive_block_access` (`USING (NOT public.sba_is_account_access_blocked(auth.uid())) WITH CHECK (NOT public.sba_is_account_access_blocked(auth.uid()))`) applied by MIG-05.

| # | Schema.Table | Origin Migration | Protection Mechanism | Blocked-User Behavior |
|---|---|---|---|---|
| 1 | `public.profiles` | `schema.sql` / `m0` | Restrictive RLS `p_sba_restrictive_block_access` + `NOBYPASSRLS` owner policies | Read/Write denied for blocked `authenticated` JWT |
| 2 | `public.song_progress` | `schema.sql` / `m0` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 3 | `public.drill_scorecards` | `schema.sql` / `m0` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 4 | `public.practice_events` | `schema.sql` / `m0` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 5 | `public.community_song_submissions` | `schema.sql` / `m0` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 6 | `public.instrument_learning_states` | `M2 (20261201180000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 7 | `public.guest_progress_migrations` | `M2 (20261201180000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 8 | `public.subscription_plans` | `M2 (20261201180000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied for blocked `authenticated` JWT |
| 9 | `public.user_subscriptions` | `M2 (20261201180000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 10 | `public.account_achievement_preferences` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 11 | `public.achievement_drill_thresholds` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 12 | `public.achievement_event_inbox` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 13 | `public.achievement_ledger` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 14 | `public.achievement_day_facts` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 15 | `public.achievement_guest_imports` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 16 | `public.achievement_guest_import_batches` | `M5 (20261202120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 17 | `public.account_analytics_preferences` | `M6.1 (20261206120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 18 | `public.analytics_events` | `M6.1 (20261206120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 19 | `public.analytics_daily_rollups` | `M6.1 (20261206120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 20 | `public.analytics_governance_audit_log` | `M6.1 (20261206120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 21 | `public.experiment_definitions` | `M6.4 (20261207120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 22 | `public.experiment_assignments` | `M6.4 (20261207120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 23 | `public.analytics_reporting_domains` | `M6.4 (20261207120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 24 | `public.analytics_disclosure_ledger` | `M6.4 (20261207120000)` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |

## 2. W1.2-SBA Public Tables (12 Tables — 100% Inventoried & Protected)

| # | Schema.Table | Origin Migration | Protection Mechanism | Blocked-User Behavior |
|---|---|---|---|---|
| 1 | `public.assessment_task_catalog` | `MIG-01` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 2 | `public.assessment_sessions` | `MIG-01` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 3 | `public.assessment_evidence_ledger` | `MIG-01` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 4 | `public.assessment_evidence_supersessions` | `MIG-01` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 5 | `public.assessment_mastery_projections` | `MIG-01` | Restrictive RLS `p_sba_restrictive_block_access` | Read/Write denied |
| 6 | `public.sba_rate_limit_buckets` | `MIG-01` | Revoked from `authenticated`/`anon` (`sba_internal` only) | Denied |
| 7 | `public.sba_privacy_purge_audit` | `MIG-01` | Revoked from `authenticated`/`anon`; admin-only read | Denied |
| 8 | `public.sba_account_deletion_requests` | `MIG-04` | Restricted via `sba_create_deletion_request` & `sba_check_deletion_receipt_status` | Direct user table access revoked; status via opaque receipt |
| 9 | `public.sba_account_access_blocks` | `MIG-04` | Revoked from `authenticated`/`anon` | Denied |
| 10 | `public.sba_deletion_approvals` | `MIG-04` | Revoked from `authenticated`/`anon`; admin MFA Edge Function only | Denied |
| 11 | `public.sba_deletion_state_transitions` | `MIG-04` | Revoked from `authenticated`/`anon` | Denied |
| 12 | `public.sba_deletion_notifications` | `MIG-05` | Revoked from `authenticated`/`anon`; zero PII; `sba_privacy_ops` only | Denied |

*(Total tables carrying explicit `p_sba_restrictive_block_access`: 24 non-SBA + 5 user-facing SBA = 29 tables; remaining 7 SBA operational/audit tables have `REVOKE ALL` from `anon`/`authenticated`.)*

## 3. User-Callable Non-SBA `SECURITY DEFINER` RPCs (9 RPCs + `is_admin()` — 100% Hardened)

Because `SECURITY DEFINER` functions bypass caller RLS, MIG-05 relocates all 9 user-callable non-SBA `SECURITY DEFINER` functions to `sba_internal.<fn>_r4_impl` and replaces each `public.<fn>` with a hardened wrapper that checks `IF public.sba_is_account_access_blocked(auth.uid()) THEN RAISE EXCEPTION 'ACCOUNT_DELETION_PENDING' USING ERRCODE = '42501'; END IF;`.

| # | RPC Function | Origin | Hardening Applied in MIG-05 |
|---|---|---|---|
| 1 | `public.get_my_entitlements` | `M2` | Wrapped via `sba_internal.get_my_entitlements_r4_impl`; raises `42501 ACCOUNT_DELETION_PENDING` |
| 2 | `public.set_account_achievement_timezone` | `M5` | Wrapped via `sba_internal.set_account_achievement_timezone_r4_impl`; raises `42501` |
| 3 | `public.submit_achievement_event` | `M5` | Wrapped via `sba_internal.submit_achievement_event_r4_impl`; raises `42501` |
| 4 | `public.sync_client_reported_achievements` | `M5` | Wrapped via `sba_internal.sync_client_reported_achievements_r4_impl`; raises `42501` |
| 5 | `public.import_guest_achievements` | `M5` | Wrapped via `sba_internal.import_guest_achievements_r4_impl`; raises `42501` |
| 6 | `public.get_my_analytics_preferences` | `M6.1` | Wrapped via `sba_internal.get_my_analytics_preferences_r4_impl`; raises `42501` |
| 7 | `public.set_analytics_consent` | `M6.1` | Wrapped via `sba_internal.set_analytics_consent_r4_impl`; raises `42501` |
| 8 | `public.ingest_analytics_events` | `M6.1` | Wrapped via `sba_internal.ingest_analytics_events_r4_impl`; raises `42501` |
| 9 | `public.get_or_create_experiment_assignment` | `M6.4` | Wrapped via `sba_internal.get_or_create_experiment_assignment_r4_impl`; raises `42501` |
| 10 | `public.is_admin()` | `schema.sql` | Updated to return `false` whenever `public.sba_is_account_access_blocked(auth.uid())` is true |

## 4. Supabase Edge Functions (6 Functions — 100% Inventoried)

| # | Edge Function | Origin | Block / Auth Enforcement |
|---|---|---|---|
| 1 | `supabase/functions/entitlements/index.ts` | Baseline repo (hardened in R4) | Calls `get_my_entitlements`; maps `42501`/`ACCOUNT_DELETION_PENDING` to `403 ACCOUNT_DELETION_PENDING` with `capabilities: []` |
| 2 | `supabase/functions/assessment-session-start/index.ts` | W1.2-SBA | Enforces JWT auth + DB `sba_is_account_access_blocked` gate |
| 3 | `supabase/functions/assessment-attempt-submit/index.ts` | W1.2-SBA | Enforces JWT auth + DB `sba_is_account_access_blocked` gate |
| 4 | `supabase/functions/assessment-supersede-attempt/index.ts` | W1.2-SBA | Enforces JWT auth + DB `sba_is_account_access_blocked` gate |
| 5 | `supabase/functions/assessment-maintenance/index.ts` | W1.2-SBA | Operator/admin maintenance only; never user-accessible |
| 6 | `supabase/functions/assessment-deletion-approve/index.ts` | W1.2-SBA (hardened in R4) | Verifies JWT via `getUser(jwt)`, rejects `service_role`, enforces `aal2`/`aal3` from verified JWT payload, enforces `is_admin()` (blocked admins return `false`) |

## 5. Supabase Storage Buckets

- **Count:** `0` (`NONE`). No `storage.buckets` or `storage.objects` policies exist in `supabase/` SQL migrations on commit `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`. If storage buckets are introduced in future milestones, they must inherit `NOT public.sba_is_account_access_blocked(auth.uid())` on all `storage.objects` policies.

## R5 Trust-Anchor & MIG-06 Addendum (2026-12-30)
- **Operator Attestation Trust Anchor (`R5-01`/`R5-02`):** See `implementation/R5_OPERATOR_ATTESTATION_TRUST_BOUNDARY.md`. An HMAC secret in a local script is NOT an acceptable production trust anchor; `tests/fixtures/fake_operator_attestation_issuer.mjs` is synthetic test infrastructure only, and live enterprise IdP/bastion integration remains **OPEN / NOT RUN**.
- **Strict JWT Reauth (`R5-05`/`R5-06`):** Forward migration MIG-06 (`20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql`) removes all `auth.users.last_sign_in_at` and caller-supplied `p_session_id` fallbacks; verified numeric JWT `auth_time` and non-empty JWT `session_id` are strictly mandatory.
- **Notification Delivery (`R5-09`/`R5-10`):** Outbox rows in `public.sba_deletion_notifications` are NOT delivered notifications; live DSAR email bridge integration remains **OPEN / NOT RUN**.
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
