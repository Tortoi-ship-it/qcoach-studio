# M5.5.1 Change Inventory

**Baseline:** `QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)  
**Scope:** M5.5.1 — Design System & Theme Foundation only

## Modified Files (4)

| File | Reason for Change |
|---|---|
| `src/core/ui-components.js` | Added centralized `QCoach.appearance` subsystem (canonical 4-mode preference enum, `system` default, live `matchMedia` tracking, one-time legacy migration, guest/account storage isolation, UID-scoped resilience cache, Supabase Auth `user_metadata` merge sync, monotonic `identityEpoch` race guard, offline retry). Preserved `QCoach.ui.escapeHtml` and `syncInstrumentButtons` unchanged. |
| `src/core/config.js` | Added `APP_META.designSystemMilestone = 'M5.5.1'`, `APP_META.designSystemVersion = '7.5.5-m5.5.1'`, and `STORAGE_KEYS` entries for `themePreferenceV2`, `themePreferenceLegacy`, `themeAccountCachePrefix`, and `themeAccountPendingPrefix`. Preserved all existing keys and M5 version constants. |
| `src/app/bootstrap.js` | Added `'appearance'` to `requiredNamespaces` in `verifyCoreArchitecture()` so shell startup verifies the centralized appearance subsystem alongside all 6 instruments. |
| `index.html` | Added synchronous zero-flash theme bootstrap in `<head>`; added `<style id="qcoachDesignTokens">` semantic tokens for Light, Dark, and Bright; updated `<style id="qcoachThemeStyles">` to consume semantic tokens with musical SVG readability, `:focus-visible`, and `prefers-reduced-motion`; removed legacy persistent `#btnQuickThemeCycle` from `#zoneHeader`; upgraded Settings Display Theme to accessible `Appearance` radiogroup (`System`, `Light`, `Dark`, `Bright`) with Settings-only sync status and retry button; wired `initThemeSystem()`, `applyThemePreference()`, and `onAuthStateChange` to `QCoach.appearance`. |

## Added Files (8)

| File | Reason for Addition |
|---|---|
| `tests/m5_5_1_design_system_and_theme_foundation.test.js` | Comprehensive automated unit/mock/VM test suite covering T-01 through T-19 and zero-flash head bootstrap. |
| `M5_5_1_IMPLEMENTATION_REPORT.md` | M5.5.1 architecture, token/contrast table, sync contract, verification summary, and deviations. |
| `M5_5_1_CHANGE_INVENTORY.md` | Exact added/modified/deleted file inventory and out-of-scope verification. |
| `M5_5_1_ACCEPTANCE_TRACEABILITY.md` | Full T-01 through T-23 traceability matrix with explicit evidence labels. |
| `M5_5_1_KNOWN_LIMITATIONS.md` | Honest record of environment-blocked checks and remaining manual UAT items. |
| `M5_5_1_MANUAL_REVIEW_GUIDE.md` | Step-by-step owner/architect verification and manual GitHub publication guide. |
| `M5_5_1_TEST_PLAN_AND_RESULTS.md` | Exact commands, exit codes, executed vs. unexecuted tests, and dependency/secret scan results. |
| `M5_5_1_RAW_TEST_LOG.txt` | Unedited raw terminal output from pack validation, syntax/secret scan, and all 25 test suites. |

## Updated Manifest (1)

| File | Reason for Update |
|---|---|
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest covering all files in the complete returned M5.5.1 package. |

## Deleted Files (0)

None.

## Untouched Boundary Verification

- `supabase/` (schema, migrations, RLS, pgTAP, Edge Functions): **0 files modified or added.**
- `packs/` (6 instrument syllabi + songbook): **0 files modified.**
- `src/instruments/*`: **0 files modified.**
- `src/core/cloud-sync.js`, `src/core/onboarding.js`, `src/core/assessment-*.js`, `src/core/achievement-*.js`, `src/core/personalised-practice.js`, `src/core/entitlements.js`: **0 files modified.**
- Existing `tests/m0_*.test.js` through `tests/m5_*.test.js` (24 files): **0 files modified.**
- `.github/`: **0 files modified.**
