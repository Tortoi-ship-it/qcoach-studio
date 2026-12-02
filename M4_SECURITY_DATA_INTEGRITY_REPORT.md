# QCoach Studio — M4 Security & Data Integrity Report (`7.4.1-m4`)

## 1. Account & Instrument Isolation
- `src/core/personalised-practice.js` consumes M3 assessment state exclusively through `assessmentStore.loadInstrumentAssessmentState({ user, scopeId, instrumentId, storage })`, which keys storage under `qcoach_u_<scopeId>_<instSuffix>assessment_v1`.
- Every ingested attempt is filtered by exact normalized `instrumentId`; cross-instrument and cross-account attempts are excluded.
- Daily plan completion keys remain scoped under `qcoach_u_<scopeId>_<instSuffix>plan_done_<YYYY-MM-DD>` and `completePendingPracticePlanIfMatched()` verifies exact match on `blockKey`, `expectedDrillId` / `'song:' + songId`, `accountScope`, `instrument`, and local calendar date.

## 2. Persistence & Database / SQL Audit
- **Zero Supabase schema changes or migrations:** `supabase/` is 100% untouched from the accepted M3.2.1.2 baseline.
- **Zero new browser storage keys:** M4 recomputes weak spots, adaptive decisions, revision schedules, and song links deterministically on demand from existing M3 local/synced state and existing daily-plan completion keys, preventing cross-device persistence drift.
- **Read-Only M3 Integrity:** Verified via before/after deep equality (`tests/m4_personalised_practice_core.test.js`) that `buildPersonalisedPracticePlan` and `computeRevisionSchedule` never mutate `attempts`, `competencyProfile`, `masteryByBundle`, `qualifyingIndependentDemos`, `retentionChecks`, or `retentionEligibleAt`.

## 3. Privacy & Raw Audio Audit
- M4 performs **zero** microphone capture (`getUserMedia`), **zero** `MediaRecorder` / `AudioBuffer` access, and **zero** raw audio persistence or upload.
- M4 makes **zero** network `fetch()` calls and sends zero telemetry or external AI requests.

## 4. Dependency & Secret Scan Audit
- **New paid or third-party dependencies:** `0` (pure vanilla zero-build JavaScript).
- **Secret scan:** `python3 scripts/check_syntax_and_secrets.py` scanned all `50` client-facing files (`index.html`, `sw.js`, `manifest.webmanifest`, `34` `src/` modules, `13` `packs/*.json`) and returned `0` findings (`EXIT_CODE=0`).
- **XSS Mitigation:** All dynamically rendered M4 strings (`tag`, `title`, `reasonText`, `blockKey`, `activityId`, `reasonCode`, `aria-label`) are HTML-escaped via `escapeM4Html()` before DOM insertion.
