# QCoach Studio — M5.5.1 R1 Corrective Implementation Report

**Milestone:** M5.5.1 — Design System & Theme Foundation (R1 Corrective Revision)  
**Release Tag:** `7.5.5-m5.5.1-r1` (`APP_META.version = '7.5.5-m5'`, `APP_META.designSystemVersion = '7.5.5-m5.5.1-r1'`)  
**Date:** 02 December 2026  
**Immediate Input ZIP:** `QCoach_Studio_v7.5.5_M5.5.1_Design_System_Foundation.zip` (`0734c3746be3a467d7ae2f9f6ee70a53903fed8740d8327151a97d6ff234ec1b`)  
**Verified Original M5 v1.6 Baseline:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)  
**Publication Status:** **NOT AUTHORISED** (submitted for independent Architect review)

---

## 1. Resolution of Architecture Findings (R1-01 through R1-07)

### R1-01 (Critical) — Same-Identity Preference Write Race & Remote Ordering
- **Root Cause:** Previously, `setPreference()` captured only `identityEpoch` and launched independent concurrent `syncPreferenceToRemote()` calls for the same UID, allowing an older `updateUser()` to settle after a newer selection and overwrite `activeUserSnapshot`, clear the pending marker, or publish a false `synced` status.
- **Corrective Architecture (`src/core/ui-components.js`):**
  1. Added a strictly monotonic `intentGeneration` counter separate from `identityEpoch`. Every `setPreference()` and identity transition allocates a new `intentGeneration`.
  2. Implemented a **serialized per-UID latest-value coalescing write queue** (`uidQueues` + `enqueueAccountWrite()` + `drainUidQueue()`). At most **one** `getUser()`/`updateUser()` cycle is in flight per UID at any time (`maxConcurrentUpdates === 1`).
  3. Intermediate queued intents are immediately coalesced/superseded (`{ ok: false, stale: true, superseded: true, status: 'stale' }`) before dispatch.
  4. `isIntentCurrent(uid, epoch, generation)` is verified before starting, after `getUser()`, immediately before `updateUser()`, after `updateUser()`, and immediately before mutating `activeUserSnapshot`, clearing pending storage, or publishing `synced`.
  5. `retryPendingSync()` always retries the current latest `activePreference` with a fresh `intentGeneration` and never replays an obsolete value.
  6. `handleAuthIdentityChange()` immediately increments both `identityEpoch` and `intentGeneration` and invalidates all queued intents across UIDs.
- **Verification:** Deterministic deferred-barrier tests `R1-T01` through `R1-T05` in `tests/m5_5_1_r1_corrective_regression.test.js`.

### R1-02 (High) — Startup Theme Hydration & Cached Account First Paint
- **Root Cause:** Previously, `<head>` bootstrap applied the cached UID theme (`qcoach_theme_pref_v2:user:<uid>`), but `QCoach.appearance.init()` unconditionally reset `activeUserId = null` and applied the guest theme, flashing guest preference over a known cached account theme until auth hydration completed.
- **Corrective Architecture (`src/core/ui-components.js` + `index.html`):**
  1. Implemented an explicit three-state startup machine (`identityStatus`: `'guest' | 'provisional_cached' | 'confirmed_account'`).
  2. **Auth Event Order:**
     - **Phase 1 (`<head>` synchronous bootstrap):** Reads `qcoach_cached_cloud_user_v1` (visual hint only) → applies `qcoach_theme_pref_v2:user:<uid>` (else `system`) before first paint; if no hint, applies guest `qcoach_theme_pref_v2` (or one-time legacy migration).
     - **Phase 2 (`bootQCoachStudio()` → `initThemeSystem()` → `QCoach.appearance.init()`):** If a cached UID hint exists, enters `identityStatus = 'provisional_cached'`, preserving the hinted UID's cached theme without reading guest preference, with non-synced status (`'provisional'` or `'pending'`). Never treats cached UID as authentication authority.
     - **Phase 3 (`initCloudSyncOnBoot()` `getSession()`/`getUser()` and `onAuthStateChange`):**
       - Confirmed user `u` → `handleAuthIdentityChange(u)` transitions to `'confirmed_account'` and resolves `remote > same-UID cache > system` (immediately replacing any mismatched hinted UID A with confirmed UID B).
       - Confirmed no session online or `SIGNED_OUT` → clears cached user hint and calls `handleAuthIdentityChange(null)`, transitioning cleanly to `'guest'` and applying guest preference.
       - Offline / auth unavailable → retains `'provisional_cached'` visual state (no guest flash, no false `'synced'`).
- **Verification:** Deterministic VM + controller tests `R1-T06`, `R1-T07`, `R1-T08`, `R1-T09`.

### R1-03 (High) — Service Worker Cache Identity & Scoped Cleanup
- **Fix (`sw.js`, `src/core/config.js`, and 3 historical test assertions):**
  1. Advanced `sw.js` `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-5-1'` and recorded `APP_META.serviceWorkerCacheName = 'qcoach-studio-v7-5-5-m5-5-1'`.
  2. Scoped `activate` cache deletion strictly to superseded QCoach caches (`k !== CACHE_NAME && k.startsWith('qcoach-studio-')`), preserving unrelated origin caches.
  3. Updated historical `CACHE_NAME` string assertions in `tests/m2_3_unified_learn_and_onboarding.test.js`, `tests/m2_ux_migration_and_entitlements.test.js`, and `tests/m4_song_links_and_learn_ui_integration.test.js` transparently (all other M0–M5 assertions remain untouched).
- **Verification:** Service worker lifecycle VM test `R1-T11` + full 26-file regression suite.

### R1-04, R1-05, R1-06, R1-07 (Documentation & Baseline Provenance)
- **R1-04:** Updated `README.md` to reflect `v7.5.5-m5` / `M5.5.1 R1`, current `src/core/` layout, `sw.js` cache key `qcoach-studio-v7-5-5-m5-5-1`, and current test commands.
- **R1-05:** Replaced stale M2-era root `FILE_CHANGE_INVENTORY.md` with truthful R1 inventory distinguishing inherited vs. R1-modified files.
- **R1-06:** Added canonical `M5_5_1_ACCEPTANCE_MATRIX.md` and `M5_5_1_R1_ACCEPTANCE_MATRIX.md` aligned with `M5_5_1_R1_ACCEPTANCE_TRACEABILITY.md`.
- **R1-07:** Included the exact verified immutable baseline archive `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`) from the authorised M5.5.1 Developer Kit handoff, enabling verified file-level delta inspection.

---

## 2. Scope & Non-Regression Confirmation
- Zero changes to Learn, Stage, Songs, or Tuner layout/hierarchy.
- Zero changes to `supabase/` schema/migrations/RLS, `packs/`, `src/instruments/*`, `src/core/cloud-sync.js`, `src/core/onboarding.js`, assessment engines, personalised practice, or M5 achievement rules.
- Zero new external/paid dependencies; zero secrets found across 54 client files.
