# QCoach Studio — M5.5.1 R1.1 Corrective Implementation Report

**Milestone:** M5.5.1 — Design System & Theme Foundation (R1.1 Corrective Revision)  
**App Version (`APP_META.version`):** `7.5.5-m5`  
**Design System Version (`APP_META.designSystemVersion`):** `7.5.5-m5.5.1-r1.1`  
**Service Worker Cache Key (`sw.js`):** `qcoach-studio-v7-5-5-m5-5-1`  
**Date:** 03 December 2026  
**Authorised R1 Input ZIP:** `QCoach_Studio_v7.5.5_M5.5.1_R1_Design_System_Foundation.zip` (`d82c2a31f98202666b1040e739fbbdb72e355fe4b8ccb25ac80bd3c17abee566`)  
**Verified Original M5 v1.6 Baseline:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)  
**Publication Status:** **PUBLICATION NOT AUTHORISED — ARCHITECT REVIEW REQUIRED**

---

## 1. Defect Reproduced & Corrected (R1-08)

### Reproduction Before Fix
Before modifying `src/core/ui-components.js`, deterministic test `R1-T12` was added to `tests/m5_5_1_r1_corrective_regression.test.js` with Account A holding local UID cache `bright` + pending marker `bright`, and confirmed Supabase auth returning stale remote `dark`. Executing against unmodified R1 immediately reproduced R1-08:
- `AssertionError: Stale remote Dark must NOT overwrite pending Bright (actual: 'dark', expected: 'bright')`

### Root Cause
In R1, `handleAuthIdentityChange()` evaluated `remoteFromSession` and `freshRemote` **before** checking `readAccountPendingSync(uid, storage)`, allowing stale remote metadata to overwrite the user's latest unsynced local preference and clear the pending marker merely because `getUser()` succeeded.

### R1.1 Reconciliation Precedence & Invariant (`src/core/ui-components.js`)
For a confirmed authenticated UID `U`, `handleAuthIdentityChange()` now reconciles strictly in this order:
1. **Valid pending local preference `P` strictly scoped to confirmed UID `U`** (`readAccountPendingSync(uid, storage)` — authoritative latest local intent).
2. **Otherwise, valid confirmed remote preference `R`** from `user_metadata.qcoach_preferences.appearance.themePreference`.
3. **Otherwise, valid same-UID local cache** (`readAccountCachedPreference(uid, storage)`).
4. **Otherwise, `system` default.**

### Pending-Marker Clearing Invariant
A pending marker for UID `U` is **never** cleared merely because `getUser()` succeeded or remote metadata exists. It is cleared **only** when all of the following hold:
- Confirmed identity is still `U` with matching `identityEpoch` and `intentGeneration` (`isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)`).
- Either:
  - Explicit same-UID equality verification confirms `freshRemote === P` (and the stored pending record still matches `P` and `generation`), in which case the matching pending record is cleared with **zero redundant `updateUser()` calls** (`R1-T13`); OR
  - `freshRemote !== P` (stale or absent), in which case `P` and its pending marker are preserved and `P` is uploaded through the **existing R1 serialized per-UID latest-value write queue** (`enqueueAccountWrite()`), clearing the pending marker and publishing `synced` **only** after `updateUser()` succeeds and passes post-await freshness checks (`R1-T12`).
- If a user selects a newer preference (`G+1`) while `getUser()` hydration (`G`) is in flight, the stale hydration detects `!isIntentCurrent(uid, capturedEpoch, capturedHydrationGen)` immediately after `await` and discards its result without mutating UI, cache, pending marker, or sync state (`R1-T14`).

---

## 2. Preserved R1 & M0–M5 Guarantees
- Reused the existing R1 per-UID serialized latest-value write queue (`maxConcurrentUpdates === 1`), monotonic `intentGeneration`, `identityEpoch`, `guest`/`provisional_cached`/`confirmed_account` startup state machine, and `user_metadata` deep-safe merge.
- Zero changes to `index.html`, `sw.js`, `supabase/`, `packs/`, `src/instruments/*`, `src/core/cloud-sync.js`, `src/core/onboarding.js`, assessment engines, personalised practice, M5 achievements, or any existing M0–M5 tests.
