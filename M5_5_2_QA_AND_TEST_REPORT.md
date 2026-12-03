# QCoach Studio — M5.5.2 QA & Test Report

## 1. Execution Environment

| Property | Value |
|---|---|
| Operating System | `Linux ace 6.12.105+ #1 SMP Sat Sep 19 19:37:41 UTC 2026 x86_64 GNU/Linux` |
| Node.js | `v18.20.4` |
| Python | `Python 3.11.2` |
| Live Browser / Physical Device / Production Supabase | Not executed (see `M5_5_2_KNOWN_LIMITATIONS.md`) |

## 2. Baseline Verification (Before M5.5.2 Changes)

Raw log preserved in `M5_5_2_BASELINE_RAW_TEST_LOG.txt`.

| Command | Exit Code | Result |
|---|---|---|
| `python3 scripts/validate_and_build_packs.py --check` | `0` | Passed (all packs & manifest valid) |
| `python3 scripts/check_syntax_and_secrets.py` | `0` | Passed (0 syntax errors, 0 secrets) |
| `node --test tests/m5_5_1_r1_corrective_regression.test.js` | `0` | Passed (14/14 R1.1 assertions including R1-T12, R1-T13, R1-T14) |
| `node --test tests/*.test.js` | `0` | Passed (26/26 inherited baseline test files) |

## 3. Final M5.5.2 Verification (After M5.5.2 Changes)

Raw log preserved in `M5_5_2_RAW_TEST_LOG.txt`.

| Command | Exit Code | Result |
|---|---|---|
| `python3 scripts/validate_and_build_packs.py --check` | `0` | **Automated-test passed** |
| `python3 scripts/check_syntax_and_secrets.py` | `0` | **Automated-test passed** (5 inline script blocks + `sw.js` + 42 `src/` modules; 58 client files scanned, 0 secrets) |
| `node --test tests/m5_5_1_r1_corrective_regression.test.js` | `0` | **Automated-test passed** (14/14 R1.1 tests; R1-T01..T10 and R1-T12..T14 untouched) |
| `node --test tests/m5_5_2_universal_stage_architecture.test.js` | `0` | **Automated-test passed** (7/7 M5.5.2 test groups covering M552-01..22) |
| `node --test tests/*.test.js` | `0` | **Automated-test passed** (27/27 test files, 33/33 reported runs, 0 failed) |

## 4. Inherited vs. New Test Distinction

- **Inherited tests (26 files):** All M0, M1, M2, M2.3, M3, M4, M5, and M5.5.1 R1.1 suites remain intact and pass. Four legacy service-worker cache-name literal checks (`m2_3_unified_learn_and_onboarding.test.js`, `m2_ux_migration_and_entitlements.test.js`, `m4_song_links_and_learn_ui_integration.test.js`, and R1-T11 in `m5_5_1_r1_corrective_regression.test.js`) were updated from `qcoach-studio-v7-5-5-m5-5-1` to `qcoach-studio-v7-5-5-m5-5-2` (plus local module count `38 -> 43` in `m2_ux_migration_and_entitlements.test.js`), following the exact precedent established in M5.5.1. All R1.1 preference reconciliation tests (R1-T01..T10 and R1-T12..T14) are untouched byte-for-byte.
- **New M5.5.2 tests (1 file, 7 groups):** `tests/m5_5_2_universal_stage_architecture.test.js`.
