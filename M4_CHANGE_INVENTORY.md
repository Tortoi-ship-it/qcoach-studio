# QCoach Studio — M4 Change Inventory (`7.4.1-m4`)

**Working Source Baseline (Correction Starting Point):** `7.4.0-m4` (`ffb5a196bc1e5f4861ce206ea432ac025af657d2289e3b6f9e17b39d985e78f5`)  
**Last Accepted Milestone Baseline:** `7.3.2.2-m3.2.1.2` (`8589a6ce25a398103c6fa5a7be18a3c2f723b177e2c84ef78f181b4a763a918d`)  
**Candidate Resubmission:** `7.4.1-m4`

---

## 1. Exact Changes Relative to `7.4.0-m4` Working Source

### Added Files (1)
| # | Path | Reason |
|---|---|---|
| 1 | `tests/m4_c01_sibling_tier_bpm_regression.test.js` | Targeted C-01 regression suite testing sibling-tier substitution across all 6 real instrument syllabi, real `index.html` Learn UI launch metadata (tier change vs no tier change), and timing-metadata BPM gating. |

### Modified Files (23 — 22 project/report files + regenerated `CHECKSUMS_SHA256.txt`)
| # | Path | Reason |
|---|---|---|
| 1 | `src/core/personalised-practice.js` | C-01 fix: resolve sibling-tier substitution before BPM calculation, safely resolve `paneKey` from syllabus index, suppress BPM override when `drillSubstituted === true`, set `sourceBpm` to substituted drill's authoritative BPM, expose `originalDrillId`/`finalDrillId`/`drillSubstituted`/`bpmSuppressionReason`, bump `engineVersion` to `m4.0.1`. |
| 2 | `index.html` | C-01 UI launch & badge guard: apply `suggestedBpm` only when `!diff.drillSubstituted && (!diff.finalDrillId || diff.finalDrillId === b.drill.id)`; pass `storage` explicitly to `buildPersonalisedPracticePlan()`. |
| 3 | `src/core/config.js` | Updated `APP_META.version` and `APP_META.releaseId` to `'7.4.1-m4'`. |
| 4 | `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-4-1-m4'`. |
| 5 | `M4_MANUAL_PUBLICATION_INSTRUCTIONS.md` | C-02 fix: separated Stage 1 Local QA, Stage 2 Isolated Review Deployment, and Stage 3 Production / `main` Publication (gated on independent acceptance + explicit owner approval). |
| 6 | `docs/M4_ARCHITECTURE_AND_CONTRACTS.md` | Documented C-01 sibling-tier BPM suppression invariant and updated candidate version to `7.4.1-m4`. |
| 7 | `README.md` | Updated candidate release label to `7.4.1-m4` and service worker cache name to `qcoach-studio-v7-4-1-m4`. |
| 8 | `M4_IMPLEMENTATION_REPORT.md` | Documented C-01 and C-02 fixes for `7.4.1-m4`. |
| 9 | `M4_CHANGE_INVENTORY.md` | Updated exact one-file-per-row added/modified/removed inventory (this file). |
| 10 | `M4_ACCEPTANCE_TRACEABILITY.md` | Added C-01 and C-02 traceability rows and updated test evidence references. |
| 11 | `M4_QA_AND_TEST_REPORT.md` | Recorded all 17 JS suites (`177/177` cases), pack validation, syntax/secret scan, and unexecuted checks. |
| 12 | `M4_RAW_TEST_LOG.txt` | Regenerated unedited raw stdout/stderr and exit codes for all 17 JS suites + validators. |
| 13 | `M4_SECURITY_DATA_INTEGRITY_REPORT.md` | Updated candidate version to `7.4.1-m4` and confirmed zero SQL/pack/M3 changes. |
| 14 | `M4_KNOWN_LIMITATIONS.md` | Updated candidate version to `7.4.1-m4`. |
| 15 | `M4_MANUAL_UAT_GUIDE.md` | Updated candidate version to `7.4.1-m4` and added C-01 sibling-tier BPM check. |
| 16 | `M4_RELEASE_MANIFEST.md` | Updated candidate version, baseline hashes, file count, and checksum count. |
| 17 | `tests/m2_3_r1_preference_isolation.test.js` | Updated releaseId alignment assertion from `7.4.0-m4` to `7.4.1-m4`. |
| 18 | `tests/m2_3_unified_learn_and_onboarding.test.js` | Updated version and SW cache alignment assertions from `7.4.0-m4` / `qcoach-studio-v7-4-0-m4` to `7.4.1-m4` / `qcoach-studio-v7-4-1-m4`. |
| 19 | `tests/m2_ux_migration_and_entitlements.test.js` | Updated version and SW cache alignment assertions from `7.4.0-m4` / `qcoach-studio-v7-4-0-m4` to `7.4.1-m4` / `qcoach-studio-v7-4-1-m4`. |
| 20 | `tests/m3_2_1_1_progression_repetition_duration.test.js` | Updated releaseId alignment assertion from `7.4.0-m4` to `7.4.1-m4`. |
| 21 | `tests/m3_2_1_2_chord_classification_integration.test.js` | Updated releaseId alignment assertion from `7.4.0-m4` to `7.4.1-m4`. |
| 22 | `tests/m4_song_links_and_learn_ui_integration.test.js` | Updated version and SW cache alignment assertions from `7.4.0-m4` / `qcoach-studio-v7-4-0-m4` to `7.4.1-m4` / `qcoach-studio-v7-4-1-m4`. |
| 23 | `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest covering all 178 delivered files (excluding `CHECKSUMS_SHA256.txt` itself). |

### Removed Files (0)
None.

---

## 2. Unchanged Protected Areas (Verified vs `7.3.2.2-m3.2.1.2` and `7.4.0-m4`)
- `packs/*` — Zero changes to any syllabus or song pack.
- `supabase/*` — Zero SQL/migration/Edge Function changes.
- `src/core/assessment-*.js` — Zero changes to M3 assessment logic, audio analysis, rubrics, confidence, provenance, or mastery/retention state machine.
- `src/instruments/*` — Zero changes to six-instrument definitions.
