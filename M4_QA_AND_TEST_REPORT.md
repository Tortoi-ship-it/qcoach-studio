# QCoach Studio — M4 QA & Test Execution Report (`7.4.1-m4`)

**Execution Date (UTC):** 2026-12-02  
**Environment:** Linux VM Sandbox · Node.js `v18.20.4` · Python `3.11.2`  
**Raw Unedited Output:** See `M4_RAW_TEST_LOG.txt`

---

## 1. Executed Verification Commands & Results

| # | Command | Result | Exit Code | Notes |
|---|---|---|---|---|
| 1 | `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` | **PASS** | `0` | 6 instrument syllabi, 6 song packs, 216 unique songs, 194 YouTube-synced, 0 errors |
| 2 | `python3 scripts/check_syntax_and_secrets.py` | **PASS** | `0` | 3 inline `<script>` blocks + `sw.js` + 34 `src/` modules (0 syntax errors); 50 client files scanned (0 secrets) |
| 3 | `node tests/m0_app_regression.test.js` | **PASS** | `0` | 16/16 passed |
| 4 | `node tests/m1_architecture_and_instruments.test.js` | **PASS** | `0` | 13/13 passed |
| 5 | `node tests/m2_3_r1_1_latest_selection_precedence.test.js` | **PASS** | `0` | 13/13 passed |
| 6 | `node tests/m2_3_r1_preference_isolation.test.js` | **PASS** | `0` | 7/7 passed |
| 7 | `node tests/m2_3_unified_learn_and_onboarding.test.js` | **PASS** | `0` | 13/13 passed |
| 8 | `node tests/m2_final_remediation_v722.test.js` | **PASS** | `0` | 20/20 passed |
| 9 | `node tests/m2_remediation_integration.test.js` | **PASS** | `0` | 7/7 passed |
| 10 | `node tests/m2_ux_migration_and_entitlements.test.js` | **PASS** | `0` | 13/13 passed |
| 11 | `node tests/m3_1_runtime_integration_and_integrity.test.js` | **PASS** | `0` | 10/10 passed |
| 12 | `node tests/m3_2_1_1_progression_repetition_duration.test.js` | **PASS** | `0` | 11/11 passed |
| 13 | `node tests/m3_2_1_2_chord_classification_integration.test.js` | **PASS** | `0` | 8/8 passed |
| 14 | `node tests/m3_2_1_corrective_verification.test.js` | **PASS** | `0` | 3/3 passed |
| 15 | `node tests/m3_2_fidelity_and_live_harness.test.js` | **PASS** | `0` | 8/8 passed |
| 16 | `node tests/m3_music_assessment_and_competency.test.js` | **PASS** | `0` | 20/20 passed |
| 17 | `node tests/m4_c01_sibling_tier_bpm_regression.test.js` (**NEW C-01**) | **PASS** | `0` | 3/3 passed (all 6 real syllabi + real `index.html` UI launch metadata + untimed BPM gate) |
| 18 | `node tests/m4_personalised_practice_core.test.js` | **PASS** | `0` | 8/8 passed |
| 19 | `node tests/m4_song_links_and_learn_ui_integration.test.js` | **PASS** | `0` | 4/4 passed |

**Total Automated JS Suites:** `17 / 17` passed (`177 / 177` test cases/groups: `162` M0–M3 baseline + `12` M4 + `3` C-01 regression).

---

## 2. Tests NOT Run (Explicit Honesty Statement)
- **Live Browser / Physical-Device UAT:** Not run in this sandbox environment. Owner UAT remains **pending** (see `M4_MANUAL_UAT_GUIDE.md`).
- **Live Supabase / pgTAP Database Execution:** Not run (no production DB access authorised; zero SQL/schema changes introduced).
- **Live Hosted / GitHub Pages Deployment Verification:** Not run (developer bot has no GitHub access; no deployment authorised).
- **Audio Fixtures:** M3 audio tests use deterministic synthetic PCM fixtures, not live microphone recordings.
