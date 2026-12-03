# M5.5.1 R1 QA & Test Report

**Date:** 02 December 2026  
**Runtime Versions:** Node.js `v18.20.4`, Python `3.11`  
**Raw Log:** `M5_5_1_R1_RAW_TEST_LOG.txt`

## Executed Automated Commands & Results

| # | Command | Exit Code | Result | Evidence Label |
|---|---|---|---|---|
| 1 | `sha256sum 06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip` | `0` | Matched `947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73` | Hash verification |
| 2 | `python3 scripts/validate_and_build_packs.py --check` | `0` | 6 packs, 362 drills, 216 unique songs, 194 YouTube-synced, 0 errors | Automated pack validation |
| 3 | `python3 scripts/check_syntax_and_secrets.py` | `0` | 4 inline scripts in `index.html` + `sw.js` + 38 `src/` modules (0 syntax errors); 54 client files scanned (0 secrets) | Automated syntax & secret scan |
| 4 | `node tests/m5_5_1_r1_corrective_regression.test.js` | `0` | **11/11** deterministic barrier-based R1 regression tests passed (`R1-T01`–`R1-T11`), 0 failed, 0 skipped | Automated unit/mock + VM |
| 5 | `node --test tests/*.test.js` | `0` | **26/26** test files passed (24 M0–M5 suites + M5.5.1 suite + M5.5.1 R1 deterministic suite), 0 failed, 0 skipped | Automated unit/mock + VM |

## Historical Assertion Updates (Transparent Record)
Per `01_BOT_STARTUP_PROMPT.md` §5 and `03_CORRECTIVE_SPECIFICATION.md` §C (R1-03), advancing `sw.js` `CACHE_NAME` from `'qcoach-studio-v7-5-5-m5'` to `'qcoach-studio-v7-5-5-m5-5-1'` required updating the literal cache-name string assertion in 3 historical test files:
- `tests/m2_3_unified_learn_and_onboarding.test.js`
- `tests/m2_ux_migration_and_entitlements.test.js`
- `tests/m4_song_links_and_learn_ui_integration.test.js`

No other assertion in any M0–M5 test file was modified, weakened, or removed.

## Unexecuted Verification (Explicitly Recorded)
- Local browser rendering & responsive viewport screenshots: **Not run / blocked** (`net::ERR_BLOCKED_BY_ADMINISTRATOR` in VM Chromium).
- Live non-production Supabase two-session cross-device sync: **Not run** (no non-production test credentials supplied).
- Physical-device & assistive-technology UAT: **Not run** (deferred to owner/architect review).
