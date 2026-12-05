# QCoach Studio — M5.9 R1.3 Implementation Report

- **Date:** 5 December 2026
- **Milestone:** M5.9 R1.3 (Dedicated Guided Path & Skill Gym Secondary Pages + Stage Rhythm Grid & Bar-Rollover Timing Correction)
- **Status:** **For Independent Review and Owner UAT** (not architect-accepted, not UAT-passed; no GitHub commit/push/deployment performed)
- **Source Baseline:** M5.9 R1.2 (`QCoach_Studio_M5_9_R1_2_Return_2026-12-05.zip`, SHA-256 `c1667d69cd6689c0114b238dd67011d8453fa335d8d0aa3ae45ab54fa9ea55a1`; GitHub `main` @ `f9fba48df5803f7ff2696494f90a8e0ba1659e7d`)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-9-r1-3`

## 1. Dedicated Secondary Pages: Guided Path & Skill Gym (`src/core/secondary-screens.js`, `index.html`)
- Primary navigation remains strictly four destinations (`Learn`, `Songs`, `Stage`, `Tuner`).
- **Guided Path (`guided-path`):** Dedicated secondary page reached from Learn's Guided Path shortcut tile. Displays the active instrument's canonical Grade 1–8 curriculum, units, lesson sequence, completion state, and prerequisite/pass/merit/distinction gates. Launches selected lessons via existing `launchInteractiveDrill` (`guided-lesson` Stage route). Shows truthful unavailable state if canonical curriculum data is missing.
- **Skill Gym (`skill-gym`):** Dedicated two-level secondary page reached from Learn's Skill Gym shortcut tile:
  - **Level 1 (Category Index):** Dynamically lists ONLY non-empty categories from the active instrument's authoritative `drillLibrary` (`chords`, `transitions`, `strumming`, `warmup`, `scales`, `earkeys`, `songs`), plus `Triads` strictly where supported by the reviewed allowlist (`piano` and `harmonium` only; 6 explicit triad drills).
  - **Level 2 (Category Drill List):** Lists only that active instrument's drills for the chosen category with exact source ID, BPM, meter, and completion status. Selecting a drill launches it via `launchInteractiveDrill({ ...drill, isSkillGym: true })`. Returning from Stage restores the originating category drill list; back from category list returns to Skill Gym index; close returns to the originating Learn context without resetting state.

## 2. Stage Rhythm Grid & Bar-Rollover Timing (`src/stage/rhythm-grid.js`, `index.html`, `sw.js`)
- **Root Cause Fixed:** Previously, `renderStageFourChordAndStrum()` filtered out rest (`'-'`) and chuck (`'X'`) tokens before rendering (`pattern.filter(s => s === 'D' || s === 'U')`) and computed `curSub % visibleSteps.length`, causing an 8-subdivision bar to wrap prematurely at slot 6 (`6 % 6 = 0`) and repeat slot 0 on bar rollover.
- **Canonical Rhythm Grid (`src/stage/rhythm-grid.js`):** Preserves EVERY slot (`D`, `U`, `X`, `PICK`, `REST` `—`) without compression and renders aligned beat/subdivision columns with visually distinct beat numbers vs `&` offbeats and a concise legend:
  - **4/4 (8 slots):** `1  &  2  &  3  &  4  &`
  - **3/4 (6 slots):** `1  &  2  &  3  &`
  - **6/8 (6 slots):** `1  2  3  4  5  6` (compound duple accents on `1` and `4`)
- **Instrument Semantics:** Ukulele/Guitar show Down/Up strumming (`D ↓`, `U ↑`, `X ×`, `—`); Bass shows plucking semantics (`Bass Plucking Pattern`, `P ●`, `p ○`, `—`); Piano/Harmonium/Harmonica hide strumming arrows completely.
- **Transport Synchronisation:** `renderStageTick()` updates the rhythm grid and chord strip directly from the canonical transport clock on every subdivision/bar tick (zero independent timers/animations). Atomic bar rollover resets subdivision to `0` and advances the chord cursor cleanly across consecutive bars and repeated loops.

## 3. Verification & Evidence
- **Baseline Tests (before edits):** `174 passed, 0 failed, 0 skipped` (`M5_9_R1_3_BASELINE_RAW_TEST_LOG.txt`).
- **Full Regression + Focused M5.9 R1.3 Suite:** `node --test tests/*.test.js` -> **179 passed, 0 failed, 0 skipped** (`M5_9_R1_3_RAW_TEST_LOG.txt`, including 5 focused suites in `tests/m5_9_r1_3_guided_skillgym_rhythm.test.js`).
- **Live Headless Chromium Verification (`scripts/verify_m5_9_r1_3_browser.py`):** 0 console errors, 0 exceptions, 10 screenshots under `M5_9_R1_3_BROWSER_EVIDENCE/` covering Guided Path & Skill Gym (mobile & desktop), Ukulele Strumming -> Stage 4/4 grid, Stage 3/4 & 6/8 grids, Piano Triads category, and R1.2 mobile 360×800 CTA preservation.
- **Protected Modules:** `src/coach/qa-engine.js`, `src/coach/guided-practice.js`, `src/coach/longitudinal-engine.js`, `src/core/ui-components.js`, `src/core/visual-fidelity.js`, `src/core/onboarding.js`, `src/core/navigation.js`, `src/core/dashboard.js`, `src/core/coach-speech.js`, and all Supabase schemas verified byte-identical to R1.2.
