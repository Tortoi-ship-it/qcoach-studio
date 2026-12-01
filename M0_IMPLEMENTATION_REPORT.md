# QCoach Studio v7.0.5 — M0 Implementation Report

**Scope:** M0 — Security, Data Integrity and Technical Stability  
**Baseline:** QCoach Studio v7.0.5 (`qcoach_studio_v7_0_5.zip`, SHA-256: `eac91b7f5fb77a64af745f161aa4ea8f0eb82b815bf888843e6216e36897f716`)  
**Immutable v7.0.5 Schema Fixture:** `supabase/tests/fixtures/v7.0.5/schema.sql` (9,647 bytes, 215 lines, SHA-256: `39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738`)  
**Date:** 2026-12-01  

---

## 1. Summary of All Problems Identified

1. **Privilege Escalation on `public.profiles`:** The baseline `Users manage own profile` RLS policy granted `FOR ALL` access to authenticated users on their own profile row, alongside table-wide `GRANT SELECT, INSERT, UPDATE, DELETE`. Authenticated users could potentially escalate their own `role` to `'admin'`, upgrade `subscription_tier` to `'pro'`, modify `created_at`, or delete their profile.
2. **Insecure Frontend Administrator Authorization:** `index.html` contained a hard-coded admin email allow-list (`QCOACH_ADMIN_BOOTSTRAP_EMAILS = ['joy.tuscano@gmail.com']`) and trusted `localStorage` (`qcoach_cached_cloud_role_v1` via `getCachedCloudRole()` / `setCachedCloudRole()`) as an administrator credential, including while offline.
3. **Un-hardened `SECURITY DEFINER` Function (`public.is_admin()`):** `public.is_admin()` lacked `SET search_path = ''`, leaving it exposed to search-path object shadowing, and did not explicitly revoke `PUBLIC`/`anon` execution privileges.
4. **Unsafe Automatic Admin Promotion in Repeatable SQL:** `supabase/schema.sql` and the embedded SQL string in `index.html` contained `UPDATE public.profiles SET role = 'admin' WHERE lower(display_name) = 'joy.tuscano@gmail.com';`, promoting admins based on mutable display-name text.
5. **Misclassified Drill Scorecards:** `drill_scorecards` lacked a `verification_status` field, allowed `FOR ALL` user access, and was described in `README.md` and `index.html` comments as "server-verified" even though scores are calculated in browser JavaScript.
6. **Self-Approval Vulnerability on `public.community_song_submissions`:** The `FOR ALL` user policy and broad table grants allowed ordinary users to insert `approved`/`published` submissions, approve or reject their own submissions, or delete records. Admin approve/reject UI handlers in `index.html` also displayed success toasts without checking Supabase errors or affected row counts.
7. **Mutable Practice Telemetry (`public.practice_events`):** The `FOR ALL` policy and table grants allowed users to update or delete historical practice events, and numeric percentage columns lacked `0..100` bounds validation.
8. **Exposed Administrative Analytics Views:** All four `v_insights_*` views were created as owner-executed views (bypassing underlying RLS) and granted `SELECT` to all `authenticated` users.
9. **Premature Daily Practice Plan Completion:** Click handlers in `renderWeeklyPracticePlan()` immediately marked `warmup`, `focus`, and `song` blocks complete before the launched exercise was played or completed.
10. **Global Streak Leakage, Premature Streak Recording, and UTC Date Boundaries:** Streaks were stored in global `localStorage` keys (`qcoach_streak_count`, `qcoach_streak_last_date`) shared across accounts, incremented immediately on `launchInteractiveDrill()`, and computed using UTC (`new Date().toISOString().slice(0, 10)`) and fixed `86400000` ms subtraction instead of local calendar-day arithmetic.
11. **Outdated Embedded Schema Installer:** `index.html` embedded an older v4.15 SQL string (`QCOACH_SUPABASE_SCHEMA_SQL`) with insecure policies and automatic admin promotion.

---

## 2. Exact Changes Implemented

