# M3.3C.1-R1 — Test Execution Report

## 1. Execution Environment

| Property | Verified Value |
| --- | --- |
| Operating System | `Linux ace 6.12.105+ #1 SMP Sat Sep 19 19:37:41 UTC 2026 x86_64 GNU/Linux` |
| Node.js | `v18.20.4` |
| Python | `3.11.2` |
| Git | `2.39.5` |
| Baseline Repository | `Tortoi-ship-it/qcoach-studio` (`main`) |
| Verified Baseline HEAD | `ceb706bff70436636abb90575ce77bc4df7d8dda` (parent `a9fdd2960f69346187395291f961fddf75348783`, `2026-12-08T12:00:22Z`) |

---

## 2. Command Execution Summary

All commands were executed inside the reconstructed cumulative M3.3A + M3.3B + M3.3C + M3.3C.1 + M3.3C.1-R1 working tree with zero skipped, suppressed, or weakened tests. Full unedited outputs are stored in `RAW_TEST_LOGS/`.

| # | Command | Exit Code | Result Summary | Raw Log File |
| --- | --- | --- | --- | --- |
| 0 | Clean baseline clone verification (`git rev-parse HEAD`, `git status --short`) | `0` | Clean HEAD `ceb706bff70436636abb90575ce77bc4df7d8dda` | `RAW_TEST_LOGS/00_clean_baseline.log` |
| 1 | `mile-7` / `mile-8` pre-edit SHA-256 capture (`src/instruments/*.js`) | `0` | Combined SHA-256 `e3267ce89b3e63e2e9401afe06f4c7ec61ffef1f19634515ebce460886fd185f` | `RAW_TEST_LOGS/01_mile7_mile8_before_hash.txt` |
| 2 | Pre-edit M3 suites (`node --test tests/m3_*.test.js`) on reconstructed C.1 tree | `0` | `32` tests, `32` pass, `0` fail, `0` skip | `RAW_TEST_LOGS/02_pre_edit_m3_suites.log` |
| 3 | Targeted C.1 + R1 suite (`node --test tests/m3_3c_1_pool_equivalence.test.js`) | `0` | `12` tests (`8` C.1 + `4` R1 groups covering `C31-01`–`C31-14` & `R1-01`–`R1-14`), `12` pass, `0` fail, `0` skip (`136 ms`) | `RAW_TEST_LOGS/03_c31_and_r1_targeted.log` |
| 4 | All M3 suites (`node --test tests/m3_*.test.js`) | `0` | `36` tests across 10 M3 files, `36` pass, `0` fail, `0` skip (`2,468 ms`) | `RAW_TEST_LOGS/04_m3_all_suites.log` |
| 5 | Full Node test suite (`node --test tests/*.test.js`) | `0` | **`296` tests, `296` pass, `0` fail, `0` skip** (`11,807 ms`) | `RAW_TEST_LOGS/05_full_node_suite.log` |
| 6 | Pack validator (`python3 scripts/validate_and_build_packs.py --packs-dir packs --check`) | `0` | 6 syllabi / 362 drills, 6 packs / 216 unique songs, 194 YT-synced, `0` errors | `RAW_TEST_LOGS/06_validate_packs.log` |
| 7 | Syntax & secret scan (`python3 scripts/check_syntax_and_secrets.py`) | `0` | 4 inline scripts + `sw.js` + 68 `src/` modules (`0` syntax errors); 84 client files (`0` secrets) | `RAW_TEST_LOGS/07_syntax_and_secrets.log` |
| 8 | Song artwork check (`python3 scripts/generate_all_song_artwork.py --check`) | `0` | `221/221` songs verified, `0` modified | `RAW_TEST_LOGS/08_artwork_check.log` |
| 9 | `mile-7` / `mile-8` post-edit SHA-256 capture (`src/instruments/*.js`) | `0` | Combined SHA-256 `e3267ce89b3e63e2e9401afe06f4c7ec61ffef1f19634515ebce460886fd185f` (exact match) | `RAW_TEST_LOGS/09_mile7_mile8_after_hash.txt` |
| 10 | Whitespace/patch cleanliness (`git diff --check`) | `0` | Empty output (`0` whitespace or conflict-marker issues) | `RAW_TEST_LOGS/10_git_diff_check.log` |
| 11 | Diff summary (`git diff --stat`) | `0` | 20 modified tracked files | `RAW_TEST_LOGS/11_git_diff_stat.log` |
| 12 | Diff name-status (`git diff --name-status`) | `0` | 20 modified tracked files (`0` deleted) | `RAW_TEST_LOGS/12_git_diff_name_status.log` |
| 13 | Working tree status (`git status --short`) | `0` | 24 cumulative files (`20` modified, `4` added, `0` deleted) | `RAW_TEST_LOGS/13_git_status_short.log` |

---

## 3. Test Count Reconciliation

| Stage | Delta | Cumulative Total | Notes |
| --- | --- | --- | --- |
| Clean baseline (`ceb706bff70436636abb90575ce77bc4df7d8dda`) | — | `266` | Verified baseline suite |
| M3.3A Core Integrity | `+9` | `275` | `tests/m3_3a_core_integrity.test.js` |
| M3.3B Six-Instrument Parity & Taxonomy | `+6` | `281` | `tests/m3_3b_six_instrument_parity_and_taxonomy.test.js` |
| M3.3C Consolidated Closure | `+3` | `284` | `tests/m3_3c_consolidated_closure.test.js` |
| M3.3C.1 Pool Equivalence | `+8` | `292` | `tests/m3_3c_1_pool_equivalence.test.js` (`C31-01`–`C31-14`) |
| **M3.3C.1-R1 Safety Correction** | **`+4`** | **`296`** | Appended 4 test groups in `tests/m3_3c_1_pool_equivalence.test.js` covering `R1-01`–`R1-14` |

Zero pre-existing tests were removed, skipped, or weakened.

---

## 4. Tests NOT RUN (Explicit Disclosure)

The following verification layers were **not executed** in this sandbox and remain outside the executed test claim:

- **Physical-device microphone / audio UAT (T0):** Not run (no physical microphone/instrument hardware in sandbox).
- **Chromium / headless browser E2E:** Not run (sandbox Node unit/integration and Python static validators only).
- **PostgreSQL / Supabase / pgTAP database tests:** Not run (zero database, SQL, RPC, or RLS changes in scope).
