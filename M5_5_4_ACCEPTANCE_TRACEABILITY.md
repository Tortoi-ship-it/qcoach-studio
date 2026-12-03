# QCoach Studio M5.5.4 — Acceptance Traceability Matrix

**Release Status:** `NOT AUTHORISED` — Developer Verification Record (Independent Architect Acceptance Pending)

| ID | Priority | Verification Evidence | Developer Check |
|---|---|---|---|
| `AC-001` | P0 | `#zoneStickyBeatBar` & `#zoneBottomDock` inside `#viewStage`; `navigation.js` sets `hidden` + `inert` + `aria-hidden` off-Stage; verified in `m5_5_4_focused_musician_ux_and_coach_presence.test.js` & Chromium telemetry | PASS |
| `AC-002` | P0 | `#zoneBottomDock` contains centered `#btnPlayPause` only; Restart, BPM `+/-`, BPM readout, presets, Auto-Ramp removed | PASS |
| `AC-003` | P0 | `#sliderBpm` kept in Settings only; `state.autoRampEnabled = false` and ramp loop disabled | PASS |
| `AC-004` | P0 | `#zoneHeader` shows `QCoach`, `#headerLearnerName`, `#headerLevelBadge`; song/artist/bar counters moved into Stage | PASS |
| `AC-005` | P0 | `formatPracticeLevelLabel('expert') === 'Advanced'`; `data-skill="expert"` and internal enum preserved | PASS |
| `AC-006` | P0 | Stage category/instrument/status/surface-meta pills, lesson threshold banner, and default mix row removed from active Stage | PASS |
| `AC-007` | P0 | Active chord + fretboard, Up Next, bar progression, lyrics, and melody contour preserved on Stage (`stage_1440x900_dark_ukulele_lesson.png`) | PASS |
| `AC-008` | P0 | Activity-aware Stage rendering & 6-instrument renderers verified across M5.5.2 + M5.5.4 suites | PASS |
| `AC-009` | P0 | `#firstLaunchWelcomeStrip` (`Quick Start` / `Full Guide`) removed from Stage; `#btnOpenHelpModal` reachable in Settings | PASS |
| `AC-010` | P0 | `#btnToggleStageYouTube` gated by valid linked `youtubeUrl` and non-drill activity; `#btnToggleWaitMode` preserved contextually | PASS |
| `AC-011` | P0 | M5.5.2 Stage shell Play/Interrupt/Resume/Complete/Done/Next lifecycle passes 100%; `#qcStageShellActions` shown only on completion | PASS |
| `AC-012` | P0 | Learn hero retains single `#btnLearnPrimaryCta` and concise `#learnHeroDrillsBadge` (`0 / 48`) | PASS |
| `AC-013` | P0 | `#learnHeroPlanBadge` (`QCoach Free`) and `.qc-learn-instrument-pill` removed from Learn hero | PASS |
| `AC-014` | P0 | `#learnSyncStatusBar` removed from Learn; `#settingsSyncStatusText` in Settings + error-only `#learnSyncErrorAlert` | PASS |
| `AC-015` | P0 | `Lessons` / `Practice`, `Suggested level`, `Level Check`, `Play without hints` displayed; internal IDs unchanged | PASS |
| `AC-016` | P1 | Secondary plan/readiness/placement/achievements consolidated under `<details id="learnYourProgressDisclosure">` (`Your progress`) | PASS |
| `AC-017` | P1 | Songs search primary; filters under `<details id="songbookFiltersDisclosure">`; Request a Song & Setlists preserved | PASS |
| `AC-018` | P0 | Tuner layout & Guitar/Bass/Ukulele tabs preserved (`tuner_1440x900_dark.png`, `tuner_360x800_light.png`) with zero global controls | PASS |
| `AC-019` | P0 | `APP_META.displayVersion === '7.5.5'`; Settings heading reads `QCoach v7.5.5` + `Settings & Configuration` | PASS |
| `AC-020` | P0 | `resolveSafeDisplayName` blocks email strings and falls back to `Learner` / `Guest` | PASS |
| `AC-021` | P1 | Compact `QCoach` primary teacher present on Learn (`#coachWeakSpotCard`) and Stage (`#stageCoachStrip`) | PASS |
| `AC-022` | P1 | Default modality `voice_text`; exact `captionText === spokenText` verified | PASS |
| `AC-023` | P1 | `voice_text`, `voice_only`, `text_only` supported with strict guest-local vs. per-UID account isolation | PASS |
| `AC-024` | P1 | QCoach-owned `src/core/coach-speech.js` handles missing API, empty voices, autoplay block, and errors with text fallback | PASS |
| `AC-025` | P1 | Zero speech on passive page load; `setActivePlaying(true)` suppresses/queues noncritical speech; `stop()` / `setMuted()` available | PASS |
| `AC-026` | P0 | All 4 themes (`system`, `light`, `dark`, `bright`) and 5 viewports verified with `0px` horizontal overflow | PASS |
| `AC-027` | P0 | All 6 instruments (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`) verified | PASS |
| `AC-028` | P0 | Zero protected engine/schema/sync/entitlement rewrites (`M5_5_4_ARCHITECTURAL_CONTRACTS_AUDIT.md`) | PASS |
| `AC-029` | P0 | Central `displayVersion: '7.5.5'` and unique SW cache `qcoach-studio-v7-5-5-m5-5-4` with scoped old-cache retirement | PASS |
| `AC-030` | P0 | Complete replacement ZIP, change inventory, UI audit, tests, logs, screenshots, limitations, manifest, and SHA-256 supplied | PASS |
