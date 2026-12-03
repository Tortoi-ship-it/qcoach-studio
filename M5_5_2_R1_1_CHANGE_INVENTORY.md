# QCoach Studio — M5.5.2 R1.1 Change Inventory

**Working Candidate Archive:** `QCoach_Studio_v7.5.5_M5.5.2_R1_Universal_Stage_Architecture.zip` (`9e89a55d4b73a9a812f5d17338bc954e93fe95460d55fe46fcfff0d1eb9b4fe8`)  
**Accepted Immutable Foundation:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## Counting Convention

- `CHECKSUMS_SHA256.txt` **is explicitly counted as a modified file** in all totals and tables below so file counts and file tables reconcile 1-to-1 with a raw tree diff.

## Part 1 — Delta vs. M5.5.2 R1 Working Candidate

- **Added files:** `8` (`1` R1.1 integration test suite + `7` R1.1 reports/logs)
- **Modified files:** `5` (`4` source files + `1` checksum manifest `CHECKSUMS_SHA256.txt`)
- **Deleted files:** `0`
- **Supabase / schema / RLS / Edge Function changes:** `0`
- **External / paid dependencies added:** `0`

### Added Files vs. R1 Candidate

| # | Path | Reason |
|---|---|---|
| 1 | `M5_5_2_R1_1_ACCEPTANCE_TRACEABILITY.md` | Complete 1-to-1 mapping of R1.1-01a..R1.1-04 and BASE-01..BASE-06 to implementation files, test files, and exact test names. |
| 2 | `M5_5_2_R1_1_CHANGE_INVENTORY.md` | Programmatically reconciled file-by-file change inventory vs. R1 candidate and separately vs. M5.5.1 R1.1 baseline. |
| 3 | `M5_5_2_R1_1_IMPLEMENTATION_REPORT.md` | Technical summary of R1.1-01 and R1.1-02 rectifications, lifecycle hook architecture, and preserved invariants. |
| 4 | `M5_5_2_R1_1_KNOWN_LIMITATIONS.md` | Explicit disclosure of deferred browser/hardware/live-Supabase/AT UAT and technical notes. |
| 5 | `M5_5_2_R1_1_QA_AND_TEST_REPORT.md` | Environment versions, exact validation commands, exit codes, test totals, and key evidence highlights. |
| 6 | `M5_5_2_R1_1_RAW_TEST_LOG.txt` | Complete raw stdout/stderr log of all 7 validation commands. |
| 7 | `M5_5_2_R1_1_RELEASE_MANIFEST.md` | Release provenance, verified SHA-256 hashes, metadata, and reproducible verification commands. |
| 8 | `tests/m5_5_2_r1_1_lifecycle_and_origin_identity.test.js` | Real-path integration test suite exercising Stage lifecycle-owned microphone release (R1.1-01a..01h) and immutable engine-session origin identity across real playback/diagnosis callbacks (R1.1-02a..02e). |

### Modified Files vs. R1 Candidate

