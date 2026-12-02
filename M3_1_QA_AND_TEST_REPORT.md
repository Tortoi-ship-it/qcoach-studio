# QCoach Studio — M3.1 QA & Test Report (`v7.3.1-m3.1`)

## Environment
- **Date (UTC):** 2026-12-02
- **Runtime:** Node.js `v18.20.4`, Python `3.11.2`, Linux x86_64 sandbox
- **Working Source Verified:** `qcoach_studio_v7_3_0_m3.zip` (`09ae4953490e472c860f2c8b6738c1af4e614253c48131bd1053fdb059e57ba5`)
- **Original Authority Reference Verified:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)

## Final Automated Test Execution Summary

| Command | Tests | Classification | Exit Code |
|---|---|---|---|
| `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | 6 syllabi, 6 packs, 216 songs, 0 errors | Automated content validation | `0` |
| `python3 scripts/check_syntax_and_secrets.py` | 3 inline + `sw.js` + 33 `src/` (0 err); 49 files (0 secrets) | Automated syntax & secret scan | `0` |
| `node tests/m0_app_regression.test.js` | 16/16 PASS | Automated unit/regression | `0` |
| `node tests/m1_architecture_and_instruments.test.js` | 13/13 PASS | Automated unit/regression | `0` |
| `node tests/m2_ux_migration_and_entitlements.test.js` | 13/13 PASS | Automated unit/regression | `0` |
| `node tests/m2_remediation_integration.test.js` | 7/7 PASS | Application integration | `0` |
| `node tests/m2_final_remediation_v722.test.js` | 20/20 PASS | Automated unit/integration | `0` |
| `node tests/m2_3_unified_learn_and_onboarding.test.js` | 13/13 PASS | Application integration | `0` |
| `node tests/m2_3_r1_preference_isolation.test.js` | 7/7 PASS | Application integration | `0` |
| `node tests/m2_3_r1_1_latest_selection_precedence.test.js` | 13/13 PASS | Automated unit/integration | `0` |
| `node tests/m3_music_assessment_and_competency.test.js` | 20/20 PASS | Automated unit + synthetic PCM simulation | `0` |
| `node tests/m3_1_runtime_integration_and_integrity.test.js` | **10/10 PASS** | Application integration + browser/mic simulation | `0` |
| **Total** | **132/132 PASS** | **0 failures** | **`0`** |

## Not Performed in Sandbox
- **Physical-instrument / manual UAT:** Live acoustic playback on real Ukulele, Guitar, Piano, Bass, Harmonica, and Harmonium through physical microphones on iOS Safari, Android Chrome, and desktop browsers was NOT performed in this sandbox and remains owner UAT after preview publication.
- **Live Supabase / GitHub Pages deployment:** Not performed (prohibited by governance).

Full raw stdout/stderr logs are preserved verbatim in `M3_1_RAW_TEST_LOG.txt`.
