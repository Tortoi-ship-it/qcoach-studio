# QCoach Studio M5.5.4 — Implementation Report

**Milestone:** M5.5.4 — Focused Musician UX & Coach Presence (`NOT AUTHORISED` — pending independent architect review)  
**Working Baseline:** `QCoach_Studio_M5_5_3_R1_2_GitHub_UAT_Upload.zip` (`5eede532b83c390d684f4490385d52bc112fb2e904a3b691a31a92207aa6cb65`)

---

## 1. Executive Summary

Implemented the owner-directed M5.5.4 presentation, control-ownership, plain-language, and Voice + Text primary teacher foundation across `index.html`, `src/core/coach-speech.js` (new), `src/core/navigation.js`, `src/core/config.js`, `src/stage/stage-shell.js` (presentation-only `renderShellDom`), and `sw.js`. Zero protected learning, assessment, achievement, sync, entitlement, Supabase, or instrument engines were rewritten.

## 2. Work Completed by Area

1. **Stage-Only Control Ownership & Transport (`AC-001`–`AC-003`, `AC-018`):**
   - Moved `#zoneStickyBeatBar` (default hidden, rhythm-contextual) and `#zoneBottomDock` strictly inside `#viewStage`.
   - Updated `src/core/navigation.js` (`applyStageControlOwnership` + `switchTab`) to mark inactive views and Stage-only controls `hidden`, `aria-hidden="true"`, and `inert` on Learn, Songs, and Tuner.
   - Reduced `#zoneBottomDock` to a single persistent centered **Play / Pause** (`#btnPlayPause`) control. Removed Restart, BPM `-5`/`+5`, BPM readout, Slow/Steady/Full presets, and Auto-Ramp from active Stage; reconciled `state.autoRampEnabled = false`; retained `#sliderBpm` in Settings only.
2. **Focused Stage Playing Surface (`AC-006`–`AC-011`):**
   - Simplified `#qcStageShellBar` & `renderShellDom` to show a quiet corner musical task title (stripping generic prefixes like `Weak Spot Fix:`), hiding category/instrument/status/surface-meta badges, and showing `#qcStageShellActions` (`✓ Done`, `Next →`) only at `COMPLETION_READY` / `COMPLETED`.
   - Removed `#firstLaunchWelcomeStrip` (`Quick Start` / `Full Guide`) and default Stage mix-mode row from active Stage; kept Help reachable from Settings.
   - Gated `#btnToggleStageYouTube` (`YouTube Sync`) strictly to songs with a valid linked YouTube video ID.
   - Added compact `#stageCoachStrip` subordinate to the musical workspace.
3. **Learn Simplification & Plain Language (`AC-012`–`AC-016`):**
   - Removed `#learnHeroPlanBadge` (`QCoach Free`), `.qc-learn-instrument-pill`, `#learnHeroDetails`, and routine `#learnSyncStatusBar` from Learn hero; preserved concise drill count (`0 / 48`) and single primary CTA (`#btnLearnPrimaryCta`), plus hidden-by-default `#learnSyncErrorAlert` for real sync failures.
   - Renamed learner-facing pathway tabs to **Lessons** and **Practice** while preserving internal container IDs and curriculum/evidence keys.
   - Consolidated `Today's 10-Min Plan`, `Skill details`, `Check your level`, and `Achievements & Milestones` under one **`Your progress`** disclosure (`#learnYourProgressDisclosure`).
   - Replaced jargon labels (`Indicative Level (Unverified)` → `Suggested level`, `Gate-Pass` → `Level Check`, `Independent Check` → `Play without hints`).
4. **Shared Header, Safe Identity, Settings & Versioning (`AC-004`, `AC-005`, `AC-019`, `AC-020`, `AC-029`):**
   - Shared header now shows `QCoach`, safe learner display name (`#headerLearnerName`: `Guest`, `Learner`, or trusted non-email profile name — never email), and selected practice level (`Beginner` / `Intermediate` / `Advanced`, mapping internal `expert` → `Advanced`). Removed active song title/artist/bar counters and competing Help button from `#zoneHeader`.
   - Added central `APP_META.displayVersion: '7.5.5'` in `src/core/config.js`; replaced stale `QCoach v7.2.4-m2.3-R1.1 Settings & Configuration` with `QCoach v7.5.5` + `Settings & Configuration`.
   - Advanced `sw.js` and `APP_META.serviceWorkerCacheName` to `qcoach-studio-v7-5-5-m5-5-4` and precached `./src/core/coach-speech.js`.
5. **Integrated Voice + Text Primary Teacher (`AC-021`–`AC-025`):**
   - Created `src/core/coach-speech.js` (`QCoach.coachSpeech`) with `voice_text` default, `voice_only`, and `text_only`; strict guest-local (`qcoach_coach_modality_v1`) vs. signed-in account-scoped (`qcoach_coach_modality_v1:user:<uid>`) isolation; QCoach-owned `speechEngine` adapter; exact caption/speech parity; zero page-load autoplay; active-playing speech suppression/queueing; and graceful text fallback when speech APIs or voices are unavailable.
6. **Songs & Tuner (`AC-017`, `AC-018`):**
   - Wrapped Songs category/level filter chips inside `<details id="songbookFiltersDisclosure">` (`Filters`) while keeping search primary and Request a Song / Setlists intact.
   - Preserved `#viewTuner` layout and workflow unchanged, now free of global practice controls.
