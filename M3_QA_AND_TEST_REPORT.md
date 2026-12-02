# QCoach Studio — M3 QA & Test Report (`v7.3.0-m3`)

## Environment
- **Date (UTC):** 2026-12-02
- **Runtime:** Node.js `v18.20.4`, Python `3.11.2`, Linux x86_64 sandbox
- **Baseline Verified:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (SHA-256 `47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)

## Baseline vs Final Test Execution Summary

| Command | Baseline Result | Final M3 Result | Exit Code |
|---|---|---|---|
| `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | 6 syllabi, 6 packs, 216 songs, 0 errors | 6 syllabi, 6 packs, 216 songs, 0 errors | `0` |
| `python3 scripts/check_syntax_and_secrets.py` | 3 inline + sw.js + 27 src/ (0 err), 43 files (0 secrets) | 3 inline + sw.js + 32 src/ (0 err), 48 files (0 secrets) | `0` |
| `node tests/m0_app_regression.test.js` | 16/16 PASS | 16/16 PASS | `0` |
| `node tests/m1_architecture_and_instruments.test.js` | 13/13 PASS | 13/13 PASS | `0` |
| `node tests/m2_ux_migration_and_entitlements.test.js` | 13/13 PASS | 13/13 PASS | `0` |
| `node tests/m2_remediation_integration.test.js` | 7/7 PASS | 7/7 PASS | `0` |
| `node tests/m2_final_remediation_v722.test.js` | 20/20 PASS | 20/20 PASS | `0` |
| `node tests/m2_3_unified_learn_and_onboarding.test.js` | 13/13 PASS | 13/13 PASS | `0` |
| `node tests/m2_3_r1_preference_isolation.test.js` | 7/7 PASS | 7/7 PASS | `0` |
| `node tests/m2_3_r1_1_latest_selection_precedence.test.js` | 13/13 PASS | 13/13 PASS | `0` |
| `node tests/m3_music_assessment_and_competency.test.js` | N/A (new in M3) | **20/20 PASS** | `0` |
| **Total Automated Tests** | **102/102 PASS** | **122/122 PASS** | **`0`** |

## Evidence Classification (Honest Separation)
- **Implemented & Automated-Tested (Node.js):** All 5 M3 modules, all 6 instrument adapters, synthetic PCM audio fixtures (clean notes, detuned notes, harmonics, low bass E1=41.2 Hz, chords, guitar capo transposition, silence, clipping, broadband noise, rhythm/onset/duration), placement flows, guided/independent tamper/interruption rules, mastery/retention >=7d UTC boundaries, offline persistence, account/instrument isolation, and sync idempotency.
- **Simulated (Not Live Browser/Hardware):** Microphone permission denial, audio-context suspension, `MediaStream.getTracks().stop()`, and cloud sync hydration/merge payloads were exercised via deterministic mocks in Node.js.
- **Not Tested in Sandbox (Requires Owner UAT on Real Devices):** Live acoustic playback on physical Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium through real browser microphones across iOS Safari, Android Chrome, and Desktop browsers; live Supabase/GitHub Pages production deployment.

Raw stdout/stderr logs are preserved verbatim in `M3_BASELINE_RAW_TEST_LOG.txt` and `M3_RAW_TEST_LOG.txt`.
