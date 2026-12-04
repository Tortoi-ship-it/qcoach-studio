# QCoach Studio — Stage Visual Reconstruction V1 Return Report

**Assignment type:** Controlled, Stage-only visual reconstruction (not an official M-numbered milestone).  
**Baseline:** Accepted Visual Fidelity V1 Correction 01 clean UAT source (`v7.5.5`, SW cache `qcoach-studio-v7-5-5-m5-5-4-r1-3-1`).  
**Status:** Ready for independent architect review and subsequent owner visual review. **Not** owner-accepted, **not** published to GitHub, **not** connected to Supabase.

---

## 1. Exact Files Changed and Added (Change Inventory)

### Modified Baseline Files (3)
1. **`src/core/ui-components.js`**
   - Updated `PREFERENCE_LABELS` and `THEME_LABELS` to map preserved persisted keys (`dark` → `Dark`, `light` → `Medium`, `bright` → `Light`, `system` → `System`).
   - Updated `detectSystemTheme()` so `System` resolves strictly to `'dark'` (Dark) or `'bright'` (Light) per OS `prefers-color-scheme`, never `'light'` (Medium).
   - Preserved `PREFERENCES`, `RESOLVED_THEMES`, `LEGACY_MIGRATION_MAP`, storage keys, and Supabase `user_metadata` sync contract untouched.
2. **`index.html`**
   - Updated `<head>` zero-flash theme bootstrap so `system` + OS-light resolves to `'bright'` (Light, never Medium).
   - Updated Settings `#appearanceThemeRadioGroup` choices to `Dark` (`dark`), `Medium` (`light`), `Light` (`bright`), `System` (`system`).
   - Added `--qc-stage-*` semantic tokens inside `<style id="qcoachDesignTokens">` for `html[data-theme="dark"]`, `html[data-theme="light"]` (Medium), and `html[data-theme="bright"]` (Light) matching the three artist Stage PNGs while keeping all `--qc-color-*` tokens and zero-raw-hex rules in `<style id="qcoachVisualFidelityStyles">` intact.
   - Reconstructed `#viewStage` portrait (9:19) and desktop (`>= 1024px`) presentation to match the artist Stage anatomy: heading row (`<` back, canonical wrapping `#qcStageShellTitle`, `#qcStageShellSubtitle`, `⋮` overflow), 5-pill `#stageViewSegmentBar`, `#stageFourChordPanel` with prev/next chevrons, `#stageStrumVisualCard`, unified `#stageLyricsContourCard` (single `#stageSongContextMeta` bar readout, `#activeSectionBadge`, `#stageUpNextPill`, `#stageArtistLyricsBlock`, `#pitchContourSvg`), `#stageAudioContextPill`, large side-by-side `#btnStageDockWaitProxy` + `#btnPlayPause`, and below-the-fold `#stageYouTubePanel` after `#zoneBottomDock`.
   - Added portrait-Stage header collapse (`body.qc-stage-active` at `max-width: 767px`) keeping `#qcPrimaryNav` fixed at the bottom while removing the redundant global brand bar on portrait Stage.
3. **`tests/m5_5_1_design_system_and_theme_foundation.test.js`**
   - Updated 5 `system` + OS-light assertions from `'light'` (now Medium) to `'bright'` (Light) to reflect the mandated Section 6 System resolution rule.

### Newly Added Files
1. **`tests/stage_visual_reconstruction_v1.test.js`** — Regression suite (`SVR-01` through `SVR-04`) covering theme label/mapping compatibility, Stage artist DOM anatomy, below-fold YouTube, 6-instrument renderers, and browser verification evidence.
2. **`scripts/verify_stage_visual_reconstruction_v1.py`** — Offline Chromium/CDP verification harness (blocks all external/Supabase traffic, captures Dark/Medium/Light across `390x844`, `360x780`, `412x892`, `430x932`, `1024x768`, `1440x900`, verifies YouTube below-fold, all 6 instruments, and builds side-by-side composites against artist PNGs).
3. **`STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE/`** — All PNG screenshots, JSON DOM/geometry sidecars, `verification_summary.json`, and side-by-side `compare_{dark,medium,light}_390x844.png` composites.
4. **`STAGE_VISUAL_RECONSTRUCTION_V1_RAW_TEST_LOG.txt`** — Full raw Node test output (98/98 passed).
5. **`STAGE_VISUAL_RECONSTRUCTION_V1_RETURN_REPORT.md`** — This report.

---

## 2. Stage UI Consolidation vs. Protected Engines

