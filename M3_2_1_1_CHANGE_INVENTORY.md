# QCoach Studio — M3.2.1.1 File Change Inventory (`v7.3.2.1-m3.2.1.1`)

**Working Baseline Modified:** `qcoach_studio_v7_3_2_1_m3_2_1.zip` (`a2cc26df39c315f598c7eb055a2e3c44da4369d807b475b866f85af3b3031bce`)  
**Release:** `7.3.2.1-m3.2.1.1` (`M3.2.1.1`)

## Added Files
| Path | Rationale |
|---|---|
| `tests/m3_2_1_1_progression_repetition_duration.test.js` | Comprehensive unit, synthetic-audio, and real-path integration test suite (11 tests covering C03–C27 and all 12 required scenarios from the M3.2.1.1 Developer Brief). |
| `M3_2_1_1_IMPLEMENTATION_REPORT.md` | Root-cause analysis and architecture summary for M3.2.1.1. |
| `M3_2_1_1_CHANGE_INVENTORY.md` | Complete added/modified/deleted file list (this file). |
| `M3_2_1_1_ACCEPTANCE_TRACEABILITY.md` | Row-by-row traceability for requirements C01–C30 with exact evidence paths. |
| `M3_2_1_1_QA_AND_TEST_REPORT.md` | Verification report separating automated tests, static checks, synthetic audio simulations, actual app-path tests, manual UAT, and live cloud verification. |
| `M3_2_1_1_RAW_TEST_LOG.txt` | Verbatim raw stdout/stderr log, exit codes, and totals for all 13 JS test suites (154/154 tests) and 4 static/archive validators. |
| `M3_2_1_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Transient audio, dependency, secret, account/instrument/session isolation, and governance verification report. |
| `M3_2_1_1_KNOWN_LIMITATIONS.md` | Candid disclosure of provisional heuristic tolerances, synthetic vs real acoustic limits, and unperformed manual/live checks. |
| `M3_2_1_1_MANUAL_UAT_GUIDE.md` | Optional later owner manual browser & physical instrument UAT guide (not a prerequisite for continued development). |
| `M3_2_1_1_RELEASE_MANIFEST.md` | Release ID, verified baseline SHA-256, packaging convention, and complete file inventory. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/assessment-contracts.js` | Added `PROGRESSION_TIMING_TOLERANCES`, `parseMeterMetadata()`, `buildExpectedProgressionTarget()`; removed silent `'4/4'` meter invention; attached explicit `expectedProgressionTarget` and `timingProvenance` in `normalizeDrillToTaskSpec()`. | C03–C06, C20, C24. |
| `src/core/assessment-audio.js` | Added `segmentObservedChordEvents()` and `hasUnrearticulatedSustainedRepeat()`; replaced adjacent-duplicate-collapsing logic in `assessChordProgression()` with full occurrence preservation, `windowId` deduplication, re-articulation boundary rules, duration tolerance enforcement, strict extra-event rejection (`maxExtraUnmatchedEvents: 0`), and honest `unassessable` fallbacks. | C03, C07–C23. |
| `src/core/assessment-runtime.js` | Added `windowId` deduplication (`seenWindowIds`), bounded `startMs`/`endMs`/`durationMs`/`rms`/`rearticulationDetected` window summaries, bounded `progressionWindowSummaries` (max 256 scalar entries, zero raw PCM), and updated `aggregateWindowSummaries()` + `finishPracticeAttempt()` for `expectedProgressionTarget`. | C07–C10, C15, C18, C25, C26. |
| `index.html` | Updated `feedLivePcmFrame()` call in `chordListenLoop` to pass `windowId`, inter-onset `durationMs`, `rearticulationDetected: Boolean(isStrumOnset)`, and `boundaryType`. | C07, C08, C10, C25. |
| `src/core/config.js` | Updated `APP_META` to `7.3.2.1-m3.2.1.1` (`M3.2.1.1`, `previousWorkingReleaseId: '7.3.2-m3.2.1'`). | Release identity alignment. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-2-1-m3-2-1-1'`. | Offline PWA cache invalidation for updated core files. |
| `README.md` | Updated release banner, SW cache name, and local test command list to include `m3_2_1_1_progression_repetition_duration.test.js`. | Documentation alignment. |
| `tests/m1_architecture_and_instruments.test.js` | Generalized `CACHE_NAME` regex from 3-segment to multi-segment version (`v7-[1-9]\d*(?:-\d+)+-m...`). | Supports `v7-3-2-1-m3-2-1-1` without weakening M1+ cache check. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Aligned release version/milestone/SW cache pin to `7.3.2.1-m3.2.1.1` / `M3.2.1.1` / `qcoach-studio-v7-3-2-1-m3-2-1-1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Aligned release version/milestone/SW cache pin to `7.3.2.1-m3.2.1.1` / `M3.2.1.1` / `qcoach-studio-v7-3-2-1-m3-2-1-1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Aligned `releaseId` pin to `7.3.2.1-m3.2.1.1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest for all delivered files (excluding `CHECKSUMS_SHA256.txt` itself). | C30 package integrity verification. |

## Deleted / Renamed Files
- **None.** All prior milestone reports, test suites, `packs/`, and `supabase/` files are retained intact and unmodified.
