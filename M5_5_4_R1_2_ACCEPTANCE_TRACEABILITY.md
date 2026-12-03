# QCoach Studio M5.5.4 R1.2 — Acceptance Traceability Matrix

| ID | Priority | Status | Evidence |
|---|---|---|---|
| R12-01 | P1 | PASS | `#stageLessonGoalBanner` permanently hidden via CSS + `updateStageLessonGoalBanner()` enforcing `hidden` & `aria-hidden="true"`; verified `stageLessonGoalBannerVisible: false` on guided lesson, Weak-Spot drill, song, and all 6 instruments (`stage_active_ukulele_lesson_1440x900_dark.png`, `stage_active_weakspot_drill_1440x900_dark.png`, `all_six_instruments_stage_state.json`). |
| R12-02 | P1 | PASS | Assessment thresholds, `getUnitMasteryRules`, timing windows, scoring, diagnosis, and completion unchanged; 58/58 protected files verified unchanged (`M5_5_4_R1_2_CHANGE_INVENTORY.md`, `tests/m5_5_4_r1_2_final_ux_polish.test.js`). |
| R12-03 | P1 | PASS | `#qcStageShellTitle` is the sole visible Stage title; `#headerSongTitle` kept hidden (`headerSongTitleVisible: false`) across guided lesson, Weak-Spot drill, song, and all 6 instruments. |
| R12-04 | P1 | PASS | Compact `Bar n/total` remains visible and updates (`barReadoutVisible: true`, `barPosition: "1/8"` / `"1/20"` in Stage screenshots and JSON sidecars). |
| R12-05 | P1 | PASS | Coach `brandNew` scenario displays `Start Here` and `Begin with your first lesson...` with zero `Level 0` or `Unit 0` text (`learn_desktop_1440x900_light.png`, `learn_desktop_1440x900_light.json`, `tests/m5_5_4_r1_2_final_ux_polish.test.js`). |
| R12-06 | P1 | PASS | `All-Down Metronome Lock` renders as `Steady Down-Strumming` in Learn tiles and prerequisite copy via presentation-only `formatLearnerDisplayTitle()`; canonical `drill-st-down` ID and `packs/syllabus.json` unchanged (`learn_desktop_1440x900_light.png`). |
| R12-07 | P2 | PASS | Complete before/after learner-facing terminology audit documented in `M5_5_4_R1_2_UI_TERMINOLOGY_INVENTORY.md`. |
| R12-08 | P2 | PASS | `isActuallyVisible()` checks computed styles, `hidden`, `aria-hidden`, `inert`, client rects, and closed `<details>` ancestors; verified in Node (`tests/m5_5_4_r1_2_final_ux_polish.test.js`) and live browser sidecars. |
| R12-09 | P2 | PASS | Sidecars report `learnProgressStripInDom`, `learnProgressStripVisibleOnDefault`, and `learnYourProgressDisclosureOpen` as distinct fields (`learn_desktop_1440x900_light.json`, `learn_mobile_360x800_dark.json`, `learn_desktop_1440x900_light_progress_open.json`). |
| R12-10 | P1 | PASS | Closed Learn captures report `inDom: true, visible: false, open: false`; open capture reports `inDom: true, visible: true, open: true` — PNG and JSON match 100%. |
| R12-11 | P0 | PASS | All R1.1 features retained: 6-instrument active Stage matrix, invalid-descriptor ERROR fallback, Voice + Text teacher lifecycle, active-play suppression, stale-cue discard, account/guest isolation, and conditional Up Next Diagram. |
| R12-12 | P0 | PASS | 58/58 protected files (`src/stage/*`, `src/instruments/*`, `packs/*`, `supabase/*`, core engines) match R1.1 baseline SHA-256 identically. |
| R12-13 | P0 | PASS | 82/82 Node tests passed (0 failed, 0 skipped), pack validator 0 errors, syntax & secret validator 0 findings (`M5_5_4_R1_2_RAW_TEST_LOG.txt`). |
| R12-14 | P0 | PASS | Complete replacement ZIP, internal checksum manifests, external `.sha256.txt` sidecar, reports, raw logs, and `M5_5_4_R1_2_VISUAL_EVIDENCE/` delivered. |
