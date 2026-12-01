# QCoach Studio v7.1.0-m1 — M1 Implementation Report (Corrected Final Candidate)

**Scope:** M1 — Application Architecture and Six-Instrument Foundation (plus M1 Final Documentation & Migration-Safety Corrections)  
**Status:** **Submitted — Awaiting Independent QA Review & Owner Acceptance** *(Not declared approved or ready for production deployment)*  
**Accepted M0 Baseline ZIP:** `qcoach_studio_v7_0_5_m0_live_ready.zip` (`SHA-256: bfa38163faab69c709f65f2e5d6c63ba9cba12a183b9a6ca129632fcfe36572c`)  
**Prior M1 Candidate ZIP:** `qcoach_studio_v7_1_0_m1.zip` (`SHA-256: a5f22cd2d9ebeec35590ad9658b15423936b00b90de2b9d6dd1bdd995481cb37`)  
**Date:** 2026-12-01  

---

## 1. Architecture Before and After

### Before M1 (v7.0.5 M0 Live-Ready Baseline)
- Monolithic `index.html` (19,820 lines) containing ~17,640 lines of inline JavaScript coupling configuration, storage, state, auth, navigation, syllabus loading, and all six instruments' definitions together.
- Instrument chord maps, tunings, placement stages, exam pools, and stage-sync profiles were interleaved across `index.html`; Harmonium lacked an explicit entry in `QCOACH_EXAM_POOLS_BY_INSTRUMENT`.
- Switching instruments did not clear transient drill/plan/exam state (`pendingPlanContext`, `activeDrillMeta`, `smartDrillActive`, `qcoachLastExamSongByDrill`), and async syllabus fetches lacked a stale-response guard against rapid switching.
- `index.html` declared `<link rel="manifest" href="./manifest.webmanifest" />` and also injected a duplicate stale `data:application/manifest+json` link at boot.

### After M1 (v7.1.0-m1 Modular Architecture)
- Introduced a **zero-build-pipeline, dual-environment modular architecture** under `src/` (20 standalone JS modules loaded via relative `./src/...` `<script>` tags — compatible with GitHub Pages subpaths, offline PWA Service Worker, local `file://`, and Node.js `require()` testing).
- Separated **11 shared core modules** (`src/core/`), **1 instrument registry + 6 equal instrument modules + 1 registration index** (`src/instruments/`), and **1 application shell bootstrapper** (`src/app/bootstrap.js`).
- Preserved backward-compatible global aliases in `index.html` (19,820 → 19,438 lines, `-382` lines) so all existing learner journeys, storage keys, and all 16 M0 regression tests remain intact.
- Full architecture map and all 8 M1.4 data contracts are documented in `docs/M1_ARCHITECTURE_AND_CONTRACTS.md`.

---

## 2. New Module Structure & Responsibilities

### Core Foundation (`src/core/` — 11 modules)
- `src/core/config.js` — Non-secret app metadata (`APP_META`), storage key constants, public Supabase defaults, content paths, pitch classes, enharmonic map.
- `src/core/diagnostics.js` — 120-entry diagnostic ring buffer, secret-redacting log sanitizer, `safeRun()`, global `error`/`unhandledrejection` handlers.
- `src/core/date-utils.js` — Local calendar-day helpers (`getLocalDateKey`, `getPreviousLocalDateKey`).
- `src/core/contracts.js` — Runtime validators for all 8 M1.4 data contracts (instrument metadata, syllabus, units, drills, songs/packs, scorecards, progress scope, asset references).
- `src/core/storage.js` — Account- and instrument-scoped storage key management, account-scoped streaks, legacy guest-only migration, and scorecards map.
- `src/core/state.js` — Shared state binding, pub/sub event bus (`on`/`off`/`emit`), and `resetTransientInstrumentSession()` to prevent cross-instrument state leakage.
- `src/core/navigation.js` — Screen/tab coordinator (`stage`, `songbook`, `learn`, `tuner`) with audio/mic handoff hooks.
- `src/core/supabase-auth.js` — Fail-closed volatile admin role guard (`resetVerifiedAdminState`, `setVerifiedCloudRole`, `isCurrentUserAdmin`), user-switch reset, and browser config guard rejecting `sb_secret_*`.
- `src/core/practice-session.js` — Practice-session lifecycle: pending daily-plan matching, completion-only streak recording, and scorecard persistence protecting `server_verified` records.
- `src/core/content-loader.js` — Race-safe syllabus loader (request sequence token rejects stale async fetches), contract validation before render, and embedded offline fallback.
- `src/core/ui-components.js` — Shared UI utilities (`escapeHtml`, instrument selector button sync).

