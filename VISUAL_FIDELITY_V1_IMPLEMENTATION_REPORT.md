# QCoach Studio — Visual Fidelity V1 Implementation Report

**Task Identifier:** `QCOACH-VISUAL-FIDELITY-V1`  
**Display Version:** `7.5.5` (unchanged)  
**Working Baseline:** `QCoach_Studio_v7.5.5_M5.5.4_R1_3_Single_Stage_Heading_Correction.zip` (`4e3185a39748ea567298e4e3fd9604b73f1209b71fa472f9ce0197d4104d78b5`)  
**Publication / Acceptance Status:** `NOT AUTHORISED` — pending independent architect review and owner UAT. M5.5.4 R1.3 remains NOT ACCEPTED by the independent architect.

---

## 1. Executive Summary

This delivery implements **QCoach Visual Fidelity V1** across QCoach Studio's shared shell, global semantic design-token system, and four principal destinations (**Learn**, **Songs**, **Stage**, **Tuner**), plus token inheritance on secondary screens and overlays. Consistent with the governing brief (`QCoach_Visual_Fidelity_Implementation_Brief_2026-12-03_v2.1.md`), existing QCoach engines, data contracts, six-instrument syllabi, Universal Stage architecture, audio/microphone lifecycles, and persistence semantics were preserved untouched (**62/62 protected files verified byte-identical via SHA-256**).

---

## 2. Global Visual System & Shared Shell (Category A)

- **Three Artist Visual Families via Semantic `--qc-*` Tokens:**
  - `html[data-theme="dark"]` → **Artist Dark** (deep espresso `#181310`, layered cocoa `#261E19`, warm ivory `#F7F1E8`, golden amber `#F5B031`).
  - `html[data-theme="light"]` → **Artist Medium** (warm cocoa `#4B3528`, caramel surface `#5E4434`, warm cream `#FAF2E6`, golden yellow `#F4B942`).
  - `html[data-theme="bright"]` → **Artist Bright** (warm ivory `#F5EFE6`, crisp white `#FFFFFF`, dark espresso ink `#1F1712`, saturated orange `#F28B1D`).
  - **System** continues following OS light/dark changes live and resolves to Dark/Light without renaming stored preference keys or adding a fifth mode.
  - All three themes verified to pass WCAG 2.2 AA contrast ratios (`>= 4.5:1` for text/surface, text/page, muted/surface, accentContrast/accent; `>= 3.0:1` for focus/surface).
- **Shared Header & Single Adaptive Primary Navigation:**
  - Compact header (`#zoneHeader`) displays QCoach brand wordmark + music note mark, dynamic instrument/level context (`#headerInstrumentContext`), safe learner name, account/profile trigger (`#btnHeaderAccountProfile`), and the existing three-dot `⋮` Settings menu (`#btnOpenSettingsDrawer`).
  - Exactly one `<nav aria-label="Primary Navigation" id="qcPrimaryNav">` exists in the DOM: renders as a floating bottom 4-destination dock (`Learn`, `Songs`, `Stage`, `Tuner`) on portrait (`< 768px`) with safe-area padding, and adapts into a compact horizontal header navigation strip on tablet/desktop (`>= 768px`).
- **Secondary Destinations:** Settings drawer, Cloud Auth modal, Progress/Achievements disclosures, Placement modal, Setlist Hub, and Request Song modal inherit the global `--qc-*` token family automatically.

---

## 3. Per-Page Implementation & Reuse Summary

### 3.1 Learn (Category A + Local Artwork Asset Addition)
- **Reused:** `QCoach.dashboard` canonical next-action & Stage-resume precedence (`#qcLearnResumeStrip`, `#learnHeroCard`, `#learnHeroNextTitle`, `#btnLearnPrimaryCta`), Guided Path / Skill Gym switching (`#learnPathwayBar`, `#learnGuidedPathContainer`, `#learnSkillGymContainer`), Placement/Quick Test (`#btnM3QuickPlacement`, `#btnStartPlacementCheck`), Progress/Readiness disclosures, Achievements (`#learnAchievementsDisclosure`), and QCoach teacher voice/text controls (`#coachWeakSpotCard`, `#learnCoachModalitySelect`).
- **Presentation & Artwork:**
  - Added welcoming heading (`Ready to make some music?`) and subtitle.
  - Bundled six original, lightweight, offline-safe warm sketch-style SVG illustrations under `assets/illustrations/` (`ukulele.svg`, `guitar.svg`, `piano.svg`, `bass.svg`, `harmonica.svg`, `harmonium.svg`), precached in `sw.js`, and dynamically bound `#learnHeroInstrumentArt` to `getActiveInstrument()`.
  - Added `#learnArtistProgressCard` (truthful level, lessons completed/total, percentage bar), `#learnShortcutGrid` (2×3 subordinate shortcut tiles mapped to real existing actions/panels), and `#learnReadinessBarCard`.

