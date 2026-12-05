# QCoach Studio — M5.9 R1.1 Implementation Report

- **Date:** 5 December 2026
- **Milestone:** M5.9 R1.1 (Coach-First Learn, Owner Instrument Cutouts, Six-Instrument Chord Layout & M5.9 Review Closures)
- **Status:** **For Independent Review and Owner UAT** (not architect-accepted, not UAT-passed, not committed/pushed/deployed)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-9-r1-1`

## 1. Source Access & Baseline Verification
- **GitHub Repository Verified:** `https://github.com/Tortoi-ship-it/qcoach-studio` (`main` branch, latest commit SHA `002066b3810edace55e9c6975a2c6f54f97204fe`).
- **GitHub vs. M5.9 R1 Comparison:** GitHub `main` is at **M5.8 Gate 1** (`qcoach-studio-v7-5-5-m5-8-r1`), missing M5.9 R1 (`src/core/secondary-screens.js`, M5.9 `index.html`/`sw.js`, `tests/m5_9_secondary_screens.test.js`, M5.9 docs) and containing 156 root-level `song_*.png`/`song_*.webp` files from bulk uploads.
- **Verified M5.9 R1 Source Baseline Used:** `QCoach_Studio_M5_9_Secondary_Screens_Return_2026-12-05.zip` (clean `CHECKSUMS_SHA256.txt` verification, `168/168` baseline Node tests passed prior to edits).
- **Lean Handoff Verified:** `QCoach_M5_9_R1_1_Lean_GitHub_Handoff.zip` (`SHA256SUMS.txt` 8/8 OK).

## 2. Summary of Changes
1. **Coach-First Learn Experience (`index.html`):**
   - Promoted `#coachWeakSpotCard` (QCoach identity badge, `#coachWeakSpotMeta`, contextual `#coachWeakSpotTitle`/`#coachWeakSpotDesc`, inline `#btnLearnAskCoachToggle` + `#learnM57QaBox`) into `#learnHeroCard` at the top of Learn in the initial viewport on both mobile (`390×844`) and desktop (`1440×900`).
   - Added primary prompt heading `"What shall we do today?"` anchored directly to the canonical `QCoach.dashboard` next action (`#btnLearnPrimaryCta`).
   - Preserved strictly four primary destinations (`Learn`, `Songs`, `Stage`, `Tuner`), zero unsolicited speech on page load, and all existing M5.6/M5.7/M5.8 controls.
2. **Owner Instrument Transparent PNG Cutouts (`assets/instruments/*.png`, `src/core/visual-fidelity.js`, `src/core/secondary-screens.js`, `index.html`, `sw.js`):**
   - Derived 6 local RGBA transparent-background PNG cutouts from `OWNER_ARTWORK/01_piano.png`–`06_harmonium.png` using local Python (`PIL`/`OpenCV`/`NumPy`/`SciPy`) with polynomial backdrop modeling, GrabCut segmentation, shadow/fringe decontamination, and lossless PNG optimization (originals untouched; zero external runtime services).
   - Placed selected instrument cutout in the Learn hero over a restrained semi-transparent `--qc-*` surface with responsive stacking on narrow screens, and precached all 6 PNGs in `sw.js`.
3. **Six-Instrument Chord Layout (`index.html`):**
   - **Piano, Harmonium, Harmonica:** 4 chords in a 2-column × 2-row grid (`data-chord-layout="grid-2x2"`, slots 0–1 top row, slots 2–3 bottom row) with expanded SVG clarity.
   - **Ukulele, Guitar, Bass:** Existing horizontal 4-chord strip (`data-chord-layout="horizontal"`) retained unchanged.
   - Active chord highlight (`data-active="true"`, `aria-current="step"`, `data-playing-bar`) stays strictly synchronized to actual playback/chord state (`win.activeSlot`, `state.currentBarIndex`, `state.isPlaying`).
