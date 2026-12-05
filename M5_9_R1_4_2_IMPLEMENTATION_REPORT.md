# QCoach Studio — M5.9 R1.4.2 Implementation Report

**Release:** M5.9 R1.4.2 (*Combined Rhythm Challenge Completion Integrity & YouTube Sync Consistency*)  
**Baseline:** `QCoach_Studio_M5_9_R1_4_1_Return_2026-12-05.zip` (exact R1.4.1 working tree)  
**Date:** 2026-12-05  
**Status:** Submitted for independent architect review and owner UAT (not self-certified as accepted/passed).  
**GitHub / Deployment:** No GitHub commit, push, merge, release, or deployment performed.

## 1. Root Causes & Fixes Implemented

### A. Rhythm Challenge Completion Integrity (`src/core/challenges.js`, `src/core/secondary-screens.js`)
- **Root cause:** `completeAttempt()` derived `expectedActiveSlots` from `clampedElapsedMs`, allowing an early Finish after 1 bar to present a shrunk 6-slot denominator as a completed run.
- **Fix:** Froze `configuredExpectedActiveSlots` (`24` for 4 bars × 6 active strokes/bar at 80 BPM / `12,000 ms`) and `barCount` at `startAttempt()`. Early Finish before natural end now classifies the run as `state: 'incomplete'` (`statusLabel: 'Incomplete Attempt'`, `accuracyPct: null`), never saves it as a completed session result, and displays elapsed/partial metrics alongside the fixed 24-slot denominator and an explicit incomplete notice. Natural completion evaluates against the fixed 24-slot denominator. Repeated `completeAttempt()` calls are strictly idempotent.

### B. YouTube Sync Consistency (`index.html`)
- **Root causes:** (1) `buildYouTubeSyncSection()` substituted a synthetic lyric-line section in `getCurrentSection()` using modulo chord assignment (`origBars[idx % origBars.length]`); (2) `autoFindYouTubeForSong()` blindly accepted the first search result; (3) `autoAlignYouTubeCaptionsForSong()` picked LRCLIB candidates by duration similarity and scaled timestamps across mismatched durations; (4) `alignTranscriptSegmentsToBars()` used permissive greedy overlap without unique segment consumption; (5) `qcoach_yt_bar_map_v1_*` was keyed only by `videoId`; (6) UI status pills claimed `"Video-Locked"` / `"Caption-Synced"`.
- **Fixes:**
  - **B1:** Removed `buildYouTubeSyncSection()` and all modulo chord assignment; `getCurrentSection()` always returns the canonical offline arrangement whether YouTube sync is ON or OFF.
  - **B2:** Added `scoreYouTubeVideoCandidate()` and `selectBestYouTubeCandidate()` ranking title, artist, language, duration plausibility, and live/cover/karaoke/remix mismatch penalties; ambiguous/low-confidence results leave the song unlinked (`Video match needs confirmation`); user-pinned URLs (`song.youtubeUrlCustom`) are never overwritten.
  - **B3:** Rewrote `alignTranscriptSegmentsToBars()` with minimum token overlap, unique forward segment consumption (`segCursor = bestIdx + 1`, so repeated refrains map to distinct chronological occurrences), and coverage (`>= 0.45`) + confidence (`>= 0.55`) gates; removed duration-only timestamp scaling completely; kept lyric anchors (`mapType: 'lyric_anchors'`, `isVerifiedBarDownbeat: false`) distinct from verified bar downbeats.
  - **B4:** Updated `getYouTubeBarTimeline()` and `tickLoop()` for bidirectional seek handling, tempo fallback labelled estimated, and preserved R1.3.1 `pauseStageOnExit`.
  - **B5:** Upgraded cache to versioned v2 (`qcoach_yt_bar_map_v2_${videoId}__${songId}__${arrangementVersion}__${fingerprint}`) with `computeSongArrangementFingerprint(song)`; old `qcoach_yt_bar_map_v1_*` entries are strictly ignored; chord/lyric edits invalidate cached alignments.
  - **B6:** Replaced misleading status pills with concise truthful states (`Video linked · offline chords/lyrics`, `Lyrics aligned to video`, `Timing estimated from tempo`, `Video match needs confirmation`).

## 2. Verification Results
- **Focused R1.4.2 Tests (`M5_9_R1_4_2_FOCUSED_TEST_LOG.txt`):** `8/8` passed (`4` Rhythm completion integrity + `4` YouTube sync consistency).
- **Full Node Regression Suite (`M5_9_R1_4_2_RAW_TEST_LOG.txt`):** `200/200` passed (`0` failed, `0` skipped). Note: `M5.9-R1.4.1-02` was tightened (not weakened) to assert the fixed 24-slot denominator and `incomplete` status at 1 bar elapsed (`3000ms`), preserving all duplicate-tap, rest-slot, and boundary assertions.
- **Pack / Syntax / Secrets / Artwork Validators:** `validate_and_build_packs.py --check` (`0` errors), `check_syntax_and_secrets.py` (`0` syntax errors, `0` secrets), `generate_all_song_artwork.py --check` (`221/221` unique assets verified).
- **Headless Chromium Browser Verification (`M5_9_R1_4_2_BROWSER_EVIDENCE/`):** `PASS` (`0` console errors, `0` JS exceptions), verifying mobile Rhythm early-finish Incomplete Attempt UI, natural 24-slot completion, desktop Stage YouTube OFF vs ON chord invariance across all 6 instruments, repeated refrain occurrence separation, live/cover mismatch rejection, and Stage-exit auto-pause cursor preservation.

## 3. Tests Not Run / Not Independently Reproducible in Sandbox
- Live YouTube IFrame Player network playback, live LRCLIB / YouTube Data API v3 HTTP queries, and real-time audio/video drift measurement (blocked by offline sandbox network environment).
- Physical iOS Safari / Android Chrome touch hardware testing and live HTTPS Service Worker upgrade.
