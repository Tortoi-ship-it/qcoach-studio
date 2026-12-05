# QCoach Studio — M5.9 R1.4.2.2 Change Report

**Release:** M5.9 R1.4.2.2 (*YouTube Lyric Pace / Musical Bar-Clock Separation*)  
**Exact Baseline:** `QCoach_Studio_M5_9_R1_4_2_1_Return_2026-12-05.zip` (exact R1.4.2.1 working tree)  
**Date:** 2026-12-05  
**Status:** Submitted for independent architect review and owner UAT (not self-certified as accepted/passed).  
**Environment:** Node `v18.20.4`, Python `3.11.2`, headless Chromium (`/usr/bin/chromium`).

## 1. Exact Code Change & Rationale
- **`index.html`:**
  - `buildEstimatedBarClock(song, barCount)`: Removed `song.autoSync.ytLyricPace` completely (`userPace` / `effBarSec` removed). Estimated bar duration is now computed strictly as `nominalBarSec = beatsPerBar * (60 / bpm)` from offline `song.musicalMeta.bpm`, `song.musicalMeta.timeSignature` (`beatsPerBar`, `beatUnit`), and `song.autoSync.beatOneOffsetSec`.
  - `getYouTubeBarTimeline(song, secBars)`: Passes `lyricPace` solely as lyric-presentation metadata (never read by `buildEstimatedBarClock()`, `computeStageBarFromYouTubeTime()`, or `syncYouTubeToBar()`).
  - `resolveActiveLyricOverlayAtTime(ytTime, timeline)`: Applies `timeline.lyricPace` independently when resolving the active lyric overlay so lyric presentation responds to `ytLyricPace` without ever affecting `barClockStarts`, `avgBarDur`, `computedBarIdx`, active chord selection, Stage progression, or musical seeks.
- **`src/core/config.js` & `sw.js`:** Bumped Service Worker cache key to `qcoach-studio-v7-5-5-m5-9-r1-4-2-2`.
- **`tests/m5_9_r1_4_2_1_youtube_bar_clock_separation.test.js`:** Added `M5.9-R1.4.2.2-TestE` proving `ytLyricPace` values `0.5`, `1.0`, and `2.0` produce identical `barClockStarts`, `avgBarDur`, `computedBarIdx` (across 12 boundary-adjacent time samples), active chords, and musical seek targets while `resolveActiveLyricOverlayAtTime()` responds independently.
- **Existing test files (21 files under `tests/`):** Updated expected SW cache key assertion string to `qcoach-studio-v7-5-5-m5-9-r1-4-2-2`.
- **Evidence & Manifests:** `R1_4_2_2_FOCUSED_TEST_LOG.txt`, `R1_4_2_2_RAW_TEST_LOG.txt`, `R1_4_2_2_BROWSER_VERIFICATION_LOG.txt`, `R1_4_2_2_CHANGE_REPORT.md`, `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`.

## 2. Explicit Confirmations
- **Musical clock independence:** `ytLyricPace` has zero effect on `buildEstimatedBarClock()`, `barClockStarts`, `avgBarDur`, `computedBarIdx`, active chord progression, or musical seek targets.
- **Governance & non-goals:** No GitHub commit, push, merge, deployment, database migration, production write, paid-service integration, or unrelated M5.9 refactoring was performed. All accepted R1.4.2.1 Rhythm Challenge, Stage-exit auto-pause, and six-instrument behaviors remain untouched.

## 3. Tests, Commands & Results
- `node --test tests/m5_9_r1_4_2_1_youtube_bar_clock_separation.test.js` → **5/5 passed, 0 failed** (`R1_4_2_2_FOCUSED_TEST_LOG.txt`).
- `node --test tests/*.test.js` → **205/205 passed, 0 failed, 0 skipped** (`R1_4_2_2_RAW_TEST_LOG.txt`).
- `python3 scripts/validate_and_build_packs.py --check` → `6` packs, `216` songs, `0` errors.
- `python3 scripts/check_syntax_and_secrets.py` → `0` syntax errors, `0` secrets.
- `python3 scripts/generate_all_song_artwork.py --check` → `221/221` unique assets verified.
- `python3 scripts/verify_m5_9_r1_4_2_1_browser.py` → **PASS** (`0` console errors, `0` JS exceptions; `R1_4_2_2_BROWSER_VERIFICATION_LOG.txt` + `R1_4_2_1_BROWSER_EVIDENCE/`).

## 4. Limitations & Checksum Exclusions
- Automated unit and headless Chromium harnesses verify deterministic application data-flow behavior only; live internet YouTube IFrame playback, live LRCLIB HTTP calls, physical mobile touch hardware, and live HTTPS Service Worker upgrades were not run in this offline sandbox.
- `CHECKSUMS_SHA256.txt` covers every returned file in the archive except the self-referential manifest files `CHECKSUMS_SHA256.txt` and `SHA256SUMS.txt`.
