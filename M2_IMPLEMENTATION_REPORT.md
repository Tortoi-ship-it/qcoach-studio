# QCoach Studio — M2 Implementation Report (`v7.2.0-m2`)

**Date:** 1 December 2026 (Asia/Kolkata)  
**Milestone:** M2 — User Experience, Onboarding and Subscriptions  
**Status:** Submitted for Independent Architect / QA Review (**NOT marked approved**)  
**Owner UAT Status:** `Deferred — owner to perform at convenience` (not a development gate)

---

## 1. Baseline Identity & Provenance

- **Approved Source Baseline:** `qcoach_studio_v7_1_0_m1_final.zip`
- **Verified Baseline SHA-256:** `295ea537bd6c12a69b70d075bb921859391569f2b2d53407d5b0a9de7dc0b5f4`
- **Target Release Version:** `7.2.0-m2` (`APP_META.version = '7.2.0-m2'`, `APP_META.milestone = 'M2'`)
- **Production Safety:** Zero GitHub writes, zero Supabase production DDL/DML, zero Edge Function deployments, zero Auth setting changes, and zero live payment activations were performed. All SQL and Edge Function files are delivered as **source only**.

---

## 2. Exact Changed-File Inventory

### Added Files (11)
| File | Purpose |
|---|---|
| `src/core/onboarding.js` | WP A: Versioned, resumable, dismissible guest-first onboarding across all 6 instruments with storage-unavailable fallback. |
| `src/core/dashboard.js` | WP B: Home dashboard view-model builder and deterministic next-recommended-action engine. |
| `src/core/progress-migration.js` | WP C: Explicit allowlisted guest snapshot capture, 6-instrument idempotent conflict merge, retry/decline lifecycle, and account isolation. |
| `src/core/plan-catalogue.js` | WP D: Versioned plan catalogue (`free` active/visible with `priceMinorUnits: 0`; `pro` disabled/unconfigured placeholder). |
| `src/core/entitlements.js` | WP E: Server-authoritative, default-deny, volatile-memory entitlement client resolver. |
| `src/core/billing-boundary.js` | WP F: Provider-neutral 4-method billing interface and disabled mock adapter (`chargeable: false`, `grantsEntitlement: false`). |
| `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql` | Proposed forward migration (source only): 6-instrument `song_progress` isolation + backfill, `instrument_learning_states`, `guest_progress_migrations`, `subscription_plans`, `user_subscriptions`, and `get_my_entitlements()` RPC. |
| `supabase/functions/entitlements/index.ts` | Proposed Supabase Edge Function (source only, not deployed) validating caller JWT and delegating to `public.get_my_entitlements()`. |
| `supabase/tests/m2_progress_and_entitlements.pgtap.sql` | 22-assertion pgTAP security and migration verification suite (source only; see Section 6 for VM execution limits). |
| `tests/m2_ux_migration_and_entitlements.test.js` | 13-test deterministic Node.js verification suite covering WP A–F, contracts, PWA cache, and static SQL/Edge checks. |
| `docs/M2_ARCHITECTURE_AND_CONTRACTS.md` | M2 architecture, contracts, allowlist, conflict rules, and security boundaries. |
| `M2_IMPLEMENTATION_REPORT.md` | This implementation and verification report. |

*(Note: 12 added files total including this report.)*

### Modified Files (7)
| File | Reason |
|---|---|
| `src/core/config.js` | Bumped `APP_META` to `7.2.0-m2` / `M2`; added M2 `STORAGE_KEYS` and proposed M2 migration path reference. |
| `src/core/contracts.js` | Added 5 M2 contract validators (`validateOnboardingState`, `validateNextActionRecommendation`, `validateGuestSnapshot`, `validatePlanCatalogue`, `validateEntitlementSnapshot`) while keeping all 8 M1 validators intact. |
| `src/core/navigation.js` | Added `'home'` (`viewHome`) tab coordination and `onHomeTab` hook while preserving `stage`, `songbook`, `learn`, `tuner`, and audio handoff hooks. |
| `src/app/bootstrap.js` | Added the 6 new M2 namespaces to `verifyCoreArchitecture()` and updated bootstrap log message. |
| `index.html` | Loaded the 6 M2 modules via relative `./src/core/...` tags; upgraded onboarding modal with ARIA attributes, optional skippable starting focus, and guest skip button; added `Home` tab & `#viewHome` dashboard; added explicit `#guestMigrationModalBackdrop` confirmation modal; wired `QCoach.entitlements.resetEntitlementState()` on sign-out. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-2-0-m2'` and added all 6 new M2 modules to `CORE_ASSETS`. |
| `supabase/MIGRATION_INSTRUCTIONS.md` | Added Section 6 documenting the proposed M2 migration (prechecks, backfill, impact analysis, Edge Function env var names, rollback/recovery notes) with explicit DO-NOT-APPLY governance stop. |
| `tests/m1_architecture_and_instruments.test.js` | Updated two M1 assertions (module count `>= 20` and bumped `sw.js` cache regex `v7-[1-9]...`) so the full M1 regression suite validates M2 cleanly without weakening M1 checks. |

