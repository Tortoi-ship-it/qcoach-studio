# QCoach Studio M5.5.4 R1.2 — QA & Test Report

**Milestone / Revision:** M5.5.4 R1.2 (`NOT AUTHORISED` — pending independent architect review)  
**Product Display Version:** `7.5.5`  
**Environment:** Node `v18.20.4`, Python `3.11.2`, Chromium `156.0.8078.73` (Debian GNU/Linux 12)

## Automated Validation

| Check | Command | Exact Result |
|---|---|---|
| Pack & Syllabus Validator | `python3 scripts/validate_and_build_packs.py --check` | **PASS** — 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors |
| Syntax & Secret Scanner | `python3 scripts/check_syntax_and_secrets.py` | **PASS** — 4 inline script blocks + `sw.js` + 44 `src/` modules (0 errors); 60 client files scanned (0 secrets) |
| Full Node Regression Suite | `node --test tests/*.test.js` | **PASS** — **82/82 passed, 0 failed, 0 skipped** across 36 test files |
| Protected Boundary Diff | SHA-256 comparison against R1.1 baseline | **PASS** — 58/58 protected files unchanged |

## Real HTTPS Secure-Origin Browser Verification (`M5_5_4_R1_2_VISUAL_EVIDENCE/`)

- **Origin:** `https://qcoach.localtest:<port>/index.html` (`isSecureContext: true`, Chromium `156.0.8078.73`)
- **Learn Closed vs Open Disclosure Agreement:**
  - `learn_desktop_1440x900_light.json`: `learnProgressStripInDom: true`, `learnProgressStripVisibleOnDefault: false`, `learnYourProgressDisclosureOpen: false`
  - `learn_mobile_360x800_dark.json`: `learnProgressStripInDom: true`, `learnProgressStripVisibleOnDefault: false`, `learnYourProgressDisclosureOpen: false`
  - `learn_desktop_1440x900_light_progress_open.json`: `learnProgressStripInDom: true`, `learnProgressStripVisibleOnDefault: true`, `learnYourProgressDisclosureOpen: true`
- **Stage Banner, Single Title, Bar Readout & 6-Instrument Matrix:**
  - Ukulele lesson, Coach Weak-Spot drill, Guitar song (mobile light), Piano lesson (tablet light), plus Bass, Harmonica, and Harmonium all verified `status: "active"`, `stageLessonGoalBannerVisible: false`, `headerSongTitleVisible: false`, `barReadoutVisible: true`, `fallbackVisible: false`, `hasMicUnavailableWarning: false`, `horizontalOverflow: false`.
  - Invalid-descriptor negative path verified `playOk: false`, `status: "error"`, `fallbackVisible: true`.

Complete unedited logs are recorded in `M5_5_4_R1_2_RAW_TEST_LOG.txt`.
