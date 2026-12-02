# QCoach Studio — M3.2 Implementation Report (`v7.3.2-m3.2`)

**Milestone:** M3.2 — Assessment Evidence Fidelity & Live UX Hardening  
**Release ID:** `7.3.2-m3.2`  
**Working Baseline Modified:** `qcoach_studio_v7_3_1_m3_1.zip` (`564de238d7c1265c1579e411c65b0b3c3909fa3589615b962454cc384ebe1512`)  
**Original Accepted Production Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Date:** 2026-12-02  

---

## Resolution of All 8 Work Packages (WP1–WP8)

1. **WP1 — Honest Fast Placement Provenance (`M32-01..M32-05`):**
   - Updated `#btnM3ProbePass` and `#btnM3ProbeNeedsWork` in `index.html` to submit `{ passed: true/false, score: null, confidence: 'low', evidenceClass: 'self_check' }` (removed fabricated `85`/`45` scores, `high` confidence, and `audio_guided` labels).
   - Updated `assessment-placement.js` so self-report responses still drive quick adaptive branching (2–3 probes for experienced learners, immediate Novice for beginners, immediate skip/no-mic fallback), while keeping `placementStatus: 'provisional'`, `placementConfidence: 'low'`, `provenanceClass: 'self_check'`, and `isIndependentMastery: false`.
2. **WP2 — Bounded Multi-Window Audio Capture (`M32-06..M32-09`):**
   - Replaced single-final-frame evaluation in `assessment-runtime.js` with non-overlapping incremental window analysis (`MAX_INCREMENTAL_WINDOWS = 64` summaries + max 4 bounded transient PCM windows discarded on attempt end).
   - `aggregateWindowSummaries()` aggregates representative valid windows (median score across valid windows) so an earlier clean performance is preserved even if the final frame is silence, while all-silence/insufficient windows return honest `unassessable`.
   - Added explicit minimum-window guard in `assessment-audio.js` `estimatePitchYIN()` for Bass low fundamentals (`preferLowFundamental`, `minHz: 36 Hz`).
3. **WP3 — Wired Real Onset Detector & Task Beat Grid (`M32-10..M32-12`):**
   - Moved `QCoach.assessmentRuntime.feedLivePcmFrame()` in `index.html` `chordListenLoop()` AFTER `isStrumOnset` is computed, passing genuine `isStrumOnset ? nowMs : null`, note-duration tracking (`durationMs`), and `frameTimeMs`.
   - Built task-specific `expectedBeatsMs` from real drill metadata (`bpm`, `meter`, `splitBar`, `chords.length`) via `buildExpectedBeatGridMs()` and evaluated rhythm over the elapsed capture span only when `>= 2` observed onsets AND a valid beat grid exist; otherwise `rhythmScore` stays `null` and is disclosed as unmeasured.
4. **WP4 — Real Six-Instrument Drill Normalizer (`M32-13..M32-15`):**
   - Added `normalizeDrillToTaskSpec()` in `assessment-contracts.js` used directly by `beginPracticeAttempt()` and `launchInteractiveDrill()` with real guitar capo and harmonium notation context.
   - Maps all 6 real `packs/syllabus*.json` drill models accurately: Piano/Harmonium distinguish chords vs scale/melody; Bass single-root drills map unambiguously to low-register fundamentals (`E1`–`D#2`) while multi-chord/unannotated Bass and Harmonica drills set `pitchMetadataAvailable: false` (formative only, never guessing a note).
5. **WP5 — Independent Mode Controls Real `index.html` `state` (`M32-16..M32-20`):**
   - `enforceRealIndependentControls()` snapshots and enforces actual `index.html` `state` flags (`waitModeEnabled`, `autoSlowdownEnabled`, `ytSyncEnabled`, `mp3UkeOverlayEnabled`, `chordChangeCueEnabled`, `showNextFretboardDiagram`, `ttsEnabled`, `ttsSingLyricsEnabled`, `musicMuted`, `vocalMuted`, `m3IndependentAttemptActive`) while keeping `beatMuted` (metronome) permitted.
   - Wired real mid-attempt aid listeners (`#btnWaitModeToggle`, `#btnAutoSlowdownToggle`, `#btnYtSyncToggle`, `#btnTtsToggle`) and tab-navigation interruption listeners (`#tabLearn`, `#tabSongbook`, `#tabTuner`) in `index.html` to downgrade tainted attempts and restore exact pre-attempt Guided settings on completion, cancel, navigation, or failure.
6. **WP6 — Real Practice-Session Identity Lifecycle (`M32-21..M32-25`):**
   - Implemented `SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000` (30-min idle rotation) + scoped persistence (`qcoach_u_<uid>_<inst>_practice_session_v1`) + `visibilitychange` hook in `index.html`, ensuring same-session reuse within an active session and clean rotation across idle/reload/explicit new session while isolating accounts and instruments.
7. **WP7 — Live App-Handler Integration Harness (`M32-27..M32-28`):**
   - Added `tests/m3_2_fidelity_and_live_harness.test.js` (8 integration groups) executing the actual `index.html` M3.2 bridge handlers in a controlled `vm` DOM harness against real `packs/syllabus*.json` drills; total suite now **140/140 PASS**.
8. **WP8 — Provisional Heuristic Rubric Labels (`M32-26`):**
   - Labelled all task-specific pass thresholds explicitly as `calibrationStatus: 'provisional_heuristic'` (never claiming empirical calibration).