### Instrument Registry & Six-Instrument Modules (`src/instruments/` — 8 modules)
- `src/instruments/registry.js` — Canonical six-instrument registry, metadata contract validation, active selection, safe instrument switching, exam pool resolution, and legacy compatibility maps.
- `src/instruments/ukulele.js` — Concert Ukulele (`fretted`, `strum_pick_reentrant`, G4-C4-E4-A4 + Low-G, open & high chords, scale wires, TAB patterns, placement stages, exam pools).
- `src/instruments/guitar.js` — Acoustic Guitar (`fretted`, `strum_pick_6string`, E2-A2-D3-G3-B3-E4, capo support, 25 chords, scale wires, TAB patterns, placement stages, exam pools).
- `src/instruments/piano.js` — Worship Piano (`keyboard`, `two_hand_keyboard_sustain`, C2-C6, LH/RH chord voicing generator, ballad pad vs comping stage sync, placement stages, exam pools).
- `src/instruments/bass.js` — 4-String Bass (`fretted`, `pocket_root_fifth_bass`, E1-A1-D2-G2, 12-key root/fifth/octave positions, Pocket vs Walk-Up stage sync, bass clef support, placement stages, exam pools).
- `src/instruments/harmonica.js` — Diatonic Harmonica (`wind`, `diatonic_blow_draw_reed`, C4-C7 Key of C, blow/draw hole maps, vocal-aware Breathe & Listen vs Fill stage sync, placement stages, exam pools).
- `src/instruments/harmonium.js` — Worship Harmonium (`keyboard`, `bellows_sargam_keyboard`, C3-C6, movable-Sa Sargam + Western notation, bellows pad vs Bhajan/Worship comping stage sync, placement stages, dedicated harmonium exam pools).
- `src/instruments/index.js` — Registers all 6 instruments in canonical order into `QCoach.instruments`.

### Application Shell (`src/app/` — 1 module)
- `src/app/bootstrap.js` — Verifies all 12 core namespaces and all 6 instruments at startup, installs global error hooks, and registers `./sw.js` cleanly.

---

## 3. Supabase Directory Disclosure & Authorised M0 Post-Deployment Overlay

The `supabase/` directory is **not** an unmodified pre-M0 baseline. It contains the **authorised M0 post-deployment source-level overlay** reflecting both M0 database migrations already applied to the live production `qcoach-studio` Supabase project (`ismsbmehuzzgypdovawu`), **plus** the M1 documentation/safety correction to `supabase/MIGRATION_INSTRUCTIONS.md`.

### Migrations Already Applied to Production (Do NOT Re-Run)
1. **Applied 1st in production** — Recorded version `20261201094238`, name `20261201120000_m0_security_hardening` (source: `supabase/migrations/20261201120000_m0_security_hardening.sql`).
2. **Applied 2nd in production** — Recorded version `20261201094402`, name `m0_role_constraint_and_rls_policy_optimization` (source: `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql`).

> **Critical ordering note:** Although `20261201094402_...` sorts earlier alphabetically than `20261201120000_...`, it was applied **second** and depends on policies created by `20261201120000_m0_security_hardening.sql`. `supabase/MIGRATION_INSTRUCTIONS.md` has been corrected to prohibit re-running either migration on production, prohibit blind filename-order execution, and direct fresh installations exclusively to `supabase/schema.sql`.

### Complete File-Level Inventory of `supabase/`

