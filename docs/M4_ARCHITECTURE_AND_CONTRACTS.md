# QCoach Studio — M4 Architecture & Data Contracts (`7.4.1-m4`)

**Status:** Developer candidate for independent review (not yet accepted or published)  
**Baseline:** `7.3.2.2-m3.2.1.2` (`8589a6ce25a398103c6fa5a7be18a3c2f723b177e2c84ef78f181b4a763a918d`)  
**Core Module:** `src/core/personalised-practice.js` (`QCoach.personalisedPractice`)

---

## 1. Architectural Role
M4 adds a deterministic, offline-first, read-only Personalised Practice & Adaptive Learning layer on top of the accepted M3 assessment foundation. It introduces **zero** new paid dependencies, **zero** network calls, **zero** raw audio persistence, and **zero** Supabase schema migrations.

### Integration Boundaries
- **Evidence Source (Read-Only):** `QCoach.assessmentStore.loadInstrumentAssessmentState({ user, instrumentId, storage })` scoped strictly to the active account (`guest` or signed-in `user.id`) and active instrument (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`).
- **Canonical Contracts:** `QCoach.assessmentContracts` (`INSTRUMENT_COMPETENCY_BLUEPRINTS`, `TASK_ASSESSMENT_RUBRICS`, `resolveTaskRubric`, `normalizeDrillToTaskSpec`, `INSTRUMENT_CHORD_VOCABULARIES`, `canonicalizeChordSymbol`).
- **Curriculum & Unlock Authority:** `QCoach.dashboard` (`isLessonUnlocked`, `findNextEligibleGuidedStep`). M4 complements Guided Path navigation and never bypasses unlock rules or mutates `verifiedGrade`.
- **Mastery & Retention Separation:** `QCoach.assessmentEngine.evaluateMasteryState` is called read-only to inform revision spacing. M4 revision prompts carry `awardsMasteryOrRetention: false` and never mutate `masteryByBundle`, `qualifyingIndependentDemos`, `retentionChecks`, or `retentionEligibleAt`.
- **UI Integration:** `index.html` renders `#learnPersonalisedPracticeCard` inside `#learnUnlockedContent` via `renderWeeklyPracticePlan()`, preserving completion-only semantics via `setPendingPracticePlanContext` / `completePendingPracticePlanIfMatched`.

---

## 2. Deterministic Algorithms & Contracts

### 2.1 Evidence Ingestion (`ingestAssessmentEvidence`)
- Bounds scan to the latest `250` attempts (`M4_CONFIG.maxAttemptsScanned`).
- Deduplicates by `attemptId` (first valid occurrence kept).
- Enforces exact `instrumentId` match and canonical blueprint dimension filtering.
- Excludes malformed records, invalid timestamps, and future timestamps beyond `15 min` clock-skew tolerance (`maxClockSkewMs = 900000`). Minor skew (`<= 15 min`) is clamped to `now`.
- Excludes from diagnostic scoring: `confidence` outside `{medium, high}`, `evidenceClass` in `{self_check, unassessable}`, invalid/null numeric scores, `interrupted === true`, and signal/ambiguity failures (`silence`, `clipping`, `noise`, `mic_denied`, `permission_denied`, `ambiguous_chord`, `inconclusive_signal`).
- Chronological sort: `recordedMs` ascending, tie-break `attemptId` ascending.

### 2.2 Weak-Spot Identification (`identifyWeakSpots`)
- Evaluates each canonical blueprint dimension for the active instrument using up to the `5` most recent reliable attempts (`recentWindowSize = 5`).
- Requires at least `2` recent reliable attempts (`minReliableAttemptsForWeakSpot = 2`) before diagnosing a weak spot.
- **Robust Recent Score:**
  - Recency weights `[0.34, 0.26, 0.18, 0.12, 0.10]` normalized to active window length (`weightedMean`).
  - `robustScore = round1(0.6 * weightedMean + 0.4 * median)`.
- **Target Threshold:** Uses the task rubric `passScore` (`rubricPassScore` or `resolveTaskRubric`). Where no rubric exists, marks `isFormativeOnly: true` with provisional heuristic reference `72` without claiming calibrated diagnosis.
- **Deterministic Sort & Tie-Breaker:** `deficit` desc → `reliableAttemptCount` desc → blueprint `weight` desc → `dimensionId` asc.

### 2.3 Adaptive Difficulty (`computeAdaptiveDifficulty`)
- Requires `>= 2` reliable attempts and an explicit task rubric (`passScore`). Formative/uncalibrated tasks hold steady (`decision: 'hold'`, `stepDelta: 0`).
- **Step Up (`+1`):** Last 2 consecutive reliable attempts each `>= min(95, passScore + 10)` AND `robustScore >= min(95, passScore + 10)`.
- **Step Down (`-1`):** Last 2 consecutive reliable attempts each `< max(40, passScore - 10)` AND `robustScore < max(40, passScore - 10)`.
- **Hysteresis (`0`):** Single attempts, mixed runs, or mid-band scores hold steady.
- **BPM Guardrail (C-01 Hardened):** Only suggests a BPM change (`±8%`, clamped to `[0.85x, 1.10x]` of source BPM and `[40, 240]`) when staying on the same drill (`drillSubstituted === false`) AND `normalizeDrillToTaskSpec` confirms valid `bpm`, `durationMetadataAvailable === true`, `expectedBeatsMs.length > 0`, and timing dimension/evidence support. When an unlocked sibling tier is substituted (`drillSubstituted === true`), BPM override is suppressed (`suggestedBpm: null`, `bpmDelta: 0`, `sourceBpm` = sibling BPM) so the original drill's BPM adjustment is never carried onto a different drill.

### 2.4 Revision Scheduling (`computeRevisionSchedule`)
- Purely recomputed on demand from M3 evidence + `masteryByBundle` (no redundant persisted schedule or DB schema).
- Uses local calendar-day arithmetic (`toLocalDateKey`, `addLocalCalendarDays`, `diffLocalCalendarDays`) immune to DST `86400000ms` drift.
- **Intervals (Provisional Heuristic):**
  - `needs_review` or `robustScore < targetThreshold` → `1` day
  - `practised` / `independently_demonstrated` → `3` days
  - `mastery_confirmed` / `retention_pending` → `7` days
  - `retention_confirmed` → `14` days
- **Deterministic Sort:** `isDue` desc → `overdueDays` desc → `robustScore` asc → `curriculumOrder` asc → `bundleId` asc.

### 2.5 Song-to-Skill Links (`matchSongsToSkills`)
- Grounded strictly in actual `song.musicalMeta` (`chords`, `meter`, `bpm`, `key`) and active instrument task metadata.
- **Bass:** Always returns `supported: false` (`unsupported_instrument_song_metadata`) because song packs store chord charts, not bassline notation.
- **Melody / Scale / Single-Note Tasks (all instruments, including Harmonica single-note):** Returns `supported: false` (`no_melody_metadata_in_song`); never infers melody or hole selection from chords.
- **Polyphonic Chord Tasks (Ukulele, Guitar, Piano, Harmonium, native Harmonica chord drills):** Canonicalizes chords via `canonicalizeChordSymbol`, verifies membership in `INSTRUMENT_CHORD_VOCABULARIES[instrumentId]`, requires `>= 2` shared chords (`>= 1` for single-chord drills) and `>= 50%` overlap, and attaches explicit `nonClaim`.

### 2.6 Practice Plan Contract (`buildPersonalisedPracticePlan`)
Returns a 4-block, 10-minute plan (`warmup` 2m, `focus` 3m, `revision` 2m, `song` 3m). Each block exposes:
`blockKey`, `durationMin`, `activityType`, `activityId`, `completionTargetId`, `title`, `instrumentId`, `targetDimensions`, `reasonCode`, `reasonText`, `evidenceSummary`, `confidence`, `difficultyDecision`, `revisionDueAt`, `songId`, `songSkillLink`, `isLocked`, `isFallback`.