- **Database Security Hardening (`supabase/schema.sql`, `supabase/migrations/20261201120000_m0_security_hardening.sql`):**
  - Replaced all `FOR ALL` user policies with granular `SELECT`, `INSERT`, and `UPDATE` policies.
  - Revoked broad `PUBLIC`/`anon`/`authenticated` privileges and applied least-privilege **column-level** `INSERT`/`UPDATE` grants so `authenticated` users cannot write `profiles.role`, `profiles.subscription_tier`, `profiles.created_at`, `drill_scorecards.verification_status`, `community_song_submissions.status` (on `INSERT`), or mutate/delete `practice_events`.
  - Hardened `public.is_admin()` with `SET search_path = ''`, schema-qualified references (`public.profiles`, `auth.uid()`), and revoked `PUBLIC`/`anon` execute grants.
  - Added `verification_status` (`'client_reported'` | `'server_verified'`, default `'client_reported'`) to `public.drill_scorecards`, classified all pre-M0 scorecards as `'client_reported'`, and blocked clients from updating `'server_verified'` rows.
  - Added `0..100` `CHECK` constraints to `score_pct`, `precision_pct`, `timing_pct`, and `fluency_pct` on `public.practice_events`.
  - Recreated all four `v_insights_*` views with `WITH (security_invoker = true)` and explicit `public.is_admin()` (or privileged DB role) guards.
  - Removed all automatic identity-based admin promotion statements.
- **Frontend Auth, Moderation, Scorecard, Plan, and Streak Fixes (`index.html`):**
  - Removed `QCOACH_ADMIN_BOOTSTRAP_EMAILS`, `getCachedCloudRole()`, `setCachedCloudRole()`, and `qcoach_cached_cloud_role_v1` trust.
  - Implemented volatile in-memory `qcoachVerifiedRole` + `qcoachVerifiedRoleUserId` confirmed exclusively from the authenticated user's Supabase profile; fails closed when offline, unauthenticated, on profile fetch error, on account switch, or on sign-out.
  - Updated admin song approve/reject handlers in `loadAdminSongRequests()` to inspect both `error` and returned `.select('id, status')` row count before displaying a success toast.
  - Updated `saveDrillScore()`, `upsertDrillScorecardToServer()`, and `pullAndMergeCloudProgress()` to respect `verification_status` without attempting to write `verification_status` or overwrite `server_verified` records.
  - Replaced premature click-time completion in `renderWeeklyPracticePlan()` with `state.pendingPlanContext` (tracking `blockKey`, local `date`, `accountScope`, `instrument`, and `expectedDrillId`), completing only inside `saveDrillScore()` via `completePendingPracticePlanIfMatched()` and invalidating on unrelated drill/song launch, sign-out, or account change.
  - Added `getLocalDateKey()` and `getPreviousLocalDateKey()` (calendar-day arithmetic) and applied them across streaks, daily plans, daily lesson counters, daily practice rings, and cloud sync dates.
  - Implemented account-scoped streak storage (`qcoach_acct_<uid>_streak_*`, shared across all 6 instruments for the same account, isolated between accounts and `guest`) with one-time safe migration of legacy global keys to `guest` only.
  - Removed `recordDailyPracticeStreak()` from `launchInteractiveDrill()` so streaks increment only on real completed activities (completed listening sessions, sight-reading completion, and ear-training completion).
  - Updated `performFullSignOut()` to clear session, volatile admin state, and pending plan context without deleting per-account scoped progress (`qcoach_u_*`, `qcoach_acct_*`).
  - Removed `QCOACH_SUPABASE_SCHEMA_SQL` from `index.html`; `btnCopySupabaseSchema` now fetches the canonical `./supabase/schema.sql` file or points the admin to `supabase/schema.sql` and `supabase/migrations/20261201120000_m0_security_hardening.sql`.
- **PWA & Documentation Updates (`sw.js`, `README.md`):**
  - Bumped `CACHE_NAME` in `sw.js` to `'qcoach-studio-v7-0-5-m0'` so installed PWAs evict pre-M0 cached `index.html` while keeping all 6 instrument syllabi and offline packs intact.
  - Updated `README.md` to accurately describe `drill_scorecards` as `client_reported` by default rather than server-verified.