| # | Path | Reason |
|---|---|---|
| 1 | `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 checksum manifest covering every delivered file except CHECKSUMS_SHA256.txt itself (explicitly counted as a modified file). |
| 2 | `index.html` | Added captureImmutableEngineOrigin() and propagated frozen engine-start origin by closure through startPlayback(), beginImmediatePlayback(), tickLoop(), advanceOneSubdivision(), and showListenPassSummaryIfReady() without reading state._qcActiveOriginSession (R1.1-02); hardened startChordListener()/stopChordListener() with post-acquisition AudioContext/node failure cleanup and mid-resume invalidation guard (R1.1-01). |
| 3 | `src/core/config.js` | Updated stageRevision from 'R1' to 'R1.1' while preserving all other version, milestone, and cache identifiers. |
| 4 | `src/stage/stage-dom-adapter.js` | Registered Stage mic cleanup hook on shell, reordered launchInteractiveDrill/selectSongById wrappers so shell.play() runs before engine start, and removed mutable activeRunOriginSession fallback in openCoachDiagnosisCard so missing/malformed origin fails closed (R1.1-01, R1.1-02). |
| 5 | `src/stage/stage-shell.js` | Added explicit micOwnerSessionToken tracking, registerMicCleanup(fn), synchronous idempotent releaseActiveMicStream() wired into play()/interrupt()/complete()/returnToLearn(), and stale-owner/late-acquisition guards (R1.1-01). |

### Deleted Files vs. R1 Candidate

None (`0` files deleted).

## Part 2 — Separate Cumulative Comparison vs. Accepted M5.5.1 R1.1 Foundation

*(Provided separately so the targeted R1.1 delta above is never conflated with the earlier M5.5.2 / R1 changes.)*

- **Added files vs. M5.5.1 R1.1:** `33`
- **Modified files vs. M5.5.1 R1.1:** `10` (includes `CHECKSUMS_SHA256.txt`)
- **Deleted files vs. M5.5.1 R1.1:** `0`

### Modified Files vs. M5.5.1 R1.1 Foundation

| # | Path |
|---|---|
| 1 | `CHECKSUMS_SHA256.txt` |
| 2 | `README.md` |
| 3 | `index.html` |
| 4 | `src/app/bootstrap.js` |
| 5 | `src/core/config.js` |
| 6 | `sw.js` |
| 7 | `tests/m2_3_unified_learn_and_onboarding.test.js` |
| 8 | `tests/m2_ux_migration_and_entitlements.test.js` |
| 9 | `tests/m4_song_links_and_learn_ui_integration.test.js` |
| 10 | `tests/m5_5_1_r1_corrective_regression.test.js` |

### Added Files vs. M5.5.1 R1.1 Foundation

| # | Path |
|---|---|
| 1 | `M5_5_2_ACCEPTANCE_TRACEABILITY.md` |
| 2 | `M5_5_2_ARCHITECTURE_DIAGRAMS.md` |
| 3 | `M5_5_2_BASELINE_RAW_TEST_LOG.txt` |
| 4 | `M5_5_2_CHANGE_INVENTORY.md` |
| 5 | `M5_5_2_IMPLEMENTATION_REPORT.md` |
| 6 | `M5_5_2_KNOWN_LIMITATIONS.md` |
| 7 | `M5_5_2_QA_AND_TEST_REPORT.md` |
| 8 | `M5_5_2_R1_1_ACCEPTANCE_TRACEABILITY.md` |
| 9 | `M5_5_2_R1_1_CHANGE_INVENTORY.md` |
| 10 | `M5_5_2_R1_1_IMPLEMENTATION_REPORT.md` |
| 11 | `M5_5_2_R1_1_KNOWN_LIMITATIONS.md` |
| 12 | `M5_5_2_R1_1_QA_AND_TEST_REPORT.md` |
| 13 | `M5_5_2_R1_1_RAW_TEST_LOG.txt` |
| 14 | `M5_5_2_R1_1_RELEASE_MANIFEST.md` |
| 15 | `M5_5_2_R1_ACCEPTANCE_TRACEABILITY.md` |
| 16 | `M5_5_2_R1_CHANGE_INVENTORY.md` |
| 17 | `M5_5_2_R1_IMPLEMENTATION_REPORT.md` |
| 18 | `M5_5_2_R1_KNOWN_LIMITATIONS.md` |
| 19 | `M5_5_2_R1_QA_AND_TEST_REPORT.md` |
| 20 | `M5_5_2_R1_RAW_TEST_LOG.txt` |
| 21 | `M5_5_2_R1_RELEASE_MANIFEST.md` |
| 22 | `M5_5_2_RAW_TEST_LOG.txt` |
| 23 | `M5_5_2_RELEASE_MANIFEST.md` |
| 24 | `M5_5_2_RENDERER_COVERAGE_MATRIX.md` |
| 25 | `M5_5_2_SECURITY_DATA_INTEGRITY_REPORT.md` |
| 26 | `src/stage/activity-descriptor.js` |
| 27 | `src/stage/activity-registry.js` |
| 28 | `src/stage/instrument-renderers.js` |
| 29 | `src/stage/stage-dom-adapter.js` |
| 30 | `src/stage/stage-shell.js` |
| 31 | `tests/m5_5_2_r1_1_lifecycle_and_origin_identity.test.js` |
| 32 | `tests/m5_5_2_r1_integration_rectification.test.js` |
| 33 | `tests/m5_5_2_universal_stage_architecture.test.js` |

### Untouched Foundation Boundaries vs. M5.5.1 R1.1

- `src/core/ui-components.js` (`QCoach.appearance`), `src/core/supabase-auth.js`, `src/core/onboarding.js`, `src/core/assessment-*`, `src/core/personalised-practice.js`, `src/core/achievement-*`, `packs/*`, and `supabase/*` remain **100% byte-for-byte identical** to the accepted M5.5.1 R1.1 foundation.
