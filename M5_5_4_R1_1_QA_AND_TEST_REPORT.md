# QCoach Studio M5.5.4 R1.1 — QA & Test Report

**Milestone / Revision:** M5.5.4 R1.1 (`NOT AUTHORISED` — pending independent architect review)  
**Product Display Version:** `7.5.5`  
**Environment:** Node `v18.20.4`, Python `3.11.2`, Chromium `156.0.8078.73` (Debian GNU/Linux 12)

## Automated Validation Results

| Validator / Suite | Command | Result |
|---|---|---|
| Pack & Syllabus Validator | `python3 scripts/validate_and_build_packs.py --check` | **PASS** — 6 instrument packs, 216 unique songs, 194 YouTube-synced, 0 errors |
| Syntax & Secret Scanner | `python3 scripts/check_syntax_and_secrets.py` | **PASS** — 4 inline script blocks + `sw.js` + 44 `src/` modules (0 syntax errors); 60 client files scanned (0 secrets) |
| Full Node Regression Suite | `node --test tests/*.test.js` | **PASS** — **77/77 tests passed, 0 failed, 0 skipped** across 35 test files |
| Protected Boundary Hash Audit | SHA-256 diff against exact M5.5.4 initial baseline | **PASS** — 58/58 protected files unchanged (0 modified, 0 deleted) |

## Real HTTPS Secure-Origin Browser Verification (`M5_5_4_R1_1_VISUAL_EVIDENCE/`)

- **Origin:** `https://qcoach.localtest:<port>/index.html` (`isSecureContext: true`, `navigator.mediaDevices.getUserMedia` available)
- **Visual Captures:** 15 PNG screenshots + 15 matching JSON sidecars covering:
  - Learn: Desktop Light (`1440×900`), Mobile Dark (`360×800`), Tablet Bright (`768×1024`)
  - Stage Active Sessions: Ukulele Lesson (`1440×900` dark), Guitar Song (`390×844` light), Piano Lesson (`1024×768` light)
  - Stage Controls & Coach: Controls Inventory (`1440×900` dark), Voice + Text Help (`1440×900` light), Text Only (`1440×900` light)
  - Stage Conditional Up Next Diagram: Present (`1440×900` dark) vs Hidden (`1440×900` dark)
  - Songs & Tuner: Desktop + Mobile (`1440×900`, `360×800`)
- **All-6-Instrument State Matrix (`all_six_instruments_stage_state.json`):**
  - Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium all reach `status: "active"`, non-null descriptor, matched instrument/renderer, nonempty `sessionToken`, `lastError: null`, `fallbackVisible: false`.
- **Negative-Path Live Browser Check:** Invalid/mismatched descriptor returns `playOk: false`, `status: "error"`, non-null `lastError`, and `fallbackVisible: true` (`Activity unavailable`).
- **Cleanliness Checks:** 0 `about:blank` captures, 0 microphone API warning overlays, 0 horizontal overflow across all tested viewports (`360px`–`1440px`).

## Raw Logs

Complete unedited validator and test output is stored in `M5_5_4_R1_1_RAW_TEST_LOG.txt`.