- **Genuine Legacy v7.0.5 Upgrade & Catalog Verification (`supabase/tests/`, `scripts/run_db_security_tests.sh`):**
  - Added the exact, unmodified v7.0.5 `supabase/schema.sql` as an immutable test fixture at `supabase/tests/fixtures/v7.0.5/schema.sql` with automated SHA-256 verification (`39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738`).
  - Added a 12-assertion pre-migration pgTAP check (`supabase/tests/v705_baseline_precheck.pgtap.sql`) proving the original insecure `FOR ALL` policies, broad `authenticated` grants, un-hardened `is_admin()`, missing `verification_status`, and owner-executed analytics views exist on the v7.0.5 database prior to migration.
  - Expanded `supabase/tests/m0_security_tests.pgtap.sql` to 62 assertions (14 PostgreSQL catalog/privilege/data-survival assertions + 48 behavioral RLS/security-invoker/search-path assertions) and added strict pgTAP failure gating (`run_pgtap()`) to `scripts/run_db_security_tests.sh`.

---

## 3. Files Modified / Added and Why

| File | Action | Purpose |
|---|---|---|
| `index.html` | Modified | Hardened admin auth, moderation error checks, scorecard `verification_status` handling, real daily-plan completion hooks, account-scoped streaks, local calendar dates, sign-out scoping, and canonical schema reference |
| `sw.js` | Modified | Bumped service worker cache version (`qcoach-studio-v7-0-5-m0`) to evict outdated pre-M0 app caches |
| `README.md` | Modified | Corrected misleading "server-verified drill scorecards" description |
| `supabase/schema.sql` | Modified | Canonical M0 hardened schema (tables, `is_admin()`, RLS policies, column grants, `security_invoker` views, no auto-admin promotion) |
| `supabase/migrations/20261201120000_m0_security_hardening.sql` | Added | Idempotent forward migration for existing Supabase installations |
| `supabase/admin_audit.sql` | Added | Audit query listing all `admin` and non-`free` profiles with Auth UUID and email |
| `supabase/admin_bootstrap_example.sql` | Added | Manual UUID-based administrator provisioning example |
| `supabase/MIGRATION_INSTRUCTIONS.md` | Added | Pre-migration checks, manual application steps, verification, and rollback/recovery notes |
| `supabase/tests/fixtures/v7.0.5/schema.sql` | Added | Exact unmodified v7.0.5 baseline schema fixture (SHA-256 `39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738`) |
| `supabase/tests/v705_baseline_precheck.pgtap.sql` | Added | 12-assertion pre-migration pgTAP check proving original insecure v7.0.5 objects exist before migration |
| `supabase/tests/m0_security_tests.pgtap.sql` | Added | 62-assertion automated pgTAP database security, catalog, privilege, and data-survival test suite |
| `scripts/run_db_security_tests.sh` | Added | Reproducible PostgreSQL 15 + pgTAP test runner (Phase 1 genuine v7.0.5 upgrade + idempotent rerun; Phase 2 fresh canonical install + idempotent rerun; strict failure gating) |
| `tests/m0_app_regression.test.js` | Added | 16-test automated Node.js application regression suite testing real extracted functions from `index.html` |
| `scripts/check_syntax_and_secrets.py` | Added | Inline JS + `sw.js` syntax checker and client-file secret/credential scanner |
| `M0_IMPLEMENTATION_REPORT.md` | Added | This M0 implementation and verification report |

---

## 4. Database Tables and Policies Changed

