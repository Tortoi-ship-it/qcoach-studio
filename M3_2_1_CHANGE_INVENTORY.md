# QCoach Studio — M3.2.1 File Change Inventory (`v7.3.2-m3.2.1`)

**Working Baseline Modified:** `qcoach_studio_v7_3_2_m3_2.zip` (`d7fb43041731388ae48c69e024179b15f9d0ef7042751f9523835b590b3d871d`)  
**Release:** `7.3.2-m3.2.1` (`M3.2.1`)

## Added Files
| Path | Rationale |
|---|---|
| `tests/m3_2_1_corrective_verification.test.js` | Comprehensive WP A, WP B, and WP C verification suite covering `A01`–`A37` and all 6 mandatory negative acceptance cases against actual `index.html` control IDs and real 6-instrument syllabus records. |
| `M3_2_1_IMPLEMENTATION_REPORT.md` | Detailed resolution of release blockers B1, B2, and B3. |
| `M3_2_1_CHANGE_INVENTORY.md` | Complete added/modified/deleted file list (this file). |
| `M3_2_1_ACCEPTANCE_TRACEABILITY.md` | Row-by-row traceability for `A01`–`A37` and all 6 mandatory negative cases. |
| `M3_2_1_QA_AND_TEST_REPORT.md` | Verification report separating static/unit/integration/synthetic/manual/UAT categories. |
| `M3_2_1_RAW_TEST_LOG.txt` | Verbatim raw stdout/stderr log for all 12 test suites and validators (143/143 PASS). |
| `M3_2_1_SECURITY_DATA_INTEGRITY_REPORT.md` | Transient audio, dependency, secret, account/instrument, and session integrity report. |
| `M3_2_1_KNOWN_LIMITATIONS.md` | Honest disclosure of formative-only unverified sequences, provisional rubrics, and physical UAT limits. |
| `M3_2_1_MANUAL_UAT_GUIDE.md` | Later owner manual browser & physical instrument UAT guide + GitHub upload steps. |
| `M3_2_1_RELEASE_MANIFEST.md` | Release ID, baseline hash, ZIP SHA-256, and complete package inventory. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/assessment-contracts.js` | Added `REAL_PROHIBITED_CONTROL_INVENTORY` (15 real IDs), `REAL_PERMITTED_CONTROL_INVENTORY` (`btnMuteBeat`), `VERIFIED_SEQUENCE_TARGETS` (6 instruments), `melody_sequence` and `chord_progression` normalization in `normalizeDrillToTaskSpec()`. | WP A (`A02`), WP B (`A15`, `A20`), WP C (`A21`, `A25`, `A26`). |
| `src/core/assessment-audio.js` | Added `assessNoteSequence()` and `assessChordProgression()`; tightened YIN `preferLowFundamental` sub-octave condition (`cmndf[doubleTau] < minVal - 0.01`). | WP B (`A16–A18`), WP C (`A22–A24`, `A26`), accurate Bass scale pitch. |
| `src/core/assessment-engine.js` | Enforced `res.passed !== false` in `qualifiesAsIndependentDemo`. | Prevents partial-score sequence/progression failures from qualifying for mastery. |
| `src/core/assessment-runtime.js` | Added `auditIndependentControlIntegrity()` called in `finishPracticeAttempt()`; routed `melody_sequence` and `chord_progression` in `aggregateWindowSummaries()` and `feedLivePcmFrame()`. | WP A (`A10`, `A12`), WP B, WP C. |
| `index.html` | Replaced mismatched M3.2 aid/tab IDs with capture-phase `document` click/keydown guard over all 15 real prohibited control IDs + dynamic controls + `[data-tab]` & `switchTab()` interruption hooks. | WP A (`A03–A14`). |
| `src/core/config.js` | Updated `APP_META` to `7.3.2-m3.2.1` (`M3.2.1`, `previousWorkingReleaseId: '7.3.2-m3.2'`). | Release identity alignment. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-2-m3-2-1'`. | Offline PWA cache alignment. |
| `README.md` | Updated release banner, SW cache name, and test commands. | Documentation alignment. |
| `tests/m1_architecture_and_instruments.test.js` | Allowed multi-segment sub-milestone patch suffix (`(?:-\d+)*`) in `CACHE_NAME` regex. | Supports `v7-3-2-m3-2-1` without weakening M1+ cache check. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Aligned version pins to `7.3.2-m3.2.1` / `M3.2.1` / `v7-3-2-m3-2-1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Aligned version pins to `7.3.2-m3.2.1` / `M3.2.1` / `qcoach-studio-v7-3-2-m3-2-1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Aligned `releaseId` pin to `7.3.2-m3.2.1`. | Version-pin alignment (0 behavioral assertions weakened). |
| `tests/m3_2_fidelity_and_live_harness.test.js` | Updated harness to dispatch capture-phase `document` events on actual `btnToggleWaitMode` and `[data-tab="learn"]` and assert `melody_sequence` for scale drills. | Eliminates obsolete M3.2 alias IDs while preserving all 8 M3.2 tests. |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest for all delivered files. | Package integrity verification. |

## Deleted / Renamed Files
- **None.** Zero files deleted or renamed; `supabase/` and `packs/` untouched.