| File | Origin / Status | SHA-256 | Notes |
|---|---|---|---|
| `supabase/schema.sql` | Authorised M0 post-deployment overlay (preserved unchanged in M1) | `4142e106a8926e1266e61870954ee3f28fd2ef4aa1b4e1d279677b25c2c6c384` | Canonical fresh-install schema including `profiles` role check (`role in ('user','admin')`), `drill_scorecards.verification_status`, hardened `is_admin()`, least-privilege column grants, `security_invoker = true` views, and scalar-subquery RLS optimizations (`(select auth.uid())`, `(select public.is_admin())`). |
| `supabase/migrations/20261201120000_m0_security_hardening.sql` | Authorised M0 migration (preserved unchanged in M1) | `1963386b1863bcd340f64ab2fb9aac5a9821734de43a0979370953c495af3af8` | Historical M0 security hardening migration; already applied 1st in production as version `20261201094238`. |
| `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` | Authorised M0 post-deployment overlay (preserved unchanged in M1) | `9ff7a31742cee6c15ed865813f7f09d7ddc65d6c413dd5ad255abe92905287a3` | Historical M0 follow-up migration adding `profiles_role_check` and scalar-subquery RLS policy optimizations; already applied 2nd in production as version `20261201094402`. |
| `supabase/MIGRATION_INSTRUCTIONS.md` | **Modified in M1 Final Correction** | *(updated in this package)* | Rewritten to clearly separate Existing Production (do not re-run), Fresh Installation (`supabase/schema.sql` only), and Historical Migration Ordering / reconciliation warnings. |
| `supabase/admin_audit.sql` | Preserved unchanged from M0 baseline | `2a7fdfffee2c70f19454f0feb9b009dcbec1a34d303aa41c45b52ca18db5b755` | Read-only privileged account audit query. |
| `supabase/admin_bootstrap_example.sql` | Preserved unchanged from M0 baseline | `a32c368cccb27624b8c1389fb0a0efb243b709d42c40e204b12b9f1e594b8eb4` | Manual UUID-based admin promotion template. |
| `supabase/tests/fixtures/v7.0.5/schema.sql` | Preserved unchanged from M0 baseline | `39e9268a1b0bba596a571654d3d2c5d6e8ee13464422646c74d96cefab6bc738` | Immutable pre-M0 v7.0.5 schema fixture. |
| `supabase/tests/m0_security_tests.pgtap.sql` | Preserved unchanged from M0 baseline | `3a6e9cbf5d5bff4a800bccef3c2cb1eb2d1394c5f69fca59c60fbeb8c8603ceb` | M0 62-assertion pgTAP security suite. |
| `supabase/tests/v705_baseline_precheck.pgtap.sql` | Preserved unchanged from M0 baseline | `4fe02ed04afd313bba84f23110e6bcef5d2841c9d162873c42337b0c68a655a1` | M0 12-assertion pre-migration pgTAP check. |

**M1 requires NO new database migrations.** No SQL or migration logic was added, removed, or modified in M1.

---

## 4. Complete File-Change Inventory

To avoid any ambiguity between M1 implementation changes and the authorised M0 post-deployment Supabase overlay already present in `qcoach_studio_v7_0_5_m0_live_ready.zip`, the total inventory is separated into Parts A and B below.

### A. M1 Implementation Changes (vs Accepted M0 Live-Ready Baseline `qcoach_studio_v7_0_5_m0_live_ready.zip`)
- **Added (23 files):**
  - `M1_IMPLEMENTATION_REPORT.md`
  - `docs/M1_ARCHITECTURE_AND_CONTRACTS.md`
  - `src/app/bootstrap.js`
  - `src/core/config.js`, `src/core/content-loader.js`, `src/core/contracts.js`, `src/core/date-utils.js`, `src/core/diagnostics.js`, `src/core/navigation.js`, `src/core/practice-session.js`, `src/core/state.js`, `src/core/storage.js`, `src/core/supabase-auth.js`, `src/core/ui-components.js`
  - `src/instruments/registry.js`, `src/instruments/ukulele.js`, `src/instruments/guitar.js`, `src/instruments/piano.js`, `src/instruments/bass.js`, `src/instruments/harmonica.js`, `src/instruments/harmonium.js`, `src/instruments/index.js`
  - `tests/m1_architecture_and_instruments.test.js`