| Table / View | Legacy Policy / Behaviour (v7.0.5 Fixture) | M0 Hardened Policy / Behaviour |
|---|---|---|
| `public.profiles` | `Users manage own profile` (`FOR ALL`), `Admins read all profiles` | Separate `Users read own profile` (`SELECT`), `Users insert own profile` (`INSERT` with `role='user'` and `subscription_tier='free'`), `Users update own profile` (`UPDATE`), `Admins read all profiles` (`SELECT`). No `DELETE` policy. |
| `public.song_progress` | `Users manage own progress` (`FOR ALL`), `Admins read all song progress` | Separate `SELECT`, `INSERT`, `UPDATE` own-row policies + `Admins read all song progress` (`SELECT`). |
| `public.drill_scorecards` | `Users manage own drill scorecards` (`FOR ALL`), no `verification_status` | Added `verification_status` (`client_reported` default). Separate `SELECT` own, `INSERT` own (`verification_status='client_reported'`), `UPDATE` own (`USING` & `WITH CHECK` `verification_status='client_reported'`), `Admins read all drill scorecards` (`SELECT`). |
| `public.practice_events` | `Users insert and read own practice events` (`FOR ALL`), no percentage bounds | Added `0..100` `CHECK` constraints on `score_pct`, `precision_pct`, `timing_pct`, `fluency_pct`. Separate `INSERT` own + `SELECT` own + `Admins read all practice events` (`SELECT`). Append-only (no `UPDATE`/`DELETE`). |
| `public.community_song_submissions` | `Users submit and read own submissions` (`FOR ALL`), `Admins manage all song submissions` (`FOR ALL`) | `Users read own submissions` (`SELECT`), `Users insert own pending submissions` (`INSERT` with `status='pending'`), `Admins read all song submissions` (`SELECT`), `Admins update all song submissions` (`UPDATE`). `service_role` retains full publishing access. |
| `v_insights_grade_distribution`, `v_insights_top_songs`, `v_insights_drill_funnel`, `v_insights_grade_progression` | Owner-executed views granted `SELECT` to all `authenticated` users | Recreated with `WITH (security_invoker = true)` AND explicit `WHERE public.is_admin() OR current_user IN ('postgres', 'service_role', 'supabase_admin')`. |

---

## 5. Privilege and Access-Control Changes

- Revoked `ALL` on all 5 tables and 4 views from `PUBLIC`, `anon`, and `authenticated` before re-granting least-privilege permissions.
- `public.profiles`: `authenticated` granted `SELECT`, `INSERT (id, display_name, skill_level, daily_streak, last_practice_date, learning_state)`, and `UPDATE (id, display_name, skill_level, daily_streak, last_practice_date, learning_state)`. `role`, `subscription_tier`, `created_at`, and `DELETE` are completely denied to `authenticated`.
- `public.drill_scorecards`: `authenticated` granted `SELECT`, `INSERT`, and `UPDATE` on permitted progress columns only — `verification_status`, `id`, and `DELETE` are denied to `authenticated`.
- `public.practice_events`: `authenticated` granted `SELECT` and `INSERT` on permitted telemetry columns only — `UPDATE` and `DELETE` are revoked.
- `public.community_song_submissions`: `authenticated` granted `SELECT`, `INSERT (submitted_by, title, artist, language, youtube_url, payload)` (excluding `status` and `created_at`), and `UPDATE (status, payload)` (strictly gated by RLS to `public.is_admin()`). `DELETE` is revoked.
- `public.is_admin()`: `REVOKE ALL FROM PUBLIC, anon`; `GRANT EXECUTE TO authenticated, service_role`; `SET search_path = ''`.
- `service_role`: Retains full backend access for the GitHub Actions song-sync pipeline (`scripts/fetch_and_publish_supabase.py`).

---

## 6. Scorecard `verification_status` Treatment

- Added `verification_status text not null default 'client_reported' check (verification_status in ('client_reported', 'server_verified'))` to `public.drill_scorecards`.
- Existing pre-M0 records are preserved and classified as `'client_reported'`.
- Authenticated browser clients cannot pass or update `verification_status` (enforced by both PostgreSQL column-level privileges and RLS `WITH CHECK`).
- Authenticated browser clients cannot modify any record whose `verification_status` is `'server_verified'` (enforced by RLS `USING` clause and client-side guard in `saveDrillScore()`/`upsertDrillScorecardToServer()`).
- `'server_verified'` is reserved strictly for a future trusted server-side assessment mechanism using `service_role`/backend credentials.

