# QCoach Studio — M3.2.1.2 QA and Test Report (`v7.3.2.2-m3.2.1.2`)

## 1. Evidence Category Separation

| Category | Executed? | Scope & Outcome |
|---|---|---|
| **Automated unit & regression tests** | **Yes** | 14 Node.js suites executed: **162/162 PASS** (154/154 M3.2.1.1 baseline + 8/8 new M3.2.1.2 tests), all exit code `0`. |
| **Source / static checks** | **Yes** | `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` (6 syllabi + 6 song packs, 216 unique songs, 0 errors); `python3 scripts/check_syntax_and_secrets.py` (3 inline `<script>` blocks in `index.html` + `sw.js` + 33 `src/` modules, 0 syntax errors, 0 secrets across 49 client files). |
| **Synthetic audio simulations** | **Yes** | Programmatic multi-tone PCM and chroma fixtures for `E7`, `A7`, `Cmaj7`, `Fmaj7`, `G6`, `Am7`, `Dm7`, triads, capo-transposed voicings, confusable pairs (`Am7` vs `C6`), 6-pitch clusters, clipping, and silence. **Note:** Synthetic PCM validates deterministic signal-processing and routing contracts and does NOT prove real-instrument acoustic accuracy or physical-device calibration. |
| **Actual application-path tests** | **Yes** | Real `packs/syllabus*.json` drills (`drill-ch-g7`, `drill-ch-dm`, `drill-tr-c-g`, `drill-ch-d-a`) normalized via `normalizeDrillToTaskSpec()`, executed through `beginPracticeAttempt()` → `feedLivePcmFrame()` → `assessInstrumentAttempt()` → `matchChordFromChroma()` → `assessChordProgression()` → `finalizeAttemptEvidence()` → `assessmentStore.recordAttempt()`. |
| **Physical-device / manual UAT** | **Not performed** | No physical microphone/instrument browser session was executed in this headless environment. See `M3_2_1_2_MANUAL_UAT_GUIDE.md`. |
| **Live Supabase / GitHub Pages verification** | **Not performed** | Out of scope per governance rules (zero GitHub, Supabase, or production changes performed). |

## 2. Suite-by-Suite Automated Results (Verbatim in `M3_2_1_2_RAW_TEST_LOG.txt`)

| # | Test Suite | Tests Passed | Exit Code |
|---|---|---:|---:|
| 1 | `tests/m0_app_regression.test.js` | 16 / 16 | 0 |
| 2 | `tests/m1_architecture_and_instruments.test.js` | 13 / 13 | 0 |
| 3 | `tests/m2_ux_migration_and_entitlements.test.js` | 13 / 13 | 0 |
| 4 | `tests/m2_remediation_integration.test.js` | 7 / 7 | 0 |
| 5 | `tests/m2_final_remediation_v722.test.js` | 20 / 20 | 0 |
| 6 | `tests/m2_3_unified_learn_and_onboarding.test.js` | 13 / 13 | 0 |
| 7 | `tests/m2_3_r1_preference_isolation.test.js` | 7 / 7 | 0 |
| 8 | `tests/m2_3_r1_1_latest_selection_precedence.test.js` | 13 / 13 | 0 |
| 9 | `tests/m3_music_assessment_and_competency.test.js` | 20 / 20 | 0 |
| 10 | `tests/m3_1_runtime_integration_and_integrity.test.js` | 10 / 10 | 0 |
| 11 | `tests/m3_2_fidelity_and_live_harness.test.js` | 8 / 8 | 0 |
| 12 | `tests/m3_2_1_corrective_verification.test.js` | 3 / 3 | 0 |
| 13 | `tests/m3_2_1_1_progression_repetition_duration.test.js` | 11 / 11 | 0 |
| 14 | `tests/m3_2_1_2_chord_classification_integration.test.js` *(new)* | 8 / 8 | 0 |
| **Total** | **14 suites** | **162 / 162** | **0** |

## 3. Service Worker & PWA Cache Review
- `sw.js` `CACHE_NAME` bumped to `'qcoach-studio-v7-3-2-2-m3-2-1-2'` because `src/core/assessment-contracts.js`, `src/core/assessment-audio.js`, `src/core/assessment-runtime.js`, and `src/core/config.js` were updated.
- All 33 `src/` modules and 6 syllabi remain precached in `CORE_ASSETS`.
