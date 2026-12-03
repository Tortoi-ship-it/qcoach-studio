# QCoach Studio M5.5.4 R1.1 — Acceptance Traceability Matrix

| ID | Priority | Status | Verification Evidence |
|---|---|---|---|
| R11-01 | P0 | PASS | Real Learn-to-Stage launch on `https://qcoach.localtest` reaches `status: "active"`, `lastError: null`, `fallbackVisible: false` (`stage_active_ukulele_lesson_1440x900_dark.png`, `.json`, `all_six_instruments_stage_state.json`). |
| R11-02 | P0 | PASS | Descriptor, instrumentId, rendererKey, fretboard/keyboard visual, and chord/note content match per instrument across Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium (`all_six_instruments_stage_state.json` + 3 materially distinct Stage screenshots). |
| R11-03 | P0 | PASS | Invalid/mismatched descriptor enters `status: "error"`, populates `lastError`, and visibly shows `Activity unavailable` (`tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js` + `all_six_instruments_stage_state.json` `invalidDescriptorNegativePath`). |
| R11-04 | P1 | PASS | Learn displays one dominant next-action CTA (`▶ Start Learning`) and one compact progress pill (`0 / 48 lessons`) at desktop/tablet/mobile (`learn_desktop_1440x900_light.png`, `learn_mobile_360x800_dark.png`, `learn_tablet_768x1024_bright.png`). |
| R11-05 | P1 | PASS | Duplicate Grade/Novice strip, Today 0/3, `0/6 Done`, `Pass ≥ 65%`, `Full Journey (0/48 Mastered)`, and `Jump to Grade 2` removed from primary surface and consolidated inside `Your progress` (`learnProgressStripVisibleOnDefault: false`, verified by automated DOM test + screenshots). |
| R11-06 | P1 | PASS | Learn copy audited and translated to plain learner language (`M5_5_4_R1_1_UI_TERMINOLOGY_INVENTORY.md`). |
| R11-07 | P1 | PASS | Real `stageShell` `active` transition fires `teacher.onActivityReady(...)`, updating `#stageCoachCaption` with descriptor-grounded text; speaks only when `userInitiated: true` (`tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js` + Stage screenshots). |
| R11-08 | P1 | PASS | Clicking Stage `❓ Help` (`#btnStageCoachHelp`) calls `teacher.onHelpRequested(...)` with live chord/fret/instrument context (`coach_voice_text_and_help_1440x900_light.png`, `.json`). |
| R11-09 | P1 | PASS | `teacher.onStepChanged(...)` delivers concise section cue once per `(sessionToken, transitionKey)` and skips `isOrdinaryBarTick: true` and duplicates (`tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js`). |
| R11-10 | P1 | PASS | `teacher.onActivityCompleted(...)` requires `verified: true` and matching `sessionToken`; summarizes only trusted `scorePct`/`passed` + one next step; rejects unverified or stale completion payloads. |
| R11-11 | P0 | PASS | `startPlayback()` suppresses speech via `setActivePlaying(true)`; `stopPlayback()` releases only if queued cue still matches active `sessionToken`/`userScope`/`instrumentId`, discarding stale cues (`staleDiscardedCount >= 1`). |
| R11-12 | P0 | PASS | `voice_text` default preserved; `voice_only` and `text_only` verified (`coach_text_only_1440x900_light.png`); guest vs Account A vs Account B isolation verified in automated tests. |
| R11-13 | P1 | PASS | Automated parity assertion confirms `delivery.captionText === delivery.spokenText` for `voice_text`. |
| R11-14 | P1 | PASS | Passive page load produces zero speech; blocked/unavailable speech falls back to visible text with quiet hint without overwriting saved modality preference. |
| R11-15 | P2 | PASS | `#optionalNextFretboardRow` is completely removed from layout & accessibility tree when no valid distinct next diagram exists (`stage_up_next_diagram_hidden_1440x900_dark.png`), and renders cleanly when present (`stage_up_next_diagram_present_1440x900_dark.png`). |
| R11-16 | P1 | PASS | Stage keeps Play/Pause only; no manual BPM, restart, generic prefixes, or Quick Start (`stage_controls_inventory_1440x900_dark.png` + `tests/m5_5_4_focused_musician_ux_and_coach_presence.test.js`). |
| R11-17 | P1 | PASS | YouTube Sync and Wait for Me remain contextually gated by capability (`stage_active_guitar_song_390x844_light.png`, `stage_active_ukulele_lesson_1440x900_dark.png`). |
| R11-18 | P0 | PASS | All 6 instruments (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`) verified active in real Chromium (`all_six_instruments_stage_state.json`) + pack validator. |
| R11-19 | P0 | PASS | Learn, Songs, and Tuner have zero Stage transport/pattern controls (`learn_*`, `songs_*`, `tuner_*` screenshots + `navigation.js` tests). |
| R11-20 | P0 | PASS | 77/77 Node tests pass (0 fail, 0 skip), pack validator (0 errors), syntax & secret validator (0 findings); raw output in `M5_5_4_R1_1_RAW_TEST_LOG.txt`. |
| R11-21 | P0 | PASS | 58 protected files (`src/stage/*`, `src/instruments/*`, `packs/*`, `supabase/*`, core engines) verified by SHA-256 against working baseline: 0 changes (`M5_5_4_R1_1_CHANGE_INVENTORY.md`). |
| R11-22 | P1 | PASS | All 15 screenshots captured on `https://qcoach.localtest:<port>/index.html` (`isSecureContext: true`, `hasMicUnavailableWarning: false`, `horizontalOverflow: false`). |
| R11-23 | P0 | PASS | Complete replacement ZIP, internal checksums (`CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`), external `.sha256.txt` sidecar, reports, raw logs, and visual evidence delivered. |
