# QCoach Studio — M5.9 R1.4.2.1 Implementation Report

**Release:** M5.9 R1.4.2.1 (*Targeted YouTube Bar-Clock Separation*)  
**Exact Baseline:** `QCoach_Studio_M5_9_R1_4_2_Return_2026-12-05.zip` (exact R1.4.2 working tree)  
**Date:** 2026-12-05  
**Status:** Submitted for independent architect review and owner UAT (not self-certified as accepted/passed).  
**GitHub / Deployment:** No GitHub commit, push, merge, release, or deployment performed.

## 1. Root Cause & Corrected Data Flow
- **Root cause in R1.4.2:** `alignTranscriptSegmentsToBars()` emitted a `barStarts` array derived from lyric-line timestamps and interpolation. `getYouTubeBarTimeline()` returned that cached `barStarts` array to `tickLoop()` and `syncYouTubeToBar()`, allowing lyric-only timestamps to compute `computedBarIdx` / `state.currentBarIndex` and drive `ytPlayer.seekTo()` even though `isVerifiedBarDownbeat` was `false`.
- **Corrected structural data flow in R1.4.2.1:**
  1. `alignTranscriptSegmentsToBars()` now emits **only** `lyricAnchors`, `lyricAnchorTimesByBar`, and `lyricOverlayByBar` — it no longer constructs or returns `barStarts`.
  2. `saveCachedYouTubeBarMap()` and `getCachedYouTubeBarMap()` structurally separate `verifiedBarAnchors` (strictly `null` on lyric-only records) from `lyricAnchors` under the versioned `qcoach_yt_bar_map_v2_*` key.
  3. `buildEstimatedBarClock(song, barCount)` computes the estimated musical bar clock strictly from the offline song's `bpm`, `timeSignature` (`4/4`, `3/4`, `6/8`), `beatOneOffsetSec`, and `ytLyricPace`, with zero lyric inputs.
  4. `getYouTubeBarTimeline(song, secBars)` exposes three structurally separate fields: `verifiedBarAnchors`, `lyricAnchors`, and `estimatedBarClock`. Its musical bar-clock array `barClockStarts` is drawn exclusively from `verifiedBarAnchors` when independently verified downbeats exist, otherwise from `estimatedBarClock.barStarts`.
  5. `tickLoop()` calls `computeStageBarFromYouTubeTime()` (reads `barClockStarts` only) to update `state.currentBarIndex`, and calls `resolveActiveLyricOverlayAtTime()` (reads `lyricAnchors` only) to track `state.ytActiveLyricOverlay` independently.
  6. `syncYouTubeToBar(barIdx, shouldPlay)` calls `ytPlayer.seekTo()` **only** when `timeline.hasVerifiedBarAnchors` is true. When only lyric anchors exist, it performs no lyric-derived seek (`{ sought: false, reason: 'no_verified_bar_anchors' }`) and preserves normal Stage bar navigation.

## 2. Timing-Source Contract
| Timing Source | Field in `getYouTubeBarTimeline()` | Allowed Consumers | Prohibited Uses |
|---|---|---|---|
| **Verified bar-downbeat anchors** | `verifiedBarAnchors` (`Array<number> \| null`) | `barClockStarts`, `computeStageBarFromYouTubeTime()`, `syncYouTubeToBar()` | Never populated from lyric timestamps or lyric interpolation |
| **Lyric anchors** | `lyricAnchors` (`Array<{barIdx, startSec, text, score}> \| null`), `lyricOverlayByBar` | `resolveActiveLyricOverlayAtTime()`, lyric display/highlighting | Never enters `barClockStarts`, `computedBarIdx`, `state.currentBarIndex`, or `syncYouTubeToBar()` seek targets |
| **Estimated tempo/meter bar clock** | `estimatedBarClock` (`{source, bpm, beatsPerBar, beatUnit, offsetSec, avgBarDur, barStarts}`) | `barClockStarts` fallback when `verifiedBarAnchors === null` | Never derived from lyric timestamps; always labelled `Timing estimated from tempo` |

## 3. Exact Changed Files
- `index.html` — Structural timing-source separation across `getCachedYouTubeBarMap()`, `saveCachedYouTubeBarMap()`, `alignTranscriptSegmentsToBars()`, `buildEstimatedBarClock()`, `getYouTubeBarTimeline()`, `computeStageBarFromYouTubeTime()`, `resolveActiveLyricOverlayAtTime()`, `updateStageYouTubeUi()`, `syncYouTubeToBar()`, `tickLoop()`, and `window.QCoach.youtubeSync` exports.
- `src/core/config.js` & `sw.js` — Bumped SW cache key to `qcoach-studio-v7-5-5-m5-9-r1-4-2-1`.
- `tests/m5_9_r1_4_2_1_youtube_bar_clock_separation.test.js` (new) — Mandatory behavioral tests A, B, C, and D exercising actual Stage bar-clock consumer, manual `syncYouTubeToBar()` seek spy, verified-anchor precedence, and `4/4` / `3/4` / `6/8` meter fallback.
- `tests/m5_9_r1_4_2_youtube_sync_consistency.test.js` — Updated to assert `aligned.barStarts === undefined` and `lyricAnchorTimesByBar` / `lyricAnchors` structural separation.
- Existing test files (21 files under `tests/`) — Updated expected SW cache key string to `qcoach-studio-v7-5-5-m5-9-r1-4-2-1`.
- `scripts/verify_m5_9_r1_4_2_1_browser.py` (new), `R1_4_2_1_FOCUSED_TEST_LOG.txt`, `R1_4_2_1_RAW_TEST_LOG.txt`, `R1_4_2_1_BROWSER_EVIDENCE/`, `R1_4_2_1_IMPLEMENTATION_REPORT.md`, `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`.

## 4. Tests, Commands & Results
- **Focused Timing-Separation Suite:** `node --test tests/m5_9_r1_4_2_1_youtube_bar_clock_separation.test.js` → **4/4 passed** (`R1_4_2_1_FOCUSED_TEST_LOG.txt`).
- **Full Node Regression Suite:** `node --test tests/*.test.js` → **204/204 passed, 0 failed, 0 skipped** (`R1_4_2_1_RAW_TEST_LOG.txt`).
- **Pack / Syntax / Secrets / Artwork Validators:**
  - `python3 scripts/validate_and_build_packs.py --check` → `6` packs, `216` songs, `0` errors.
  - `python3 scripts/check_syntax_and_secrets.py` → `0` syntax errors, `0` secrets.
  - `python3 scripts/generate_all_song_artwork.py --check` → `221/221` unique assets verified.
- **Headless Chromium Browser Harness:** `python3 scripts/verify_m5_9_r1_4_2_1_browser.py` → **PASS** (`0` console errors, `0` JS exceptions; `R1_4_2_1_BROWSER_EVIDENCE/browser_verification_results.json` + 2 screenshots).

## 5. Known Limitations & Scope Confirmation
- **Known limitations:** The local browser harness establishes deterministic application data-flow behavior only; it does not verify live real-world YouTube recording alignment over the internet, physical mobile touch hardware, or live HTTPS Service Worker upgrades.
- **Unrelated scope untouched:** `src/core/challenges.js`, `src/core/secondary-screens.js`, all R1.4.2 Rhythm Challenge logic, M5.6/M5.7/M5.8 engines, `packs/*`, `supabase/*`, and `assets/*` were not modified.
