# QCoach Studio — M3.2 File Change Inventory (`v7.3.2-m3.2`)

**Working Baseline Modified:** `qcoach_studio_v7_3_1_m3_1.zip` (`564de238d7c1265c1579e411c65b0b3c3909fa3589615b962454cc384ebe1512`)  
**Original Accepted Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Release:** `7.3.2-m3.2` (`M3.2`)

## Added Files
| Path | Rationale |
|---|---|
| `tests/m3_2_fidelity_and_live_harness.test.js` | WP7 live app-handler `vm` DOM integration harness exercising real `index.html` click/aid/interruption listeners, real 6-instrument `packs/syllabus*.json` drills, multi-window PCM capture, onset/beat-grid wiring, session rotation, and provisional rubric checks (`M32-01..M32-26`). |
| `M3_2_IMPLEMENTATION_REPORT.md` | Resolution summary for WP1–WP8. |
| `M3_2_CHANGE_INVENTORY.md` | Complete added/modified/deleted inventory (this file). |
| `M3_2_ACCEPTANCE_TRACEABILITY.md` | Row-by-row traceability for `M32-01`..`M32-33` with explicit test categories. |
| `M3_2_QA_AND_TEST_REPORT.md` | Test execution report separating unit, integration, synthetic PCM, static scan, and unperformed categories. |
| `M3_2_RAW_TEST_LOG.txt` | Verbatim raw stdout/stderr log for all 11 test suites and validators (140/140 PASS). |
| `M3_2_SECURITY_DATA_INTEGRITY_REPORT.md` | Transient audio bounds, trust boundaries, selective queue ack, and zero-DB-change verification. |
| `M3_2_KNOWN_LIMITATIONS.md` | Honest disclosure of provisional rubric heuristics, physical mic UAT, and device limitations. |
| `M3_2_MANUAL_UAT_GUIDE.md` | Step-by-step owner manual UAT and click-by-click GitHub browser upload guide. |
| `M3_2_RELEASE_MANIFEST.md` | Release ID, baseline hashes, ZIP SHA-256, and complete package inventory. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/assessment-contracts.js` | Added `buildExpectedBeatGridMs()`, `normalizeDrillToTaskSpec()`, `BASS_ROOT_NOTE_MAP`, and `calibrationStatus: 'provisional_heuristic'` on all task rubrics. | WP3, WP4, WP8 (`M32-11`, `M32-13..15`, `M32-26`). |
| `src/core/assessment-placement.js` | Allowed honest `self_check` branching while enforcing `placementStatus: 'provisional'`, `placementConfidence: 'low'`, `provenanceClass: 'self_check'`, and `isIndependentMastery: false`. | WP1 (`M32-01..05`). |
| `src/core/assessment-audio.js` | Enforced minimum window length for Bass low fundamentals (`preferLowFundamental`, `halfLen <= ceil(sr / minHz)` -> `unassessable`). | WP2 (`M32-08`). |
| `src/core/assessment-runtime.js` | Added bounded multi-window incremental PCM capture & median aggregation, onset+duration+beat-grid rhythm evaluation over elapsed span, real `index.html` `state` Independent Mode enforcement & restoration, `cancelOrInterruptAttempt()`, and 30-min idle practice-session rotation. | WP2, WP3, WP4, WP5, WP6 (`M32-06..25`). |
| `src/core/config.js` | Updated `APP_META` to `7.3.2-m3.2` (`M3.2`), preserving `baselineReleaseId: '7.2.4-m2.3-R1.1'` and `previousWorkingReleaseId: '7.3.1-m3.1'`. | Release alignment. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-2-m3-2'`. | Offline PWA cache alignment. |
| `index.html` | Fixed placement buttons to submit `self_check`/`low`/`null`; moved `feedLivePcmFrame()` after `isStrumOnset` with onset+duration; passed capo/notation context to `beginPracticeAttempt()`; wired real mid-attempt aid listeners, tab-navigation interruption/restore, and `visibilitychange` session check. | WP1, WP2, WP3, WP4, WP5, WP6. |
| `README.md` | Updated release banner (`v7.3.2-m3.2`), SW cache name, and test commands. | Documentation alignment. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Updated release metadata pins to `7.3.2-m3.2` / `M3.2` / `v7-3-2-m3-2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Updated release metadata pins to `7.3.2-m3.2` / `M3.2` / `qcoach-studio-v7-3-2-m3-2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Updated `APP_META.releaseId` pin to `7.3.2-m3.2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest for all delivered files. | Package integrity verification. |

## Deleted / Renamed Files
- **None.** Zero files deleted or renamed; `supabase/` and `packs/` untouched.
