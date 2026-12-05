# QCoach Studio — M5.9 R1.3.1 Stage Exit Auto-Pause Correction Report

- **Date:** 5 December 2026
- **Milestone:** M5.9 R1.3.1 (Mandatory Stage Exit Auto-Pause on top of M5.9 R1.3)
- **Status:** **For Independent Review and Owner UAT** (not architect-accepted, not UAT-passed; no GitHub commit/push/deployment performed)
- **Display Version:** `7.5.5` (unchanged)
- **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-9-r1-3-1`

## 1. Implementation Summary
- Added synchronous, idempotent `pauseStageOnExit(reason)` in `index.html` (`window.pauseStageOnExit` and `QCoach.stageExitGuard.pauseOnStageExit`) reusing the existing Stage transport/audio controller (`stopPlayback()`, Web Audio `state.audioCtx.suspend()`, `cancelCountdown()`, `stopVocalHumVoice()`, `hiddenAudioPlayer.pause()`, `pauseYouTubeIfActive()`, `speechSynthesis.cancel()`).
- Preserves exact activity identity, `state.currentBarIndex`, and `state.currentSubdivisionIndex` (sets `state.isPaused = true`, `state.pausedReason = reason`; never resets, completes, or abandons the activity).
- Wired synchronously into **every** Stage exit navigation trigger:
  1. Primary navigation (`switchTab` to Learn, Songs, or Tuner)
  2. Secondary navigation (`openSecondaryScreen` in `src/core/secondary-screens.js` for Guided Path, Skill Gym, My Journey, Level Readiness, My Progress, Achievements, Settings, Coach Preferences)
  3. Browser history (`popstate`) and route changes (`hashchange`)
  4. Instrument switch (`syncInstrumentUi`)
- On return to Stage, displays the preserved activity in a paused state with zero auto-resume. Explicit user Resume (`startPlayback`) clears `state.isPaused` and continues once from the preserved transport position.
- Scope boundary respected: did not add `visibilitychange` tab-background auto-pause.

## 2. Verification & Evidence
- **Automated Regression + Focused M5.9 R1.3.1 Suite:** `node --test tests/*.test.js` -> **182 passed, 0 failed, 0 skipped** (`M5_9_R1_3_1_RAW_TEST_LOG.txt`, up from 179/179 R1.3 baseline).
- **Live Headless Chromium Verification (`scripts/verify_m5_9_r1_3_1_stage_exit_browser.py`):** Verified all 7 triggers (Stage → Learn [song], Stage → Songs [Skill Gym drill], Stage → Tuner [guided lesson], Stage → Guided Path, Stage → Skill Gym [active count-in], browser `popstate`, and instrument switch) with 0 console errors, 0 exceptions, 350ms post-exit zero-drift check, paused return check, explicit Resume check, and 3 browser screenshots under `M5_9_R1_3_1_BROWSER_EVIDENCE/`.
- **Pack, Syntax, Secret & Artwork Checks:** `validate_and_build_packs.py --check` (0 errors), `check_syntax_and_secrets.py` (60 `src/` modules, 0 syntax errors, 0 secrets), `generate_all_song_artwork.py --check` (221/221 verified, 0 modified).
- **Protected Modules:** `src/coach/qa-engine.js`, `src/coach/guided-practice.js`, `src/coach/longitudinal-engine.js`, and all Supabase schemas untouched.
