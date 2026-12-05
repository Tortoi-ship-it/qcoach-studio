# QCoach Studio — M5.9 R1.1 File Change Inventory

## Added Files
- `assets/instruments/piano.png` — Derived transparent RGBA PNG cutout from `01_piano.png`
- `assets/instruments/bass.png` — Derived transparent RGBA PNG cutout from `02_bass.png`
- `assets/instruments/guitar.png` — Derived transparent RGBA PNG cutout from `03_guitar.png`
- `assets/instruments/ukulele.png` — Derived transparent RGBA PNG cutout from `04_ukulele.png`
- `assets/instruments/harmonica.png` — Derived transparent RGBA PNG cutout from `05_harmonica.png`
- `assets/instruments/harmonium.png` — Derived transparent RGBA PNG cutout from `06_harmonium.png`
- `tests/m5_9_r1_1_coach_first_artwork_chords.test.js` — Focused M5.9 R1.1 automated test suite (6 tests)
- `scripts/verify_m5_9_r1_1_browser.py` — Live Chromium CDP verification & screenshot capture script
- `M5_9_R1_1_BROWSER_EVIDENCE/*` — 10 live browser screenshots + `m5_9_r1_1_browser_verification.json`
- `M5_9_R1_1_BASELINE_RAW_TEST_LOG.txt` — Pre-change baseline test log (168/168 passed)
- `M5_9_R1_1_RAW_TEST_LOG.txt` — Post-change full regression test log (174/174 passed)
- `M5_9_R1_1_IMPLEMENTATION_REPORT.md`, `M5_9_R1_1_CHANGE_INVENTORY.md`, `M5_9_R1_1_RELEASE_MANIFEST.md`, `M5_9_R1_1_KNOWN_LIMITATIONS.md`

## Modified Files
- `index.html` — Coach-first Learn hero (`"What shall we do today?"`), transparent owner artwork integration, 2×2 chord grid for Piano/Harmonium/Harmonica, System/Light/Dark/Bright theme radio & bootstrap (`OS light -> light`), and `window.QCOACH_GRADE_SPECS` exposure.
- `src/core/ui-components.js` — Updated `PREFERENCE_LABELS`, `THEME_LABELS`, and `detectSystemTheme` to System/Light/Dark/Bright (zero Medium; OS light -> `light`, OS dark -> `dark`).
- `src/core/visual-fidelity.js` — Added `heroArt` paths (`./assets/instruments/<inst>.png`) to all 6 `INSTRUMENT_ILLUSTRATIONS`.
- `src/core/secondary-screens.js` — Removed silent fallback grade definitions in `buildMyJourneyViewModel()`, added truthful unavailable state in `renderMyJourneyHtml()`, and added `artwork` PNG paths to `SUPPORTED_INSTRUMENTS`.
- `src/core/config.js` — Updated `serviceWorkerCacheName` to `qcoach-studio-v7-5-5-m5-9-r1-1`.
- `sw.js` — Bumped `CACHE_NAME` to `qcoach-studio-v7-5-5-m5-9-r1-1` and precached all 6 `./assets/instruments/*.png` cutouts.
- Existing tests updated for M5.9 R1.1 cache key / theme contract / canonical `gradeSpecs` / Coach-first prompt: `tests/final_remediation_sw_and_mic_notice.test.js`, `tests/m2_3_unified_learn_and_onboarding.test.js`, `tests/m2_ux_migration_and_entitlements.test.js`, `tests/m4_song_links_and_learn_ui_integration.test.js`, `tests/m5_5_1_design_system_and_theme_foundation.test.js`, `tests/m5_5_1_r1_corrective_regression.test.js`, `tests/m5_5_2_universal_stage_architecture.test.js`, `tests/m5_5_3_learn_workspace_redesign.test.js`, `tests/m5_5_4_focused_musician_ux_and_coach_presence.test.js`, `tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js`, `tests/m5_5_4_r1_2_final_ux_polish.test.js`, `tests/m5_5_4_r1_3_single_stage_heading.test.js`, `tests/m5_8_longitudinal_intelligence.test.js`, `tests/m5_9_secondary_screens.test.js`, `tests/r3_service_worker_install_reliability.test.js`, `tests/stage_visual_reconstruction_v1.test.js`, `tests/visual_fidelity_v1.test.js`.
- `CHECKSUMS_SHA256.txt` & `SHA256SUMS.txt` — Regenerated after freezing all files.

## Explicitly Untouched Protected Files
- `src/coach/qa-engine.js`, `src/coach/guided-practice.js`, `src/coach/longitudinal-engine.js`, all other `src/coach/*`, `src/stage/*`, `src/instruments/*`, `supabase/*`.