| Legacy Stage Element | Treatment | Protected Engine / Contract Status |
|---|---|---|
| `#zoneHeader` brand bar (portrait Stage only) | Collapsed via `body.qc-stage-active` at `< 768px` while preserving fixed `#qcPrimaryNav` at bottom | Learn, Songs, Tuner headers 100% untouched |
| `#nowChordCard` & `#nextChordCard` | Consolidated into `#stageFourChordPanel` (4-chord strip) + `#stageUpNextPill`; housed in `#stageLegacyEngineHost` (hidden during standard song chord practice, shown for non-song/melody activities) | `renderFretboardStage()` and chord/melody data paths 100% intact |
| `#zoneStickyBeatBar` | Kept inside `#viewStage` (`#stageLegacyEngineHost`) for Stage-only ownership tests; hidden during standard song view in favor of `#stageStrumVisualCard` | `navigation.js` Stage-only ownership (`hidden` + `inert` off-Stage) intact |
| `#barProgressionStrip` | Moved into contextual `#stageBarsDrawer`, hidden by default and revealed when `Bars` pill is selected | Bar-jump click handlers intact |
| `#stageSongContextMeta` | Relocated into unified `#stageLyricsContourCard` header (single visible `Bar n/total` readout, `#headerSongTitle` remains hidden) | R1.2, R1.3, C02, C03 invariants 100% intact |
| `#btnToggleStageYouTube` & `#btnToggleWaitMode` | Retained as canonical hidden proxies inside `#stageBelowFoldArea`; segmented `▶ YouTube` and dock `Wait for Me` delegate directly to them | Canonical `state.waitModeEnabled`, C01 single delegation, and `state.ytSyncEnabled` intact |
| `#stageYouTubePanel` | Relocated below `#zoneBottomDock` inside `#stageBelowFoldArea` with `↑ Back to Stage` return button | Existing YouTube sync semantics intact |
| `#stageCoachStrip` | Relocated below `#zoneBottomDock` and hidden from the primary 9:19 canvas | Existing `coach-speech.js` handlers preserved |

**Unchanged protected engines:** `src/stage/stage-shell.js`, `src/stage/activity-registry.js`, `src/stage/activity-descriptor.js`, `src/stage/instrument-renderers.js`, `src/stage/stage-dom-adapter.js`, `src/instruments/*`, `src/core/visual-fidelity.js`, `src/core/navigation.js`, `src/core/config.js`, `sw.js`, `packs/*`, `supabase/*`.

---

## 3. Stage Segmented Selector Mapping

- **Chords** → Activates chord view (`#btnModeChords`), hides `#stageBarsDrawer`, focuses `#stageFourChordPanel`.
- **Bars** → Toggles `#stageBarsDrawer` (`#barProgressionStrip`) so learners can jump to any bar without crowding the default view.
- **Strum** → Ensures chord view and focuses `#stageStrumVisualCard`.
- **Melody** → Activates melody view (`#btnModeScale`) and focuses `#stagePitchContourWrap`.
- **▶ YouTube** → Delegates to `#btnToggleStageYouTube`, opening `#stageYouTubePanel` **below `#zoneBottomDock`** and scrolling down to it; `#btnStageYtBackToStage` closes it and scrolls back to the top of Stage.
- Supports pointer, touch, keyboard (`ArrowLeft` / `ArrowRight`), and `aria-pressed` state.

---

## 4. YouTube Sync Below-the-Fold Verification

- `#stageYouTubePanel` is placed inside `#stageBelowFoldArea` strictly after `#zoneBottomDock`.
- Runtime Chromium/CDP measurement at `390x844`:
  - Closed initially: `true` (`youtubeVisible: false`)
  - Expanded after clicking `▶ YouTube`: `true`
  - `#zoneBottomDock` bottom Y: `672px`; `#stageYouTubePanel` top Y: `692px` (`ytBelowDock: true`)
  - Does not displace the 4-chord strip, strum card, lyrics/contour card, Wait for Me/Play dock, or bottom navigation.

---

## 5. Theme Label & Persistence Mapping

| User-Facing Choice | Persisted `data-theme-pref` / `data-theme` Key | Visual Family |
|---|---|---|
| **Dark** | `dark` | Artist Dark (deep espresso / amber) |
| **Medium** | `light` | Artist Medium (warm cocoa / caramel / gold) |
| **Light** | `bright` | Artist Light (warm ivory / white / orange) |
| **System** | `system` → resolves strictly to `dark` or `bright` | Follows OS Dark / Light (never resolves to Medium) |