*(8 modified files total; 0 removed files.)*

---

## 3. Summary of Work Packages Implemented

- **WP A (Guest-First Onboarding):** All 6 instruments (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`) remain equal-priority and selectable without registration. Onboarding is resumable, dismissible (Escape or **Continue as Guest**), skips returning M0/M1 guests, degrades safely when `localStorage` is blocked, collects zero personal data, and labels optional choices strictly as `self_reported_preference_only`.
- **WP B (Home Dashboard & Deterministic Next Action):** `#viewHome` answers active instrument, last activity, single primary next action (`Start Learning` / `Continue Learning`), trustworthy progress snapshot (real guided drill count out of 48 per instrument + account streak + online/offline sync badge), 6-instrument quick switcher, and quick links to Learn, Songbook, Stage, and Tuner.
- **WP C (Explicit Guest-to-Account Progress Transfer):** Explicit allowlisted key inventory across all 6 instruments; deterministic content-hashed snapshot captured before auth scope change; explicit user confirmation modal (`Merge My Progress` vs `Keep Separate`); idempotent max/union conflict rules that preserve `server_verified` scorecards and stronger account state; `retry_pending` recovery on network drop; strict Guest / Account A / Account B isolation.
- **WP D (Plan Catalogue):** Versioned catalogue (`2026-12-01.v1`) using integer minor units (`priceMinorUnits: 0` for active `free`, `null` for inactive/hidden `pro`). Zero invented pricing, discounts, trials, or payment badges.
- **WP E (Secure Server-Authoritative Entitlements):** Client holds verified state strictly in volatile memory (immune to `localStorage`, URL params, and client `isPro` tampering) and fails closed on unauthenticated, offline, expired, canceled, mismatched `userId`, or backend errors. Backed by proposed `public.get_my_entitlements()` (`SECURITY DEFINER`, `set search_path = ''`) and `supabase/functions/entitlements/index.ts`.
- **WP F (Billing Boundary — Disabled):** Provider-neutral 4-method interface (`createCheckoutSession`, `verifyWebhookSignature`, `getSubscriptionStatus`, `cancelSubscription`) with `disabled_mock` adapter that returns `BILLING_DISABLED` / `WEBHOOK_DISABLED` and can never charge or grant entitlements.

---

## 4. Configuration & Environment Variable Names (Zero Secret Values)

For future server-side deployment of `supabase/functions/entitlements/index.ts` (after explicit owner approval):
- `SUPABASE_URL` — Supabase project URL
- `SUPABASE_ANON_KEY` — Supabase project anon/publishable key

No secret values, service-role keys, payment keys, or webhook secrets exist anywhere in client files, reports, or logs.

---

## 5. Automated Verification Commands, Raw Outputs & Exit Codes

All 5 commands were executed against the M2 working tree on 1 December 2026 (`Node v18.20.4`, `Python 3.11.2`):

| Command | Result | Exit Code |
|---|---|---:|
| `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | 6 syllabi + 6 packs, 216 unique songs, 0 errors | `0` |
| `python3 scripts/check_syntax_and_secrets.py` | 3 inline scripts + `sw.js` + 26 `src/` modules syntax OK; 42 client files scanned, 0 secrets | `0` |
| `node tests/m0_app_regression.test.js` | 16/16 passed | `0` |
| `node tests/m1_architecture_and_instruments.test.js` | 13/13 passed | `0` |
| `node tests/m2_ux_migration_and_entitlements.test.js` | 13/13 passed | `0` |

### Raw Verification Output
```text
Validated syllabus.json: 8 units, 60 drills across 7 panes.
Validated syllabus_bass.json: 8 units, 60 drills across 7 panes.
Validated syllabus_guitar.json: 8 units, 62 drills across 7 panes.
Validated syllabus_harmonica.json: 8 units, 60 drills across 7 panes.
Validated syllabus_harmonium.json: 8 units, 60 drills across 7 panes.
Validated syllabus_piano.json: 8 units, 60 drills across 7 panes.
Validated 6 pack(s) | 216 unique songs | 194 YouTube-synced | 0 error(s).
EXIT_CODE_PACKS=0
OK: Checked syntax of 3 inline script block(s) in index.html + sw.js + 26 src/ module(s) (0 errors).
OK: Secret scan passed across 42 client files (0 secrets/hard-coded admin credentials found).
EXIT_CODE_SYNTAX=0
=== QCoach Studio M0 Application Regression Tests ===
  ✓ Clicking a daily practice plan block does NOT mark it complete
  ✓ Abandoning or switching to an unrelated drill does NOT mark the plan block complete
  ✓ Completing launched exercise marks ONLY its associated block complete (even if learner does not pass)
  ✓ Weak-spot focus block (drill-auto-weakspot) and song milestone complete independently
  ✓ Completion on a different instrument or account does NOT complete another plan
  ✓ Launching a drill without completing does NOT call recordDailyPracticeStreak in index.html
  ✓ Qualifying completions increment streak once per local day, continue on consecutive days, and reset after a gap
  ✓ Separate accounts and guests have isolated streaks; switching all 6 instruments shares the account streak
  ✓ Legacy global streak migrates once to guest and never leaks into signed-in accounts
  ✓ Local calendar date helper respects local timezones (America/Los_Angeles vs Asia/Kolkata)
  ✓ Forged localStorage role and former bootstrap email do NOT grant admin access
  ✓ Admin access requires backend-confirmed role + matching user ID + online state; sign-out/switch resets it
  ✓ Server-verified local scorecard is not overwritten by client upsert
  ✓ Admin song approval/rejection checks both Supabase error and affected row count
  ✓ Outdated embedded QCOACH_SUPABASE_SCHEMA_SQL is removed from index.html
  ✓ All six instruments remain active in QCOACH_INSTRUMENT_PROFILES and EMBEDDED_ALL_SYLLABI_BACKUP

ALL 16/16 M0 APPLICATION REGRESSION TESTS PASSED!
EXIT_CODE_M0=0
=== QCoach Studio M1 Architecture & Six-Instrument Tests ===
  ✓ Instrument registry contains all six instruments in canonical order with active status
  ✓ Six instruments preserve distinct playing and notation models (not forced into one model)
  ✓ Every instrument can be selected and provides placement stages, exam pools, and chord/sync APIs
  ✓ All six instrument syllabus files exist on disk and pass M1.4 syllabus contract validation
  ✓ packs/manifest.json and all 6 hosted song packs pass M1.4 song & manifest contracts
  ✓ Switching instruments clears transient drill/plan/exam state with zero leakage
  ✓ Rapid instrument switching ignores stale in-flight syllabus fetch responses
  ✓ Account and six-instrument progress are strictly isolated while account streak is shared
  ✓ Fail-closed auth module rejects offline, mismatched user, and service_role keys in browser config
[QCoach:content-loader] Syllabus fetch returned non-OK for piano { url: './packs/syllabus_piano.json', status: 404 }
  ✓ Contracts reject malformed content and offline/404 syllabus fetch falls back to embedded backup
  ✓ All index.html <script src="./src/..."> modules exist, use relative paths, and boot cleanly
  ✓ Navigation coordinator switches all four primary tabs and triggers audio handoff hooks
  ✓ sw.js bumps cache version and precaches all 20 M1 modules and all 6 instrument syllabi

ALL 13/13 M1 ARCHITECTURE & SIX-INSTRUMENT TESTS PASSED!
EXIT_CODE_M1=0
=== QCoach Studio M2 UX, Migration & Entitlements Tests ===
  ✓ WP-A1: New guest can start without registration across all 6 instruments equally
  ✓ WP-A2: Onboarding dismissal, returning guest, reopen, and unavailable storage degrade safely
  ✓ WP-B1: All 6 real instrument syllabi produce valid deterministic new-learner starting actions
  ✓ WP-B2: Returning learner resumes interrupted activity or advances to next unpassed drill; offline degrades safely
  ✓ WP-B3: Navigation supports all 5 tabs (home, stage, songbook, learn, tuner) and HTML has accessibility attributes
  ✓ WP-C1: Allowlisted snapshot covers all 6 instruments and excludes secrets/tokens/config keys
  ✓ WP-C2: Empty account + non-empty guest, idempotent retry, and network failure recovery (simulated remote)
  ✓ WP-C3: Conflict rules preserve stronger account state, server_verified provenance, and malformed legacy safety
  ✓ WP-C4: Declining merge preserves guest snapshot; Account A -> Sign Out -> Account B has zero leakage
  ✓ WP-D1: Plan catalogue exposes only Free active/visible with integer minor units; pro is disabled placeholder
  ✓ WP-E1: Entitlements fail closed on tampering, offline, expired, canceled, mismatched userId, and unauthenticated
  ✓ WP-F1: Disabled mock billing adapter cannot charge, verify live webhooks, or grant entitlements
  ✓ M2-INFRA: Version 7.2.0-m2, sw.js precaches all 26 modules, and SQL/Edge Function source invariants hold

ALL 13/13 M2 UX, MIGRATION & ENTITLEMENTS TESTS PASSED!
EXIT_CODE_M2=0
```

---

## 6. Honest Limitations & Tests NOT Run in This Environment

1. **Real browser / mobile device runtime:** Not executed in this sandbox. DOM layout, visual contrast, touch-target ergonomics, and keyboard focus cycling were verified statically in HTML/CSS and via Node module tests with simulated DOM/storage.
2. **Live Google OAuth & Email Magic Link callbacks:** Not executed against live Supabase Auth. Migration and auth isolation were tested deterministically in Node using simulated remote writers/fetchers.
3. **Live PostgreSQL / pgTAP execution:** `psql`, `pg_prove`, and `deno` are not installed in this VM environment, and production Supabase is strictly read-only. Therefore `supabase/migrations/20261201180000_m2_progress_and_entitlements.sql`, `supabase/tests/m2_progress_and_entitlements.pgtap.sql`, and `supabase/functions/entitlements/index.ts` were verified by static structure/security assertions only and must be executed in an isolated non-production PostgreSQL/Supabase staging instance before any production apply.
4. **Live payment provider / checkout / webhook verification:** Intentionally disabled pending owner decisions in `M2_OWNER_DECISIONS_REQUIRED.md`.
5. **Client-side gating boundary:** Locally bundled static music packs (`packs/*.json`) are not cryptographically DRM-protected; real entitlement enforcement belongs server-side when protected backend features are introduced.

---

## 7. GitHub Pages Deployment Notes (No GitHub Writes Performed)

- All script and pack paths remain relative (`./src/...`, `./packs/...`, `./sw.js`, `./manifest.webmanifest`) so GitHub Pages subpath hosting (`https://tortoi-ship-it.github.io/qcoach-studio/`) works without root-path breaks.
- `sw.js` cache name is bumped to `qcoach-studio-v7-2-0-m2`, which automatically evicts the prior `qcoach-studio-v7-1-0-m1` cache upon service-worker activation.
- When publishing via GitHub web upload, upload the full extracted contents of `qcoach_studio_v7_2_0_m2.zip` to `main` so all 26 `src/` modules, `sw.js`, and `index.html` stay in sync, and clean up any legacy root-level duplicate files (such as a stray root `validate-packs.yml`) during publication housekeeping.

---

## 8. Deferred Owner UAT Journeys (Owner Convenience Only)

1. **Guest-First Onboarding:** Open in a fresh private window → verify all 6 instruments appear equally → pick an instrument or click **Continue as Guest (Skip)** → refresh and confirm the modal does not reappear.
2. **Home Dashboard & Next Action:** Open the **Home** tab → verify active instrument, guided drill progress, deterministic primary CTA, 6-instrument quick switcher, and offline badge when toggling airplane mode.
3. **Guest-to-Account Migration:** Complete 1 drill as a guest → sign in → confirm the migration dialog summarizes progress and allows **Merge My Progress** or **Keep Separate (Skip)** without losing guest data.
4. **Plan & Entitlement Honesty:** Verify **Home** shows **QCoach Free** active and states that paid plans/checkout are not yet configured, with no invented prices or checkout buttons.
