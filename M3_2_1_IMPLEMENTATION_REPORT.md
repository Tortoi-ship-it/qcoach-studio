# QCoach Studio — M3.2.1 Implementation Report (`v7.3.2-m3.2.1`)

**Target Release:** `7.3.2-m3.2.1`  
**Working Source Modified:** `qcoach_studio_v7_3_2_m3_2.zip` (verified SHA-256 `d7fb43041731388ae48c69e024179b15f9d0ef7042751f9523835b590b3d871d`, `927,707` bytes)  
**Original Accepted Production Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Date:** 2026-12-02  

---

## Resolution of All Three Release Blockers (WP A, WP B, WP C)

### Work Package A — Enforce Independent Mode Against Actual `index.html` Controls (`A02`–`A14`)
- Audited the delivered `index.html` and added a machine-readable `REAL_PROHIBITED_CONTROL_INVENTORY` (15 verified real DOM IDs) + `REAL_PERMITTED_CONTROL_INVENTORY` (`btnMuteBeat`) in `src/core/assessment-contracts.js`:
  - `btnToggleWaitMode`, `btnWaitModeSkip`, `btnDrillWeakSpotsWait`, `btnToggleAutoSlowdownSetting`, `btnCoachDiagSlowdown`, `btnBpmMinus`, `btnToggleStageYouTube`, `btnStageVoiceCoach`, `btnStageTtsLyrics`, `btnToggleNextDiagram`, `btnToggleChordChangeCue`, `btnAuditionNowChord`, `btnAuditionNextChord`, `btnMuteMusic`, `btnMuteVocal`.
- Replaced the mismatched M3.2 listeners in `index.html` with capture-phase `document` click and keydown (`Enter`/`Space`) delegation (`guardProhibitedControlEvent` / `lookupRealProhibitedControl`) covering all static real IDs and any dynamically inserted controls (`data-m3-prohibited-aid`), plus direct `switchTab(tabName)` and `[data-tab]` interruption hooks.
- Added `auditIndependentControlIntegrity()` in `src/core/assessment-runtime.js` called at the top of `finishPracticeAttempt()` to catch programmatic state bypasses before any mastery write.
- Preserved `btnMuteBeat` (metronome/pulse) as permitted (no correctness reveal) and verified exact pre-attempt Guided settings restore on completion, cancel, navigation, mic denial, and injected exception.

### Work Package B — Sequence-Level Scale & Melody Evidence (`A15`–`A20`)
- Added `VERIFIED_SEQUENCE_TARGETS` in `src/core/assessment-contracts.js` for authoritative `drill-sc-cmaj` across all 6 instruments (with instrument-authentic octaves: Guitar `C3–C4`, Bass `C2–C3`, Ukulele/Piano/Harmonium `C4–C5`, Harmonica `C5–C6`).
- Updated `normalizeDrillToTaskSpec()` so scale/melody drills map to `taskType: 'melody_sequence'` using ONLY explicit or verified sequence targets; drills without a verified sequence set `sequenceMetadataAvailable: false`, `expectedNote: null`, `qualifiesForMastery: false` (never falling back to single-tonic evaluation).
- Implemented `assessNoteSequence()` in `src/core/assessment-audio.js` checking full ordered alignment, exact octave + pitch accuracy, extra-note penalty, and anti-shortcut rejection (tonic-only, repeated tonic, missing middle note, wrong order, wrong octave, silence, noise, or insufficient events cannot qualify).
- Fixed a subtle YIN sub-octave edge case in `estimatePitchYIN()` so `preferLowFundamental` only drops an octave when `cmndf[2*tau]` is strictly deeper than `cmndf[tau]` (`< minVal - 0.01`), preserving both Bass `E1 (41.2 Hz)` harmonic tracking and pure-sine `C3 (130.8 Hz)` scale accuracy.

### Work Package C — Progression-Level Chord Evidence (`A21`–`A26`)
- Updated `normalizeDrillToTaskSpec()` so drills with `>= 2` distinct chords map to `taskType: 'chord_progression'` with ordered `expectedProgression` preserving repetitions (while one-chord drills stay `chord_and_rhythm`, and Bass is NEVER treated as a polyphonic chord progression).
- Implemented `assessChordProgression()` in `src/core/assessment-audio.js` and wired it into `assessment-runtime.js` `aggregateWindowSummaries()` + `assessment-engine.js` (`res.passed !== false`), rejecting first-chord-only, repeated first chord, missing middle chord, wrong order, wrong chord, silence, ambiguous/noisy signal, and insufficient chord changes.