Existing stored preferences (`qcoach_theme_pref_v2`, `qcoach_theme_pref_v2:user:<uid>`, legacy `qcoach_theme_pref`, and Supabase `user_metadata.qcoach_preferences.appearance.themePreference`) remain 100% readable without migration loss.

---

## 6. Six-Instrument Diagram Verification

All six first-class instruments were verified live on Stage in Chromium/CDP (`STAGE_VISUAL_RECONSTRUCTION_V1_EVIDENCE/verification_summary.json`):
- **Ukulele**: 4 SVGs rendered, `viewBox="0 0 142 165"` (4-string fretboard)
- **Guitar**: 4 SVGs rendered, `viewBox="0 0 183 165"` (6-string fretboard)
- **Bass**: 4 SVGs rendered, `viewBox="0 0 142 178"` (4-string bass fretboard)
- **Piano**: 4 SVGs rendered, `viewBox="0 0 252 88"` (keyboard diagram)
- **Harmonium**: 4 SVGs rendered, `viewBox="0 0 252 88"` (keyboard/Sargam diagram)
- **Harmonica**: 4 SVGs rendered, `viewBox="0 0 240 84"` (10-hole blow/draw diagram)

No Ukulele diagram is used as a placeholder for other instruments, and neither Violin nor Drums were added.

---

## 7. Automated Tests, Visual Discrepancies & Known Limitations

### Verification Results
- **Full Node test suite:** **98 / 98 passed** (0 failed, 0 skipped) across 40 test files (`STAGE_VISUAL_RECONSTRUCTION_V1_RAW_TEST_LOG.txt`).
- **Syntax & secret scan:** 0 syntax errors (4 inline `<script>` blocks + `sw.js` + 45 `src/` modules), 0 secrets across 61 client files.
- **Browser verification:** 0 console errors, 0 horizontal overflow across `390x844`, `360x780`, `412x892`, `430x932`, `1024x768`, and `1440x900` in Dark, Medium, and Light.

### Honest Visual Discrepancies vs. Artist PNGs (Not Claiming Pixel-Perfect)
1. **Real song data vs. artist placeholder copy:** The live app renders real QCoach song titles (`Where Can I Go`), `Bar 1/20` (preserving R1.3's `Bar n/total` test regex), and real syllable-hyphenated lyrics (`pres- ence, where can I`) rather than the artist's placeholder `"Lesson 04 · Chord Transitions"` / `"Let It Be"` copy.
2. **Fretboard SVG micro-styling:** QCoach's existing instrument SVG renderer includes string-letter headers (`G C E A`), green open-string circles, and numbered finger circles inside the fretboard, whereas the artist PNGs use minimalist unlabeled white/amber dots. Retaining the real renderer preserves fingering pedagogy and all 6 instrument contracts.
3. **Distinct section chip (`Chorus 1`):** Shown next to `Bar 1/20` only when a song section has a distinct name (required by R1.3); hidden when equal to title or on lessons/drills.
4. **Offline harness toast in screenshots:** In `about:blank` offline Chromium verification, QCoach displays its standard `"Microphone API unavailable here"` toast below the transport dock; on real HTTPS GitHub Pages this toast does not appear.
5. **Play button text casing:** Legacy `stopPlayback()` writes uppercase `PLAY` to `#playPauseLabel`, styled with `text-transform: capitalize` (CSS `capitalize` preserves all-caps source text in Chromium, so it displays `PLAY` rather than `Play`).
6. **Out-of-scope Learn/Tuner/Instrument artwork:** Per spec Section 7, replacing the six Learn/Tuner/Instrument Selection illustrations is intentionally out of scope for this Stage-only run.

---

## 8. Run Instructions & Governance Confirmation

### Run Locally
```bash
# 1. Run full Node regression suite (98 tests)
node --test tests/*.test.js

# 2. Run syntax and secret checks
python3 scripts/check_syntax_and_secrets.py

# 3. Run offline Chromium/CDP Stage browser verification
python3 scripts/verify_stage_visual_reconstruction_v1.py
```

### Governance Confirmation
- No GitHub commits, pushes, or deployments were performed.
- No Supabase schema changes, migrations, credentials, or production data writes occurred; all external/Supabase traffic was blocked during browser verification.
- No paid providers, AI APIs, telemetry vendors, or billing changes were added.
- Learn, Songs, Tuner, and secondary screens were **not** redesigned (only the authorized Settings Appearance label/mapping correction was applied).
