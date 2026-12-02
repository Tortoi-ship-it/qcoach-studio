# QCoach Studio — M3.1 File Change Inventory (`v7.3.1-m3.1`)

**Working Source Modified:** `qcoach_studio_v7_3_0_m3.zip` (`09ae4953490e472c860f2c8b6738c1af4e614253c48131bd1053fdb059e57ba5`)  
**Original Accepted Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Release:** `7.3.1-m3.1` (`M3.1`)

## Added Files
| Path | Rationale |
|---|---|
| `src/core/assessment-runtime.js` | Live M3.1 runtime integration coordinator connecting Fast-Start Placement UI, Guided Path routing, attempt-scoped Independent mode enforcement, safe shared vs exclusive mic ownership, live PCM capture, post-attempt feedback, and truthful Learn strip view model. |
| `tests/m3_1_runtime_integration_and_integrity.test.js` | 10-group application integration & data integrity test suite covering `INT-01`..`INT-27`. |
| `M3_1_IMPLEMENTATION_REPORT.md` | Summary of all 10 independent review finding resolutions. |
| `M3_1_CHANGE_INVENTORY.md` | Complete added/modified/deleted file list (this file). |
| `M3_1_ACCEPTANCE_TRACEABILITY.md` | Row-by-row mapping of `INT-01`..`INT-27` with explicit test classification. |
| `M3_1_QA_AND_TEST_REPORT.md` | Verification report with exact commands, environment, counts, and exit codes. |
| `M3_1_RAW_TEST_LOG.txt` | Verbatim raw stdout/stderr log for all 10 test suites and validators (132/132 PASS). |
| `M3_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Security, mic ownership, trust boundary, idempotency, and cloud validation report. |
| `M3_1_KNOWN_LIMITATIONS.md` | Honest disclosure of physical-device/browser UAT and acoustic limitations. |
| `M3_1_MANUAL_PUBLICATION_INSTRUCTIONS.md` | Beginner-friendly click-by-click GitHub browser upload guide for owner. |
| `M3_1_RELEASE_MANIFEST.md` | Release ID, baseline hashes, ZIP hash, and full package inventory. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/assessment-contracts.js` | Added `TASK_ASSESSMENT_RUBRICS` (calibrated per-instrument criteria & rationales across all 6 instruments) and `resolveTaskRubric()`. | Resolves Finding 6 (removes blanket universal 75 threshold). |
| `src/core/assessment-engine.js` | Removed silent 75 default; enforced explicit rubric check; sorted `qualifyingIndependentDemos` chronologically by UTC `recordedAt` before computing 2nd demo & retention date; added deterministic `eventKey` for history deduplication. | Resolves Findings 6 & 8 (`INT-15`, `INT-18`, `INT-19`, `INT-20`). |
| `src/core/assessment-store.js` | Deduplicated `dims` in `updateCompetencyProfileFromAttempt()`; made `recordAttempt()` fully idempotent with immutable conflict detection; added `boundAttemptsPreservingMastery()`, `deduplicateHistory()`, `validateCloudAssessmentPayload()`, `buildCloudAssessmentSnapshotWithQueue()`, and `acknowledgeSyncedAttemptIds()`. | Resolves Blockers 4 & 5 and Findings 7 & 8 (`INT-16`, `INT-17`, `INT-20`, `INT-21`, `INT-22`). |
| `src/core/config.js` | Updated `APP_META` to `7.3.1-m3.1` (`M3.1`), preserving `baselineReleaseId: '7.2.4-m2.3-R1.1'` and `previousWorkingReleaseId: '7.3.0-m3'`. | Release version alignment. |
| `src/app/bootstrap.js` | Added `'assessmentRuntime'` to `verifyCoreArchitecture()`. | Verifies all 33 modules at boot. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-1-m3-1'` and precached `./src/core/assessment-runtime.js`. | Offline PWA support for M3.1 runtime module. |
| `index.html` | Loaded `assessment-runtime.js`; replaced false default `Novice · Provisional` badge with `Choose a starting point`; added `#m3PostAttemptFeedbackPanel` and `#m3FastStartPlacementModal`; wired `chordListenLoop()` PCM frames, `launchInteractiveDrill()` attempt start, drill completion `finishPracticeAttempt()`, and confirmed-sync `acknowledgeSyncedAttemptIds()`. | Resolves Blockers 1, 2, 3 and Findings 7 & 9 (`INT-01..INT-14`, `INT-22`). |
| `README.md` | Updated release banner, SW cache name (`qcoach-studio-v7-3-1-m3-1`), and test commands to include M3.1 suite. | Documentation alignment. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Updated release metadata pins (`7.3.1-m3.1`, `M3.1`, `33` modules, `v7-3-1-m3-1`). | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Updated release metadata pins (`7.3.1-m3.1`, `M3.1`, `qcoach-studio-v7-3-1-m3-1`). | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Updated `APP_META.releaseId` pin to `7.3.1-m3.1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest for all delivered files. | Package integrity verification. |

## Deleted / Renamed Files
- **None.** Zero files deleted or renamed; `supabase/` and `packs/` untouched.