---

## 7. Practice Plan and Streak Fixes

- **Daily Practice Plan:** Removed immediate click-time `doneMap[key] = true` writes from `renderWeeklyPracticePlan()`. Clicking a block now launches the exercise and records `state.pendingPlanContext` (`blockKey`, local `date`, `accountScope`, `instrument`, `expectedDrillId`, including `'drill-auto-weakspot'` for weak-spot drills). `completePendingPracticePlanIfMatched()` marks only the matching block complete when `saveDrillScore()` runs at actual session completion (even if the learner does not pass), updates the progress badge, and clears the pending context. Abandoning or switching drills/songs/accounts/instruments invalidates the pending context.
- **Practice Streaks & Local Dates:** Added `getLocalDateKey()` and `getPreviousLocalDateKey()` using local calendar-day arithmetic (`d.setDate(d.getDate() - 1)`), eliminating UTC `toISOString().slice(0, 10)` and fixed `86400000` ms day-boundary bugs across streaks, daily plans, daily lesson counters, daily practice rings, and cloud sync. Replaced global `qcoach_streak_*` keys with account-scoped `qcoach_acct_<uid>_streak_*` keys (shared across all 6 instruments for the same account, isolated across accounts and guests) with safe one-time migration of legacy global keys to `guest` only. Removed premature `recordDailyPracticeStreak()` from `launchInteractiveDrill()`.

---

## 8. Database Test Setup Procedure & Test Commands Executed

### PostgreSQL 15 + pgTAP Database Test Setup (`scripts/run_db_security_tests.sh`)
1. Verifies the SHA-256 checksum of the immutable v7.0.5 fixture (`supabase/tests/fixtures/v7.0.5/schema.sql`) equals `39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738`.
2. Initializes an isolated temporary PostgreSQL 15.20 cluster with `pgcrypto` and `pgtap` extensions, Supabase-equivalent roles (`anon`, `authenticated`, `service_role` with `BYPASSRLS`), and `auth.users` / `auth.uid()` harness.
3. **Phase 1 (Genuine Legacy v7.0.5 Upgrade):**
   - Applies the exact unmodified `supabase/tests/fixtures/v7.0.5/schema.sql`.
   - Seeds 3 Auth users and profiles (`Alice` user/free, `Bob` user/pro, `Admin` admin/free), 2 drill scorecards, 1 pending song submission, and 2 practice events.
   - Executes `supabase/tests/v705_baseline_precheck.pgtap.sql` (12 assertions) proving the insecure legacy policies, broad grants, and owner-executed analytics views are active prior to migration.
   - Applies `supabase/migrations/20261201120000_m0_security_hardening.sql` **twice** (verifying clean upgrade + idempotency).
   - Seeds a `server_verified` scorecard (`mile-1-verified`) and executes `supabase/tests/m0_security_tests.pgtap.sql` (62 assertions: catalog, column/table privileges, RLS enablement, data survival, and behavioral enforcement) + `supabase/admin_audit.sql`.
4. **Phase 2 (Fresh Canonical Install):**
   - Applies `supabase/schema.sql` **twice** on a fresh database, seeds test data, and executes `supabase/tests/m0_security_tests.pgtap.sql` (62 assertions).
5. Every pgTAP run is wrapped in `run_pgtap()`, which exits non-zero if any `not ok`, `# Looks like you failed`, or `# Looks like you planned` output occurs.

### Commands Executed
1. Baseline checksum verification:
   ```bash
   sha256sum qcoach_studio_v7_0_5.zip supabase/tests/fixtures/v7.0.5/schema.sql
   ```
2. Content & 6-instrument syllabus validation:
   ```bash
   python3 scripts/validate_and_build_packs.py --packs-dir packs --check
   ```
3. Inline JavaScript + Service Worker syntax check & client secret scan:
   ```bash
   python3 scripts/check_syntax_and_secrets.py
   ```