- **Modified (6 files):**
  - `index.html` — Loads all 20 `./src/...` modules; delegates instrument definitions, stage sync, syllabus loading, exam pools, placement stages, TAB patterns, navigation, instrument switching, and bootstrap to `QCoach.*`; updates `<title>` and removes duplicate `data:` manifest injection.
  - `sw.js` — Bumps `CACHE_NAME` to `qcoach-studio-v7-1-0-m1` and precaches all 20 `./src/...` modules plus all 6 `./packs/syllabus*.json` files.
  - `manifest.webmanifest` — Updates `name` and `description` for six-instrument parity.
  - `scripts/check_syntax_and_secrets.py` — Extends `node --check` and secret scanning across `src/**/*.js`.
  - `README.md` — Documents M1 architecture, layout, tests, Supabase overlay/instructions, and browser upload steps.
  - `supabase/MIGRATION_INSTRUCTIONS.md` — Corrected for production safety, fresh-install clarity, and historical migration ordering warnings.
- **Removed (0 files):** None.
- **Dependencies added or changed:** None (zero new third-party dependencies).

### B. Authorised M0 Post-Deployment Overlay Relative to the Original M0 Archive (Predates M1)
The following two SQL changes were introduced as part of the authorised post-deployment M0 database overlay (reflected in `qcoach_studio_v7_0_5_m0_live_ready.zip`). **These two overlay changes predate M1, are preserved unchanged, and are NOT new M1 database modifications:**
- **Added (1 file):**
  - `supabase/migrations/20261201094402_m0_role_constraint_and_rls_policy_optimization.sql` (`SHA-256: 9ff7a31742cee6c15ed865813f7f09d7ddc65d6c413dd5ad255abe92905287a3`)
- **Modified (1 file):**
  - `supabase/schema.sql` (`SHA-256: 4142e106a8926e1266e61870954ee3f28fd2ef4aa1b4e1d279677b25c2c6c384`)

### C. Changes in M1 Final Correction Passes vs Prior M1 Candidate (`qcoach_studio_v7_1_0_m1.zip`)
- **Modified (3 documentation files only):**
  1. `supabase/MIGRATION_INSTRUCTIONS.md`
  2. `M1_IMPLEMENTATION_REPORT.md`
  3. `README.md`
- **Application source files (`index.html`, `src/**`, `sw.js`, `manifest.webmanifest`, `packs/**`, `tests/**`, `scripts/**`, `icons/**`, `.github/**`):** **0 files changed** (byte-identical to prior M1 candidate).
- **Database SQL & migration files (`supabase/*.sql`, `supabase/migrations/*.sql`, `supabase/tests/**`):** **0 files changed** (byte-identical to prior M1 candidate and accepted M0 baseline).

---

## 5. M1 Automated Verification — Exact Commands, Exit Codes & Results

All commands below were executed on the final corrected M1 working tree:

