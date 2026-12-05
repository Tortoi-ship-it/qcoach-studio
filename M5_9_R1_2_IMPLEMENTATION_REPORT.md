# QCoach Studio — M5.9 R1.2 Mobile Coach-First Hero Correction Report

- **Date:** 5 December 2026
- **Milestone:** M5.9 R1.2 (Targeted Mobile UX Correction on M5.9 R1.1)
- **Status:** **For Independent Review and Owner UAT** (not architect-accepted, not UAT-passed, no GitHub commit/push/deployment performed)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-9-r1-2`

## 1. Targeted Mobile UX Correction (`index.html`, `@media (max-width: 520px)` only)
- Replaced the stacked mobile `column-reverse` layout (which previously placed a 148px-tall artwork box above `#coachWeakSpotCard`) with an integrated compact top-right instrument badge (`74×74px`, restrained `--qc-*` semi-transparent surface) inside `#learnHeroCard`.
- Reserved right-side clearance (`padding-right: 84px`) for `.qc-coach-anchor-bar`, `.qc-coach-today-prompt`, and `#coachWeakSpotTitle` so zero text overlaps the instrument cutout at either `390×844` or `360×800`, while keeping `#coachWeakSpotDesc`, `Recommended Next Step`, and `#btnLearnPrimaryCta` (`▶ Start Learning`) high in the initial viewport without scrolling.
- Desktop layout (`> 520px`) remains completely unchanged.
- Zero changes to chord logic, learning logic, curriculum, M5.6/M5.7/M5.8 engines (`src/coach/*`), `src/stage/*`, `src/instruments/*`, `src/core/secondary-screens.js`, `src/core/ui-components.js`, `src/core/visual-fidelity.js`, or any database/storage contracts.

## 2. Live Mobile & Desktop Browser Measurements (`M5_9_R1_2_BROWSER_EVIDENCE/`)
Verified via `python3 scripts/verify_m5_9_r1_2_mobile_browser.py` (0 console errors, 0 exceptions, 8 screenshots):

| Viewport & Theme | `coachTop` | `artTop` | `ctaBottom` / Viewport Height | Bottom Nav `navTop` | Overflow X |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `390×844` Bright | `82px` | `89px` | `377px / 844px` | `772px` | `false` |
| `390×844` Dark | `82px` | `89px` | `377px / 844px` | `772px` | `false` |
| `390×844` Light | `82px` | `89px` | `377px / 844px` | `772px` | `false` |
| `360×800` Bright | `82px` | `89px` | `377px / 800px` | `728px` | `false` |
| `360×800` Dark | `82px` | `89px` | `377px / 800px` | `728px` | `false` |
| `360×800` Light | `82px` | `89px` | `377px / 800px` | `728px` | `false` |
| `360×800` Dark (Piano) | `82px` | `89px` | `405px / 800px` | `728px` | `false` |
| `1440×900` Bright (Desktop) | `103px` | `172px` | `421px / 900px` | Top header | `false` |

## 3. Regression & Integrity Checks
- `node --test tests/*.test.js` -> **174 passed, 0 failed, 0 skipped** (`M5_9_R1_2_RAW_TEST_LOG.txt`).
- `python3 scripts/validate_and_build_packs.py --check` -> 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors.
- `python3 scripts/check_syntax_and_secrets.py` -> 4 inline scripts + `sw.js` + 59 `src/` modules, 0 errors; 75 client files, 0 secrets.
- `python3 scripts/generate_all_song_artwork.py --check` -> 221/221 songs verified, 0 modified.
- `CHECKSUMS_SHA256.txt` & `SHA256SUMS.txt` regenerated after freezing all files and verified on clean extraction (`exit 0`).