4. Automated M0 application regression test suite:
   ```bash
   node tests/m0_app_regression.test.js
   ```
5. Automated PostgreSQL 15 + pgTAP database security test suite:
   ```bash
   bash --norc scripts/run_db_security_tests.sh
   ```

---

## 9. Actual Test Results

| Suite | Result | Details |
|---|---|---|
| `validate_and_build_packs.py --packs-dir packs --check` | **PASSED** | All 6 instrument syllabi (`ukulele`, `bass`, `guitar`, `harmonica`, `harmonium`, `piano`) + 6 song packs, 216 unique songs, 194 YouTube-synced, **0 errors**. |
| `check_syntax_and_secrets.py` | **PASSED** | 3 inline `<script>` blocks in `index.html` + `sw.js` parsed with **0 syntax errors**; 16 client files scanned with **0 secrets / hard-coded admin credentials**. |
| `tests/m0_app_regression.test.js` | **PASSED (16/16)** | Verified practice plan non-premature completion, abandonment/switching invalidation, weak-spot completion, instrument/account isolation, streak completion-only increment, consecutive/gap/timezone behavior (`America/Los_Angeles` vs `Asia/Kolkata`), account isolation & 6-instrument sharing, legacy migration, fail-closed admin auth (forged `localStorage`, former bootstrap email, offline, sign-out, account switch), moderation error handling, removal of outdated embedded SQL, and preservation of all 6 instruments. |
| `scripts/run_db_security_tests.sh` — Phase 1 Pre-Check (`v705_baseline_precheck.pgtap.sql`) | **PASSED (12/12)** | Verified immutable v7.0.5 fixture SHA-256 (`39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738`) and proved all 6 original `FOR ALL` policies, broad `authenticated` grants, un-hardened `is_admin()`, missing `verification_status`, and exposed owner-executed views exist before migration. |
| `scripts/run_db_security_tests.sh` — Phase 1 Post-Migration (`m0_security_tests.pgtap.sql` + `admin_audit.sql`) | **PASSED (62/62)** | After applying `20261201120000_m0_security_hardening.sql` twice on the exact v7.0.5 database: all 14 PostgreSQL catalog/privilege/data-survival assertions + all 48 behavioral RLS/security-invoker/search-path assertions passed; `admin_audit.sql` returned exact 2 privileged rows (`Admin` + `Bob` pro). |
| `scripts/run_db_security_tests.sh` — Phase 2 Fresh Install (`m0_security_tests.pgtap.sql`) | **PASSED (62/62)** | After applying canonical `supabase/schema.sql` twice on a fresh database: all 62/62 catalog, privilege, data-survival, and behavioral assertions passed. |

---

## 10. Tests Not Executed and Reasons

- **Headless Browser Smoke Test:** Playwright is not installed in this environment, and `chromium --headless=new --dump-dom` timed out inside the restricted container sandbox (15–20s timeout even with external host resolution disabled). No browser smoke-test results are claimed.
- **Live production Supabase browser/API smoke test:** The database migrations have now been applied and verified through the connected Supabase project integration. A full browser-driven smoke test against the published web application was not available in this environment; owner testing is still required.
- **GitHub Actions song-sync execution:** Not re-run as part of the database migration. The workflow and its secrets were not modified.

---

## 11. Known Limitations

- **Client-Calculated Drill Scores:** Drill scores and practice events continue to be computed in browser JavaScript and are now accurately marked `verification_status = 'client_reported'`. Independent server-side audio/performance verification is intentionally out of scope for M0.
- **PostgreSQL 15+ Requirement for `security_invoker`:** The `WITH (security_invoker = true)` view option requires PostgreSQL 15+ (standard on current Supabase projects). The explicit `WHERE public.is_admin() ...` guard in all four views provides an additional defense-in-depth layer.
- **Monolithic `index.html` Structure:** Preserved intentionally per M0 constraint 1 (major modularization is deferred to M1).

---

## 12. Manual Actions Still Required by the Project Owner