4. **Prior M5.9 Review Closures (`src/core/ui-components.js`, `src/core/secondary-screens.js`, `index.html`):**
   - **Theme Contract:** Strictly four themes (`System`, `Light`, `Dark`, `Bright`; zero `Medium` label). `System` follows OS (`prefers-color-scheme: light` => `Light`, `dark` => `Dark`); explicit `Light`/`Dark`/`Bright` override `System`; visual references labelled Medium remain mapped to `Light` (`[data-theme="light"]`).
   - **My Journey Canonical Curriculum:** Exposed canonical `window.QCOACH_GRADE_SPECS = Object.freeze(QCOACH_GRADE_SPECS)` in `index.html` and removed hardcoded fallback grade definitions from `buildMyJourneyViewModel()`. If canonical Grade 1–8 data is missing or incomplete, My Journey renders a truthful unavailable state (`data-journey-unavailable="true"`).

## 3. Original-to-Derived Instrument Artwork Mapping
| Instrument | Original Source (Unchanged) | Derived Local Transparent PNG |
| :--- | :--- | :--- |
| Piano | `OWNER_ARTWORK/01_piano.png` (1460×1078, 3,115,826 B) | `assets/instruments/piano.png` (560×549, RGBA, 435,930 B) |
| Bass | `OWNER_ARTWORK/02_bass.png` (1460×1078, 2,553,127 B) | `assets/instruments/bass.png` (450×560, RGBA, 201,709 B) |
| Guitar | `OWNER_ARTWORK/03_guitar.png` (1460×1078, 2,657,514 B) | `assets/instruments/guitar.png` (443×560, RGBA, 214,518 B) |
| Ukulele | `OWNER_ARTWORK/04_ukulele.png` (1459×1078, 2,627,881 B) | `assets/instruments/ukulele.png` (445×560, RGBA, 197,028 B) |
| Harmonica | `OWNER_ARTWORK/05_harmonica.png` (1460×1078, 2,917,464 B) | `assets/instruments/harmonica.png` (560×273, RGBA, 195,248 B) |
| Harmonium | `OWNER_ARTWORK/06_harmonium.png` (1460×1078, 3,583,697 B) | `assets/instruments/harmonium.png` (560×430, RGBA, 396,566 B) |

## 4. Verification & Test Evidence
- **Baseline Tests (before changes):** `node --test tests/*.test.js` -> **168 passed, 0 failed, 0 skipped** (`M5_9_R1_1_BASELINE_RAW_TEST_LOG.txt`).
- **Full Regression + M5.9 R1.1 Focused Suite (after changes):** `node --test tests/*.test.js` -> **174 passed, 0 failed, 0 skipped** (`M5_9_R1_1_RAW_TEST_LOG.txt`, includes 6 new focused tests in `tests/m5_9_r1_1_coach_first_artwork_chords.test.js`).
- **Pack & Syntax/Secret Checks:**
  - `python3 scripts/validate_and_build_packs.py --check` -> 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors.
  - `python3 scripts/check_syntax_and_secrets.py` -> 4 inline scripts + `sw.js` + 59 `src/` modules, 0 errors; 75 client files, 0 secrets.
- **Live Headless Chromium Verification (`scripts/verify_m5_9_r1_1_browser.py`):**
  - 0 console errors, 0 uncaught exceptions, 10 browser screenshots captured under `M5_9_R1_1_BROWSER_EVIDENCE/` (Learn mobile 390×844 & desktop 1440×900, Light/Dark/Bright themes + System OS light/dark resolution, Piano/Harmonium/Guitar/Ukulele instrument artwork, Piano 2×2 chord grid + playback highlight progression, Ukulele horizontal chord strip, canonical My Journey).
- **Protected Modules Verified Byte-Identical:** `src/coach/qa-engine.js`, `src/coach/guided-practice.js`, `src/coach/longitudinal-engine.js`, all M3/M4/M5 core engines, and Supabase schema/migrations (0 changes).
