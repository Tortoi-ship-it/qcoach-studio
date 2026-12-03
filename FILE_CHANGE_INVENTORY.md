> **HISTORICAL RECORD ONLY (M5.5.1 R1.1):** This file is retained as the historical root change inventory from the accepted `M5.5.1 R1.1` design-system milestone and does **not** represent the current `M5.5.3 R1.1` source delta.  
> For the current `M5.5.3 R1.1` source delta reconciled against the initial `M5.5.3` return, see **`M5_5_3_R1_1_CHANGE_INVENTORY.md`**.

# QCoach Studio — Root File Change Inventory (`M5.5.1 R1.1` / `7.5.5-m5.5.1-r1.1`)

**Date:** 03 December 2026  
**Original Authorised Baseline:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)  
**Authorised R1 Input:** `QCoach_Studio_v7.5.5_M5.5.1_R1_Design_System_Foundation.zip` (`d82c2a31f98202666b1040e739fbbdb72e355fe4b8ccb25ac80bd3c17abee566`)

For the full R1.1 per-requirement table, see `M5_5_1_R1_1_CHANGE_INVENTORY.md`.

## Modified in M5.5.1 R1.1 (vs. Authorised R1 Input)
- `src/core/ui-components.js` — Runtime: Fixed `R1-08` in `handleAuthIdentityChange()` so a valid same-UID pending preference takes precedence over stale remote metadata, clears pending only after explicit same-UID equality verification or acknowledged serialized-queue upload, and discards stale hydrations on newer intents.
- `src/core/config.js` — Runtime: Updated `APP_META.designSystemVersion` to `'7.5.5-m5.5.1-r1.1'`.
- `tests/m5_5_1_r1_corrective_regression.test.js` — Test: Added deterministic barrier tests `R1-T12`, `R1-T13`, and `R1-T14`.
- `README.md` — Docs: Updated release tag line to `7.5.5-m5.5.1-r1.1` (preserving `NOT AUTHORISED`).
- `FILE_CHANGE_INVENTORY.md` — Docs: Updated root inventory for M5.5.1 R1.1.
- `CHECKSUMS_SHA256.txt` — Manifest: Regenerated SHA-256 checksums for every delivered file except itself.

## Added in M5.5.1 R1.1
- `M5_5_1_R1_1_IMPLEMENTATION_REPORT.md`
- `M5_5_1_R1_1_ACCEPTANCE_MATRIX.md`
- `M5_5_1_R1_1_ACCEPTANCE_TRACEABILITY.md`
- `M5_5_1_R1_1_CHANGE_INVENTORY.md`
- `M5_5_1_R1_1_KNOWN_LIMITATIONS.md`
- `M5_5_1_R1_1_QA_AND_TEST_REPORT.md`
- `M5_5_1_R1_1_RAW_TEST_LOG.txt`
- `M5_5_1_R1_1_RELEASE_MANIFEST.md`
- `M5_5_1_R1_1_SECURITY_DATA_INTEGRITY_REPORT.md`

## Inherited Unchanged from M5.5.1 / R1
- `index.html`, `sw.js`, `src/app/bootstrap.js`, `tests/m5_5_1_design_system_and_theme_foundation.test.js`, `M5_5_1_*.md`, `M5_5_1_R1_*.md`, `M5_5_1_*RAW_TEST_LOG.txt`, and `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip`.

## Protected Boundaries Confirmed Unchanged (vs. M5 v1.6 Baseline)
- `supabase/` (all SQL schemas, migrations, RLS, pgTAP, Edge Functions): **0 changes**
- `packs/`: **0 changes**
- `src/instruments/*`: **0 changes**
- `src/core/cloud-sync.js`, `src/core/onboarding.js`, `src/core/assessment-*.js`, `src/core/achievement-*.js`, `src/core/personalised-practice.js`, `src/core/entitlements.js`: **0 changes**
- `.github/`: **0 changes**
- Deleted files: **0**