1. **Owner application review remains outstanding.** Test the published app as a guest, regular signed-in user, and administrator; verify practice, progress sync, song submission/moderation, and offline behavior where practical.
2. **Do not roll back the security migrations.** Any unexpected permission issue should be addressed with a targeted forward patch.
3. **Enable leaked-password protection** in Supabase Auth settings when convenient; the current Supabase security advisor still reports this as disabled.
4. **Retain an off-site logical database export before future production schema changes.** The Supabase Free plan does not include automatic daily backups.

---

## 13. Secret-Handling Confirmation

Confirmed via automated scan (`scripts/check_syntax_and_secrets.py`) and manual inspection: **no Supabase service-role key (`SUPABASE_SERVICE_ROLE_KEY`, `sb_secret_*`), private API key, payment credential, or hard-coded administrative secret/email allow-list is present in `index.html`, `sw.js`, `manifest.webmanifest`, or any file under `packs/`.** The public publishable key (`sb_publishable_*`) remains the only browser-side Supabase key, while `SUPABASE_SERVICE_ROLE_KEY` remains strictly confined to the server-side GitHub Actions workflow (`.github/workflows/sync-approved-songs.yml` -> `scripts/fetch_and_publish_supabase.py`).


## 14. Live Supabase Deployment and Post-Migration Verification (2026-12-01)

The M0 database migrations were applied to the active `qcoach-studio` Supabase project (PostgreSQL 17.12.0.002, region `ap-northeast-1`). Supabase records the following migration history entries:

- `20261201094238` — `20261201120000_m0_security_hardening`
- `20261201094402` — `m0_role_constraint_and_rls_policy_optimization`

Post-migration database verification confirmed the following table row counts, matching the pre-migration counts exactly: `profiles` 2; `song_progress` 24; `drill_scorecards` 2; `practice_events` 2; `community_song_submissions` 34. All existing drill scorecards are classified as `client_reported` (2 rows). No out-of-range practice percentages, null profile role/subscription/created-at values, or invalid submission statuses were found. No rows were deleted.

Catalog and privilege verification confirmed: RLS enabled on all five application tables; zero remaining `FOR ALL` policies on those tables; all four `v_insights_*` views use `security_invoker = true`; authenticated clients cannot insert/update profile `role` or update `subscription_tier`; authenticated clients cannot insert/update `verification_status`, insert a moderation status on a song submission, or update/delete practice events. The follow-up migration also added `profiles_role_check` (`role` limited to `user` or `admin`) and optimized policy predicates using scalar subqueries for `auth.uid()` and `public.is_admin()`.

Role-context smoke queries (executed in rollback-only transactions) returned the expected results: an authenticated admin context could see both profile rows and `public.is_admin()` returned true; an authenticated regular-user context could see only its own profile row and `public.is_admin()` returned false. These were database-role simulations, not a replacement for browser sign-in testing. The same simulation confirmed that the admin context could query the four analytics views while the regular-user context received zero rows from all four views.

Supabase security advisors still report two warnings: (1) leaked-password protection is disabled in Auth settings; and (2) authenticated users can invoke the `SECURITY DEFINER` function `public.is_admin()`. The latter is retained for admin-aware RLS checks; the function uses an empty `search_path`, schema-qualified objects, accepts no user-supplied identifier, and returns only the caller's admin status. Review the advisor and consider moving the helper to a non-exposed schema in a future targeted change if the application/API configuration permits. Performance warnings about per-row `auth.uid()` evaluation cleared after the follow-up migration. Remaining info/warning findings include the expected separate owner/admin `SELECT` policies, an unindexed submission foreign key, and unused indexes on small tables; no health advisor findings were returned.

**Backup limitation:** This project is on the Supabase Free plan, which does not include automatic daily backups or dashboard-downloadable database backups. The migrations were applied transactionally through Supabase and the pre/post row counts match, but a full restorable backup was not created before application. This limitation is disclosed and must be addressed with an off-site logical export before future production schema changes.

**M0 remains open for owner acceptance:** The database migration and catalog checks are complete. The published app still requires the owner's functional review; no live browser automation result is claimed.
