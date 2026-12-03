# QCoach Studio M5.5.4 — Source-Level UI & Terminology Audit Inventory

Every audited UI element and terminology string across Learn, Stage, Songs, Tuner, Shared Header, and Settings:

| Original Element / String | File / Location | Decision | Rationale | New Location / Replacement |
|---|---|---|---|---|
| `#zoneStickyBeatBar` (global sticky beat/pattern strip) | `index.html` (above `<main>`) | **Move** | Leaked onto Learn, Songs, and Tuner (`AC-001`) | Mounted inside `#viewStage`, hidden by default, `inert` off-Stage |
| `#zoneBottomDock` (global bottom transport dock) | `index.html` (below `<main>`) | **Move & Simplify** | Leaked onto Learn, Songs, and Tuner; contained non-essential tempo/restart controls (`AC-001`, `AC-002`) | Mounted inside `#viewStage` with centered `#btnPlayPause` ONLY |
| `#btnRestartSection`, `#btnBpmMinus`, `#bpmReadout`, `#btnBpmPlus`, `.speed-preset-btn`, `#btnToggleAutoRamp` | `index.html` (`#zoneBottomDock`) | **Remove from Stage** | Stage transport is Play/Pause only; no BPM readout/controls or Auto-Ramp on active Stage (`AC-002`, `AC-003`) | Removed from Stage; manual Tempo `#sliderBpm` kept in Settings only; `state.autoRampEnabled = false` |
| `#headerSongTitle`, `#headerSongArtist`, `#currentBarReadout`, `#totalBarsReadout` | `index.html` (`#zoneHeader`) | **Move** | Song/bar metadata must not appear in shared header outside Stage (`AC-004`) | Moved into Stage-only `#stageSongContextMeta` inside `#viewStage` |
| `#headerBrandName`, `#headerLearnerName`, `#headerLevelBadge` | `index.html` (`#zoneHeader`) | **Add / Keep** | Shared chrome shows `QCoach`, safe non-email display name, and selected practice level (`AC-004`, `AC-020`) | Top-left shared header |
| `#btnOpenHelpModal` (in `#zoneHeader`) | `index.html` (`#zoneHeader`) | **Move** | Competed with 4 primary nav tabs on mobile (`AC-009`) | Moved inside Settings drawer (`⋮`) as `? Help & Quick Guide` |
| `#firstLaunchWelcomeStrip` (`Quick Start` / `Full Guide`) | `index.html` (`#viewStage`) | **Remove** | Tutorial clutter on active playing surface (`AC-009`) | Removed from Stage; Help reachable in Settings |
| `#stageLessonGoalBanner` (unit/lesson/threshold banner) | `index.html` (`#viewStage`) | **Hide / Remove from active canvas** | Duplicated title and exposed pass thresholds on active Stage (`AC-006`) | Permanently hidden compatibility container |
| `#qcStageShellActivityBadge`, `#qcStageShellInstrumentBadge`, `#qcStageShellStatusPill`, `#qcStageShellSurfaceMeta` | `index.html` / `src/stage/stage-shell.js` | **Hide from active canvas** | Generic category/instrument/status pills cluttered Stage (`AC-006`) | Hidden in active Stage; `#qcStageShellTitle` shows quiet corner musical task name |
| `#qcStageShellActions` (`← Learn`, `✓ Done`, `Next →`) | `index.html` / `src/stage/stage-shell.js` | **Gate to completion** | Must not appear as permanent chrome during playing (`AC-011`) | Shown only at `COMPLETION_READY` / `COMPLETED` |
| Stage Audio Mode mix buttons (`Song / Vocals / Karaoke / Beat Only`) | `index.html` (`#viewStage` Pitch Meter header) | **Remove from Stage** | Unneeded mix selector row on active Stage (`AC-006`) | Removed from Stage; Audio mixer remains in Settings → Audio |
| `#btnToggleStageYouTube` (`YouTube Sync`) | `index.html` (`#viewStage`) | **Gate by capability** | Show only for songs with a linked YouTube video (`AC-010`) | Hidden for drills and songs without `youtubeUrl` |
| `#learnHeroPlanBadge` (`QCoach Free`) | `index.html` (`#learnHeroCard`) | **Remove** | Plan badge cluttered Learn hero (`AC-013`) | Removed from Learn hero |
| `.qc-learn-instrument-pill` (`Learning Concert Ukulele`) | `index.html` (`#learnHeroCard`) | **Remove** | Learner already chose instrument in onboarding/Settings (`AC-013`) | Removed from Learn hero |
| `#learnSyncStatusBar` (routine sync status footer) | `index.html` (`#learnHeroCard`) | **Move** | Routine sync copy belongs in Settings → Account (`AC-014`) | Replaced by `#settingsSyncStatusText` in Settings + error-only `#learnSyncErrorAlert` |
| `#learnHeroDrillsBadge` (`0 / 48`) & `#btnLearnPrimaryCta` | `index.html` (`#learnHeroCard`) | **Keep & Simplify** | Preserves drill progress count and single primary CTA (`AC-012`) | Learn hero |
| `Guided Path` / `Skill Gym` labels | `index.html` (`#learnPathwayBar`) | **Simplify** | Plain musician terminology (`AC-015`) | `Lessons` / `Practice` (internal IDs and `gym:` keys preserved) |
| `Today's 10-Min Plan`, `Readiness & 4 Pillars`, `Placement & Check Mode`, `Achievements & Milestones` | `index.html` (`#learnSupportingRail`) | **Consolidate** | Reduce stacked secondary cards (`AC-016`) | Consolidated under one `<details id="learnYourProgressDisclosure">` (`Your progress`) |
| `Coach's Note` (`#coachWeakSpotCard`) | `index.html` (`#learnSupportingRail`) | **Integrate** | Single primary teacher across Learn & Stage (`AC-021`, `AC-022`) | Compact `QCoach` Voice + Text teacher panel + `#stageCoachStrip` on Stage |
| `Indicative Level (Unverified)`, `Gate-Pass`, `Independent Check` | `index.html` (`#viewLearnPath`) | **Simplify** | Plain language (`AC-015`) | `Suggested level`, `Level Check`, `Play without hints` |
| `QCoach v7.2.4-m2.3-R1.1 Settings & Configuration` | `index.html` (`#settingsDrawer`) | **Simplify** | Stale technical heading (`AC-019`) | Central `QCoach v7.5.5` (`APP_META.displayVersion`) + `Settings & Configuration` |
| `Expert` skill mode label | `index.html` (Header & Settings) | **Simplify** | Learner-friendly display string (`AC-005`) | Displays `Advanced`; internal `expert` value and `data-skill="expert"` preserved |
| Songbook category & level filter rows | `index.html` (`#viewSongbook`) | **Simplify** | Keep search primary (`AC-017`) | Collapsed under `<details id="songbookFiltersDisclosure">` (`Filters`) |
| `#viewTuner` | `index.html` | **Keep** | Clean existing tuner preserved (`AC-018`) | Unchanged layout; inherited global controls removed |
