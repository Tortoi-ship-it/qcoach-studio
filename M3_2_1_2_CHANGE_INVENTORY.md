# QCoach Studio — M3.2.1.2 File Change Inventory (`v7.3.2.2-m3.2.1.2`)

**Working Baseline Modified:** `qcoach_studio_v7_3_2_1_1_m3_2_1_1.zip` (`12ef5a9f2b85bc677017ec0a46173018c58cdbd19bb1680a5eec757b1c95b3bd`)  
**Release:** `7.3.2.2-m3.2.1.2` (`M3.2.1.2`)

## Added Files
| Path | Rationale |
|---|---|
| `tests/m3_2_1_2_chord_classification_integration.test.js` | End-to-end and unit verification suite (8 tests covering A02–A31 and all 15 mandatory scenarios from the M3.2.1.2 Developer Brief). |
| `M3_2_1_2_IMPLEMENTATION_REPORT.md` | Root-cause analysis and architecture summary for M3.2.1.2. |
| `M3_2_1_2_CHANGE_INVENTORY.md` | Complete added/modified/deleted file list (this file). |
| `M3_2_1_2_ACCEPTANCE_TRACEABILITY.md` | Row-by-row traceability for A01–A43 with exact evidence paths. |
| `M3_2_1_2_QA_AND_TEST_REPORT.md` | Verification report separating automated/unit, static, synthetic PCM, real app-path, manual UAT, and live cloud verification. |
| `M3_2_1_2_RAW_TEST_LOG.txt` | Verbatim stdout/stderr, commands, exit codes, and totals across all 14 JS test suites (162/162 tests) and 4 static/archive validators. |
| `M3_2_1_2_SECURITY_DATA_INTEGRITY_REPORT.md` | Privacy, raw-audio non-retention, secret scan, dependency, isolation, and governance report. |
| `M3_2_1_2_KNOWN_LIMITATIONS.md` | Candid disclosure of chroma-only acoustic limits, provisional heuristics, and unperformed physical/live UAT. |
| `M3_2_1_2_MANUAL_UAT_GUIDE.md` | Optional later owner browser/instrument UAT checklist. |
| `M3_2_1_2_RELEASE_MANIFEST.md` | Release ID, verified baseline SHA-256, checksum convention, and package summary. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/assessment-contracts.js` | Added `SUPPORTED_CHORD_QUALITIES`, `INSTRUMENT_CHORD_VOCABULARIES`, `canonicalizeChordSymbol()`, and `buildCandidateChordVocabulary()`; attached task-bound `candidateChords`, `candidateVocabulary`, `unsupportedChords`, and `candidateCoverageComplete` in `normalizeDrillToTaskSpec()`. | A02–A06, A16, A17, A22–A25. |
| `src/core/assessment-audio.js` | Added `'6'` and `'m6'` to `CHORD_INTERVALS`; removed silent fallback coercion in `parseChordPitchClasses()`; hardened `matchChordFromChroma()` (reject target-only `<2` candidates, reject unsupported chord symbols, enforce `margin < 0.04` ambiguity even when target is best); updated `assessInstrumentAttempt()` to expose distinct score/margin/ambiguity fields and use propagated instrument-specific candidates. | A04–A06, A09–A15, A18–A21. |
| `src/core/assessment-runtime.js` | Bound `taskId`, `instrumentId`, and `candidateCount` onto window summaries; added `unsupportedChords` / `candidateCoverageComplete === false` formative fallback and active `taskId`/`instrumentId` window filtering in `aggregateWindowSummaries()`. | A06–A08, A25, A26, A30, A31. |
| `src/core/config.js` | Updated `APP_META` to `7.3.2.2-m3.2.1.2` (`M3.2.1.2`, `previousWorkingReleaseId: '7.3.2.1-m3.2.1.1'`). | Release identity alignment. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-2-2-m3-2-1-2'`. | A36 PWA cache invalidation for updated core modules. |
| `README.md` | Updated release banner, SW cache name, and local test command list. | Documentation alignment. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Aligned version/milestone/SW cache pin to `7.3.2.2-m3.2.1.2` / `M3.2.1.2` / `qcoach-studio-v7-3-2-2-m3-2-1-2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Aligned version/milestone/SW cache pin to `7.3.2.2-m3.2.1.2` / `M3.2.1.2` / `qcoach-studio-v7-3-2-2-m3-2-1-2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Aligned `releaseId` pin to `7.3.2.2-m3.2.1.2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m3_2_1_1_progression_repetition_duration.test.js` | Aligned `releaseId` & `milestone` pin to `7.3.2.2-m3.2.1.2` / `M3.2.1.2`. | Version-pin alignment (0 behavioral assertions weakened). |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest covering all delivered files except `CHECKSUMS_SHA256.txt` itself. | A40 package integrity verification. |

## Deleted / Renamed Files
- **None.** `index.html`, `packs/`, `supabase/`, and all prior milestone reports and tests remain intact.