### 3.2 Songs (Category A/B + Owner-Authorised Client-Local Favourites & Recent)
- **Reused:** `#songbookFilterInput` search (title, artist, lyrics, typo tolerance, Romanized Indic matching), `scoreSongSearchMatch()`, `#songbookFiltersDisclosure` category/language/level filters, `getSongMusicalLevel()`, `#btnOpenRequestSong`, and `#btnOpenSetlistHub`.
- **Authorised Additions (`src/core/visual-fidelity.js`):**
  - Added `All Songs` / `Favourites` / `Recent` segmented views (`#songbookSegmentTabs`) and 4 colour-blocked `Browse by Language` cards (`Hindi`, `Marathi`, `English`, `Others`).
  - Added accessible independent Heart toggle (`.btn-fav-songbook`, never launches Stage) and circular Amber Play button (`.btn-load-songbook`, never toggles Favourite) on each row, with deterministic colour-blocked SVG thumbnails (no fabricated album art).
  - Implemented client-local persistence partitioned strictly via `QCoach.storage.getActiveAccountScopeId()`: guest keys (`qcoach_vf_songbook_guest_*`) and signed-in account keys (`qcoach_vf_songbook_acct_<uid>_*`) are completely isolated.
  - `recordGenuineSongPlay()` fires ONLY on genuine learner-initiated song Play or Wait-for-Me start (never on app startup, hydration, preload, silent `selectSongById()`, or drills/lessons). History is newest-first, deduplicated on revisit, capped at 20 unique song IDs, and resolves live metadata while safely ignoring stale IDs.
  - Empty states are honest (`No favourites yet.`, `Songs you play will appear here.`).
  - `Recommended for You` uses a transparent deterministic filter on existing `getSongMusicalLevel()` vs. learner rating (`Matched to your level`), without repurposing the learning recommender or inventing popularity.

### 3.3 Stage (Category A/B + Owner-Authorised Four-Chord Rolling Progression Strip)
- **Reused:** Universal Stage shell (`#qcStageShellBar`, `#qcStageShellTitle`, `#stageSongContextMeta`, `#activeSectionBadge`), existing instrument-specific SVG renderers (`renderUkuleleFretboardSvg`, `renderBassFretboardSvg`, `renderPianoKeyboardSvg`, `renderHarmoniumKeyboardSvg`, `renderHarmonicaSvg`), `getEffectiveStrumInfo()`, `#barProgressionStrip`, `#karaokeSyllableRow`, `#pitchContourSvg`, `#stageYouTubePanel`, `#btnToggleWaitMode`, and `#btnPlayPause`.
- **Presentation & Four-Chord Strip:**
  - Added compact segmented view strip (`Chords`, `Bars`, `Strum`, `Melody`, `▶ YouTube`) focusing existing Stage panels without creating new engines.
  - Implemented `buildChordProgressionEvents()` and `computeFourChordWindow()` in `src/core/visual-fidelity.js` and `#stageFourChordStrip` in `renderFretboardStage()`: rolls `[i, i+1, i+2, i+3]` with active highlight in slot 1 while `i <= N - 4`, pins `[N-4..N-1]` and advances highlight through slots 1–4 when `i > N - 4`, renders only available events with no filler when `N < 4`, preserves consecutive repeated chords, and hides automatically on non-song/melody-only activities.
  - Added warm `Strumming Pattern` visual card (`#stageStrumVisualCard`) and compact `Karaoke · Beat Only` pill + side-by-side `Wait for Me` and `▶ Play` controls in `#zoneBottomDock` (strictly inside `#viewStage`).
  - Preserved all R1.3 invariants (`#qcStageShellTitle` sole visible title, single `Bar n/total` readout, `#activeSectionBadge` distinct section only).

### 3.4 Tuner (Category A/B)
- **Reused:** Existing chromatic pitch detection, `getActiveTunerInstrument()`, `getActiveTunerTargets()`, `setUkuleleGTuningMode()`, `updateTunerDisplayWithHz()`, `#btnToggleMicTuner`, and microphone lifecycle/cleanup.
- **Presentation:**
  - Replaced visible 3-button tabs with an accessible illustrated dropdown (`#tunerInstrumentSelect` + `#tunerInstrumentSketch`) strictly limited to **Ukulele**, **Guitar**, and **Bass** (no Piano/Harmonica/Harmonium).
  - Rendered dynamic target-string reference rows (`#tunerTargetRows`) with play-reference-tone buttons, frequencies, and real-time in-tune check indicators.
  - Kept Ukulele `Standard G C E A` / `Low G` presets contextual to Ukulele only; omitted decorative nonfunctional `Custom` tuning option.
