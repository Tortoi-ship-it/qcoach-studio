# M5.5.1 R1 Detailed Change Inventory

**Immediate R1 Input:** `QCoach_Studio_v7.5.5_M5.5.1_Design_System_Foundation.zip` (`0734c3746be3a467d7ae2f9f6ee70a53903fed8740d8327151a97d6ff234ec1b`)  
**Verified Original M5 v1.6 Baseline:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)

## R1 File Operations Table (vs. Immediate M5.5.1 Input)

| Path | Operation | Type | Finding / Test ID | Reason |
|---|---|---|---|---|
| `src/core/ui-components.js` | Modified | Runtime | R1-01, R1-02 (`R1-T01`–`R1-T10`) | Added monotonic `intentGeneration`, serialized per-UID latest-value coalescing write queue, and explicit 3-state startup hydration (`guest` / `provisional_cached` / `confirmed_account`). |
| `index.html` | Modified | Runtime | R1-02 (`R1-T06`–`R1-T08`) | Wired `initCloudSyncOnBoot()` confirmed-user and confirmed-guest transitions cleanly into `QCoach.appearance.handleAuthIdentityChange(...)`. |
| `sw.js` | Modified | Runtime | R1-03 (`R1-T11`) | Advanced `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-5-1'` and scoped `activate` deletion strictly to superseded `qcoach-studio-*` caches. |
| `src/core/config.js` | Modified | Runtime | R1-03 (`AC-07`) | Updated `APP_META.designSystemVersion = '7.5.5-m5.5.1-r1'` and added `APP_META.serviceWorkerCacheName = 'qcoach-studio-v7-5-5-m5-5-1'`. |
| `tests/m5_5_1_r1_corrective_regression.test.js` | Added | Test | R1-01, R1-02, R1-03 (`R1-T01`–`R1-T11`) | Deterministic deferred-barrier regression suite (zero timing sleeps). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Modified | Test | R1-03 (`R1-T12`) | Updated historical `sw.js` `CACHE_NAME` assertion from `v7-5-5-m5` to `v7-5-5-m5-5-1` (no contract weakened). |
| `tests/m2_ux_migration_and_entitlements.test.js` | Modified | Test | R1-03 (`R1-T12`) | Updated historical `sw.js` `CACHE_NAME` assertion from `v7-5-5-m5` to `v7-5-5-m5-5-1` (no contract weakened). |
| `tests/m4_song_links_and_learn_ui_integration.test.js` | Modified | Test | R1-03 (`R1-T12`) | Updated historical `sw.js` `CACHE_NAME` assertion from `v7-5-5-m5` to `v7-5-5-m5-5-1` (no contract weakened). |
| `README.md` | Modified | Docs | R1-04 (`AC-08`) | Updated release identity, project layout, `sw.js` cache key, and verification commands. |
| `FILE_CHANGE_INVENTORY.md` | Modified | Docs | R1-05 (`AC-08`) | Replaced stale M2-era root inventory with truthful M5.5.1 R1 inventory. |
| `M5_5_1_ACCEPTANCE_MATRIX.md` | Added | Docs | R1-06 (`AC-08`) | Added canonical M5.5.1 acceptance matrix referenced by `M5_5_1_ACCEPTANCE_TRACEABILITY.md`. |
| `M5_5_1_R1_ACCEPTANCE_MATRIX.md` | Added | Docs | R1-06 (`AC-08`) | Added canonical R1 acceptance matrix (`AC-01`–`AC-12`). |
| `M5_5_1_R1_ACCEPTANCE_TRACEABILITY.md` | Added | Docs | R1-06 (`AC-08`) | Added full R1 traceability table with explicit evidence classifications. |
| `M5_5_1_R1_CHANGE_INVENTORY.md` | Added | Docs | `05_DELIVERY_REQUIREMENTS` | This detailed R1 change inventory. |
| `M5_5_1_R1_IMPLEMENTATION_REPORT.md` | Added | Docs | `05_DELIVERY_REQUIREMENTS` | R1 corrective implementation report. |
| `M5_5_1_R1_KNOWN_LIMITATIONS.md` | Added | Docs | `05_DELIVERY_REQUIREMENTS` | R1 known limitations and unexecuted checks. |
| `M5_5_1_R1_QA_AND_TEST_REPORT.md` | Added | Docs | `05_DELIVERY_REQUIREMENTS` | R1 QA commands, runtime versions, and test counts. |
| `M5_5_1_R1_RAW_TEST_LOG.txt` | Added | Evidence | `AC-10` | Unedited raw verification & test output log. |
| `M5_5_1_R1_RELEASE_MANIFEST.md` | Added | Docs | `AC-12` | R1 release metadata, provenance hashes, and NOT AUTHORISED status. |
| `M5_5_1_R1_SECURITY_DATA_INTEGRITY_REPORT.md` | Added | Docs | `AC-06` | R1 security, identity-isolation, and secret-scan report. |
| `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` | Added | Provenance | R1-07 (`AC-09`) | Exact verified immutable original M5 v1.6 baseline archive. |
| `CHECKSUMS_SHA256.txt` | Modified | Manifest | `AC-12` | Regenerated SHA-256 manifest covering every delivered file except itself. |

## Deleted Files
- None (`0` files deleted).

## Protected Directories & Files Verified Unchanged (vs. M5 v1.6 Baseline)
- `supabase/` (all SQL schemas, migrations, RLS, pgTAP tests, Edge Functions): **0 changes**
- `packs/` (all 6 instrument syllabi, song packs, `manifest.json`): **0 changes**
- `src/instruments/*` (all 6 instrument modules + registry): **0 changes**
- `src/core/cloud-sync.js`, `src/core/onboarding.js`, `src/core/assessment-*.js`, `src/core/achievement-*.js`, `src/core/personalised-practice.js`, `src/core/entitlements.js`, `src/core/progress-migration.js`: **0 changes**
- `.github/`: **0 changes**
