# QCoach Studio — M5.9 R1.4.2 Changed-File Inventory

## Modified Application Files
1. `src/core/challenges.js` — Froze `configuredExpectedActiveSlots` (`24` for 4-bar / 80 BPM) and `barCount` at `startAttempt()`; classified early Finish as `state: 'incomplete'` (`Incomplete Attempt`, `accuracyPct: null`, not persisted as a completed result) with transparent partial-attempt + full-denominator fields; natural completion scores against full fixed denominator; idempotent completion.
2. `src/core/secondary-screens.js` — Updated Rhythm Challenge result rendering to distinguish `Incomplete Attempt` (`data-challenge-result-state="incomplete"`, `data-incomplete-notice="true"`, Observed/Full slots) from natural `Completed` runs.
3. `index.html` — Removed `buildYouTubeSyncSection()` and modulo chord assignment; preserved canonical offline arrangement in `getCurrentSection()`; added `computeSongArrangementFingerprint()`, `buildYouTubeBarMapCacheKey()`, versioned `qcoach_yt_bar_map_v2_` cache (ignoring v1), `scoreYouTubeVideoCandidate()`, `selectBestYouTubeCandidate()`, sequence-aware `alignTranscriptSegmentsToBars()` (no duration scaling, unique segment consumption for repeated refrains), bidirectional seek handling in `tickLoop()`, honest UI status pills, and `window.QCoach.youtubeSync` export.
4. `src/core/config.js` & `sw.js` — Bumped Service Worker cache key to `qcoach-studio-v7-5-5-m5-9-r1-4-2`.

## Added / Updated Tests, Scripts & Evidence
5. `tests/m5_9_r1_4_2_rhythm_completion_integrity.test.js` (new) — 4 focused Rhythm completion integrity tests.
6. `tests/m5_9_r1_4_2_youtube_sync_consistency.test.js` (new) — 4 focused YouTube sync consistency, candidate validation, repeated-refrain alignment, and v2 cache invalidation tests.
7. `tests/m5_9_r1_4_1_challenge_integrity.test.js` — Tightened `M5.9-R1.4.1-02` 1-bar early-finish assertion to verify fixed 24-slot denominator and `incomplete` classification.
8. Existing test files (20 files under `tests/`) — Updated expected SW cache key assertion to `qcoach-studio-v7-5-5-m5-9-r1-4-2`.
9. `scripts/verify_m5_9_r1_4_2_browser.py` (new) — Headless Chromium browser verification script.
10. `M5_9_R1_4_2_FOCUSED_TEST_LOG.txt`, `M5_9_R1_4_2_RAW_TEST_LOG.txt`, `M5_9_R1_4_2_BROWSER_EVIDENCE/`, `M5_9_R1_4_2_IMPLEMENTATION_REPORT.md`, `M5_9_R1_4_2_CHANGE_INVENTORY.md`, `M5_9_R1_4_2_KNOWN_LIMITATIONS.md`, and regenerated `CHECKSUMS_SHA256.txt` / `SHA256SUMS.txt`.
