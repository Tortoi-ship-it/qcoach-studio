# M5.5.1 R1.1 Detailed Change Inventory

**Authorised R1 Input ZIP:** `QCoach_Studio_v7.5.5_M5.5.1_R1_Design_System_Foundation.zip` (`d82c2a31f98202666b1040e739fbbdb72e355fe4b8ccb25ac80bd3c17abee566`)  
**Verified Original M5 v1.6 Baseline:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)

## R1.1 File Operations Table (vs. Authorised R1 Input)

| Path | Operation | Type | Finding / Test ID | Reason |
|---|---|---|---|---|
| `src/core/ui-components.js` | Modified | Runtime | R1-08 (`R1-T12`, `R1-T13`, `R1-T14`) | Fixed `handleAuthIdentityChange()` reconciliation precedence so a valid same-UID pending preference takes precedence over stale remote metadata, clears pending only on verified equality or acknowledged serialized-queue upload, and discards stale hydrations on newer intents. |
| `src/core/config.js` | Modified | Runtime | `R11-AC09` | Updated `APP_META.designSystemVersion` from `'7.5.5-m5.5.1-r1'` to `'7.5.5-m5.5.1-r1.1'`. |
| `tests/m5_5_1_r1_corrective_regression.test.js` | Modified | Test | R1-08 (`R1-T12`, `R1-T13`, `R1-T14`) | Added deterministic deferred-barrier tests `R1-T12` (pending conflict), `R1-T13` (pending matches remote), and `R1-T14` (stale hydration vs. newer intent race). |
| `README.md` | Modified | Docs | `R11-AC09` | Updated release tag line to `7.5.5-m5.5.1-r1.1` while preserving `PUBLICATION NOT AUTHORISED`. |
| `FILE_CHANGE_INVENTORY.md` | Modified | Docs | `R11-AC09` | Updated root inventory to include M5.5.1 R1.1 changes and inherited R1/M5.5.1 history. |
| `M5_5_1_R1_1_IMPLEMENTATION_REPORT.md` | Added | Docs | `06_DELIVERY_AND_PROVENANCE` | R1.1 reconciliation design, reproduction record, and pending-marker invariant. |
| `M5_5_1_R1_1_ACCEPTANCE_MATRIX.md` | Added | Docs | `R11-AC09` | Canonical R1.1 acceptance matrix (`R11-AC01`–`R11-AC10`). |
| `M5_5_1_R1_1_ACCEPTANCE_TRACEABILITY.md` | Added | Docs | `R11-AC09` | R1.1 traceability matrix with explicit evidence labels. |
| `M5_5_1_R1_1_CHANGE_INVENTORY.md` | Added | Docs | `06_DELIVERY_AND_PROVENANCE` | This detailed R1.1 file change inventory. |
| `M5_5_1_R1_1_KNOWN_LIMITATIONS.md` | Added | Docs | `06_DELIVERY_AND_PROVENANCE` | R1.1 known limitations and unexecuted verification checks. |
| `M5_5_1_R1_1_QA_AND_TEST_REPORT.md` | Added | Docs | `R11-AC08` | R1.1 verification commands, runtime versions, exit codes, and test counts. |
| `M5_5_1_R1_1_RAW_TEST_LOG.txt` | Added | Evidence | `R11-AC08` | Unedited raw output from all executed verification commands. |
| `M5_5_1_R1_1_RELEASE_MANIFEST.md` | Added | Docs | `R11-AC10` | R1.1 release metadata, provenance hashes, and `PUBLICATION NOT AUTHORISED` status. |
| `M5_5_1_R1_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Added | Docs | `R11-AC06`, `R11-AC07` | R1.1 security, identity isolation, metadata preservation, and secret-scan verification. |
| `CHECKSUMS_SHA256.txt` | Modified | Manifest | `R11-AC09`, `R11-AC10` | Regenerated SHA-256 manifest covering every delivered file except itself. |

## Deleted Files
- None (`0` files deleted).

## Protected Directories & Files Verified Unchanged (vs. R1 Input & M5 v1.6 Baseline)
- `supabase/` (SQL schemas, migrations, RLS, pgTAP tests, Edge Functions): **0 changes**
- `packs/` (all 6 instrument syllabi, song packs, `manifest.json`): **0 changes**
- `src/instruments/*` (all 6 instrument modules + registry): **0 changes**
- `src/core/cloud-sync.js`, `src/core/onboarding.js`, `src/core/assessment-*.js`, `src/core/achievement-*.js`, `src/core/personalised-practice.js`, `src/core/entitlements.js`, `src/core/progress-migration.js`: **0 changes**
- `index.html`, `sw.js`, `src/app/bootstrap.js`: **0 changes in R1.1** (inherited intact from R1)
- `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip`: **preserved byte-identical** (`947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73`)
- `.github/`: **0 changes**