| # | Check | Exact Command | Exit Code | Result |
|---:|---|---|---:|---|
| 1 | M1 Architecture & Six-Instrument Tests | `node tests/m1_architecture_and_instruments.test.js` | `0` | **PASSED (13/13)** |
| 2 | M0 Application Regression Tests | `node tests/m0_app_regression.test.js` | `0` | **PASSED (16/16)** |
| 3 | Six-Instrument Content & Pack Validation | `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | `0` | **PASSED** (6 syllabi, 6 song packs, 216 unique songs, 194 YouTube-synced, 0 errors) |
| 4 | JS Syntax Check & Client Secret Scan | `python3 scripts/check_syntax_and_secrets.py` | `0` | **PASSED** (3 inline scripts + `sw.js` + 20 `src/` modules, 0 syntax errors; 36 client files scanned, 0 secrets) |
| 5 | Strict Change Boundary Verification | SHA-256 diff vs prior M1 candidate | `0` | **PASSED** (only `supabase/MIGRATION_INSTRUCTIONS.md`, `M1_IMPLEMENTATION_REPORT.md`, and `README.md` modified; 0 JS/SQL/pack/test changes) |

### Individual M1 Architecture Test Results (`tests/m1_architecture_and_instruments.test.js` — 13/13)
1. ✓ Instrument registry contains all six instruments in canonical order with active status
2. ✓ Six instruments preserve distinct playing and notation models (not forced into one model)
3. ✓ Every instrument can be selected and provides placement stages, exam pools, and chord/sync APIs
4. ✓ All six instrument syllabus files exist on disk and pass M1.4 syllabus contract validation
5. ✓ `packs/manifest.json` and all 6 hosted song packs pass M1.4 song & manifest contracts
6. ✓ Switching instruments clears transient drill/plan/exam state with zero leakage
7. ✓ Rapid instrument switching ignores stale in-flight syllabus fetch responses
8. ✓ Account and six-instrument progress are strictly isolated while account streak is shared
9. ✓ Fail-closed auth module rejects offline, mismatched user, and `service_role` keys in browser config
10. ✓ Contracts reject malformed content and offline/404 syllabus fetch falls back to embedded backup
11. ✓ All `index.html` `<script src="./src/...">` modules exist, use relative paths, and boot cleanly
12. ✓ Navigation coordinator switches all four primary tabs and triggers audio handoff hooks
13. ✓ `sw.js` bumps cache version and precaches all 20 M1 modules and all 6 instrument syllabi

### Individual M0 Regression Test Results (`tests/m0_app_regression.test.js` — 16/16)
1. ✓ Clicking a daily practice plan block does NOT mark it complete
2. ✓ Abandoning or switching to an unrelated drill does NOT mark the plan block complete
3. ✓ Completing launched exercise marks ONLY its associated block complete (even if learner does not pass)
4. ✓ Weak-spot focus block (`drill-auto-weakspot`) and song milestone complete independently
5. ✓ Completion on a different instrument or account does NOT complete another plan
6. ✓ Launching a drill without completing does NOT call `recordDailyPracticeStreak` in `index.html`
7. ✓ Qualifying completions increment streak once per local day, continue on consecutive days, and reset after a gap
8. ✓ Separate accounts and guests have isolated streaks; switching all 6 instruments shares the account streak
9. ✓ Legacy global streak migrates once to guest and never leaks into signed-in accounts
10. ✓ Local calendar date helper respects local timezones (`America/Los_Angeles` vs `Asia/Kolkata`)
11. ✓ Forged `localStorage` role and former bootstrap email do NOT grant admin access
12. ✓ Admin access requires backend-confirmed role + matching user ID + online state; sign-out/switch resets it
13. ✓ Server-verified local scorecard is not overwritten by client upsert
14. ✓ Admin song approval/rejection checks both Supabase error and affected row count
15. ✓ Outdated embedded `QCOACH_SUPABASE_SCHEMA_SQL` is removed from `index.html`
16. ✓ All six instruments remain active in `QCOACH_INSTRUMENT_PROFILES` and `EMBEDDED_ALL_SYLLABI_BACKUP`

---

## 6. Historical M0 Evidence (Separate from M1)

Historical M0 database and security verification records remain preserved separately in `M0_IMPLEMENTATION_REPORT.md` and the M0 handoff documentation. They have **not** been rewritten, merged into M1 claims, or re-executed against production during M1.

---

## 7. What Remains Untested & Known Limitations

1. **Real Browser / Device UAT (Outstanding):** Full interactive browser rendering across desktop and mobile, real microphone/tuner audio latency, Web Audio synthesis across all 6 instruments, Service Worker cache activation/offline reload, and live Supabase sign-in/cloud sync/admin moderation have **not** been executed in this headless sandbox and require real browser/device testing by the owner and independent QA reviewer.
2. **PostgreSQL / pgTAP Local Execution Not Run in This VM:** `psql`/`initdb` are not installed in this sandbox VM, so `scripts/run_db_security_tests.sh` was not executed here. All `.sql` files and pgTAP test suites under `supabase/` remain byte-identical to the accepted M0 live-ready baseline.
3. **GitHub Pages & GitHub Actions Live Execution:** This environment has no GitHub access; publication and post-upload preview verification occur only after the owner uploads the package and independent QA reviews it.

---

## 8. Owner-Facing Test Scenarios (For Independent QA / UAT After Upload)

1. **Six-Instrument Switch & Parity:** Switch across Ukulele → Guitar → Piano → Bass → Harmonica → Harmonium and confirm each loads its own syllabus, chord/keyboard/fretboard/hole display, placement stages, and stage sync cues.
2. **Zero State Leakage on Instrument Switch:** Click a Daily Practice Plan block on Ukulele without completing it, switch to Piano and complete a drill, then return to Ukulele and confirm the Ukulele plan block remains incomplete.
3. **Guest & Signed-In Isolation + M0 Security:** Verify guest progress is preserved; sign in and verify cloud sync, `client_reported` scorecards, and fail-closed admin moderation.
4. **Offline PWA Check:** Load the published app online, go offline, reload, and confirm all 20 `src/` modules and all 6 syllabi operate offline.
