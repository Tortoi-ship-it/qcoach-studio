# QCoach Studio — M5.9 R1.4.1 Changed-File Inventory

## Modified Application Files
1. `src/core/challenges.js` — Rebuilt measurement provenance and scoring integrity across all four challenges: truthful `60-Second Chord Identification` labelling, canonical `QCoach.rhythmGrid` `recordRhythmTap` with single-slot deduplication (`scoredActiveSlots`), `±150ms` boundary checks, rest/off-beat error counting, `pauseAttempt`/`resumeAttempt`, transparent `expectedActiveSlots`/`missedSlots`/`denominatorLabel`, `Skill Challenge (Self-Reported)` flags/limitations, and authentic 5-line SVG staff renderer (`renderStaffNotationSvg`) with Treble/Bass clefs, ledger lines, and zero pre-answer text hints.
2. `src/core/secondary-screens.js` — Updated `renderChallengesHtml` and `bindSecondaryScreenEvents` for R1.4.1: renders 5-line SVG staff for Sight Reading with post-answer-only feedback, delegates Rhythm taps directly to `ctrl.recordRhythmTap`, adds Pause/Resume control, renders Self-Reported badges on Skill Challenge, discloses measurement type/denominator/method/limitations on every detail & result screen, and hooks `suspendOrCancelActiveChallenge` on `stage:autoPausedOnExit`, `pagehide`, `hashchange`, and `popstate`.
3. `src/core/config.js` — Bumped `APP_META.serviceWorkerCacheName` to `qcoach-studio-v7-5-5-m5-9-r1-4-1`.
4. `sw.js` — Bumped `CACHE_NAME` to `qcoach-studio-v7-5-5-m5-9-r1-4-1`.

## Added / Updated Tests, Scripts & Evidence
5. `tests/m5_9_r1_4_1_challenge_integrity.test.js` (new) — 6 focused tests covering every R1.4.1 challenge correction and edge case.
6. Existing test files (19 files under `tests/`) — Updated expected SW cache key assertion string to `qcoach-studio-v7-5-5-m5-9-r1-4-1`.
7. `scripts/verify_m5_9_r1_4_1_browser.py` (new) — Headless Chromium mobile (`390×844`) and desktop (`1440×900`) verification and screenshot capture script.
8. `M5_9_R1_4_1_RAW_TEST_LOG.txt` (new) — Full raw output from `node --test tests/*.test.js` (`192/192` passed).
9. `M5_9_R1_4_1_BROWSER_EVIDENCE/` (new) — 12 PNG screenshots + `browser_verification_results.json`.
10. `M5_9_R1_4_1_IMPLEMENTATION_REPORT.md`, `M5_9_R1_4_1_CHANGE_INVENTORY.md`, `M5_9_R1_4_1_KNOWN_LIMITATIONS.md` (new).
11. `CHECKSUMS_SHA256.txt` & `SHA256SUMS.txt` — Regenerated SHA-256 checksum manifests for the complete R1.4.1 package.

## Untouched Protected Areas
- `index.html`, `src/coach/*` (M5.6/M5.7/M5.8 engines), `src/core/assessments.js`, `src/core/achievements*.js`, `src/stage/rhythm-grid.js`, `packs/*`, `supabase/*`, `assets/*`.
