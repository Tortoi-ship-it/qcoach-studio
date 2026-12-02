# QCoach Studio — M3 File Change Inventory (`v7.3.0-m3`)

**Baseline:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Release:** `7.3.0-m3` (`M3`)

## Added Files
| Path | Rationale |
|---|---|
| `src/core/assessment-contracts.js` | Versioned M3 data contracts, exact 8-level labels, confidence/evidence/competency enums, 6-instrument competency blueprints with honest non-claims, transferable knowledge list, and validators. |
| `src/core/assessment-audio.js` | Pure on-device audio quality diagnostics, YIN low-frequency pitch estimator (Bass E1+), Goertzel chroma chord matcher (capo/voicing aware), rhythm/duration analyzer, 6 instrument adapters, honest feedback, and mic track cleanup. |
| `src/core/assessment-placement.js` | Fast-start placement engine (Beginner direct Novice, Experienced accelerated, Unsure adaptive with early stop, non-blocking fallbacks, multidimensional level derivation, recalibration history). |
| `src/core/assessment-engine.js` | Guided vs Independent mode controller (metronome-only enforcement, actual assistance provenance, automatic downgrade) and progressive non-blocking mastery/retention state machine (2 separate sessions + >=7d UTC). |
| `src/core/assessment-store.js` | Versioned account/instrument local storage, offline retry queue, transferable knowledge store, deterministic idempotent sync merge, and `profiles.learning_state.m3Assessment` payload builder/hydrator. |
| `tests/m3_music_assessment_and_competency.test.js` | 20-group automated acceptance test suite covering all M3 gates and synthetic audio fixtures for all 6 instruments. |
| `M3_IMPLEMENTATION_REPORT.md` | Phased implementation report (Phases 0–5). |
| `M3_QA_AND_TEST_REPORT.md` | Baseline vs final test report with honest evidence classification. |
| `M3_BASELINE_RAW_TEST_LOG.txt` | Verbatim raw output from R1.1 baseline test reproduction. |
| `M3_RAW_TEST_LOG.txt` | Verbatim raw output from final M3 test execution (122/122 pass). |
| `M3_CHANGE_INVENTORY.md` | Complete added/modified/deleted file inventory (this file). |
| `M3_ACCEPTANCE_TRACEABILITY.md` | Completed traceability matrix mapping all 48 mandatory gates. |
| `M3_KNOWN_LIMITATIONS.md` | Disclosed acoustic, browser, device, and environment limitations. |
| `M3_MANUAL_PUBLICATION_INSTRUCTIONS.md` | Beginner-friendly click-by-click GitHub Pages upload & verification guide for the owner. |
| `M3_RELEASE_MANIFEST.md` | Release ID, baseline ID, ZIP filename, SHA-256, and package inventory. |
| `docs/M3_ARCHITECTURE_AND_CONTRACTS.md` | Architecture and versioned data-contract reference. |
| `docs/M3_SIX_INSTRUMENT_ASSESSMENT_BLUEPRINT.md` | Six-instrument assessment criteria, signal methods, and non-claims. |
| `docs/M3_PLACEMENT_UX_AND_TIMING_REPORT.md` | Fast-start placement UX flow, step counts, and timing verification. |
| `docs/M3_MASTERY_RETENTION_STATE_REPORT.md` | Mastery/retention state machine transitions and non-blocking guarantees. |
| `docs/M3_SECURITY_PRIVACY_DATA_REPORT.md` | Security, on-device audio privacy, trust boundaries, and zero-migration report. |

## Modified Files
| Path | Change Summary | Rationale |
|---|---|---|
| `src/core/config.js` | Bumped `APP_META` to `7.3.0-m3` (`M3`, `baselineReleaseId: '7.2.4-m2.3-R1.1'`); added M3 storage key suffixes. | Consistent M3 release identity and versioned storage keys. |
| `src/app/bootstrap.js` | Added the 5 M3 namespaces to `verifyCoreArchitecture()`. | Startup integrity verification for all 32 modules. |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-3-0-m3'` and precached all 5 `src/core/assessment-*.js` modules. | Offline PWA availability for M3 modules. |
| `index.html` | Added 5 M3 `<script>` tags; restored missing `Worship Arranger` in `QCOACH_RATING_TIERS` (all 8 exact labels); added compact non-blocking `#learnM3AssessmentStrip` inside Learn; wired `m3Assessment` hydration/sync in `loadCloudProgress()` and `syncCloudProgressQuietly()` plus M3 runtime bridge. | Integrates M3 into existing Learn workspace and cloud sync without redesigning primary navigation or adding DB migrations. |
| `README.md` | Updated release banner, M3 feature summary, SW cache name, and test commands. | Keeps documentation aligned with `7.3.0-m3`. |
| `tests/m2_ux_migration_and_entitlements.test.js` | Updated `M2-INFRA` release metadata pins (`7.3.0-m3`, `M3`, `32` modules, `v7-3-0-m3`). | Aligns version-pin check with M3 release (0 behavioral assertions weakened). |
| `tests/m2_3_unified_learn_and_onboarding.test.js` | Updated `PWA-01/02` release metadata pins (`7.3.0-m3`, `M3`, `qcoach-studio-v7-3-0-m3`). | Aligns version-pin check with M3 release (0 behavioral assertions weakened). |
| `tests/m2_3_r1_preference_isolation.test.js` | Updated `APP_META.releaseId` pin to `7.3.0-m3`. | Aligns version-pin check with M3 release (0 behavioral assertions weakened). |
| `tests/m2_3_r1_1_latest_selection_precedence.test.js` | Updated baseline release check to `APP_META.baselineReleaseId === '7.2.4-m2.3-R1.1'`. | Preserves baseline provenance assertion under M3 release. |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 manifest for all delivered package files. | Independent package integrity verification. |

## Deleted / Renamed Files
- **None.** Zero files deleted or renamed; `supabase/` and `packs/` remain untouched.
