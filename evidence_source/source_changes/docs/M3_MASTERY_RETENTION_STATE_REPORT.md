# QCoach Studio — M3 Mastery & Retention State-Transition Report (`v7.3.3-m3.3a`)

## Approved Evidence Model (Implemented in `src/core/assessment-engine.js` & `src/core/assessment-contracts.js`)
1. **Two qualifying independent demonstrations in SEPARATE sessions with task-identity diversity:**
   - Requires `evidenceClass === 'audio_independent'`, `confidence` in `{'high', 'medium'}` (`CONF_RANK >= 2`), `score >= rubric.passScore` (instrument/task-specific provisional heuristic thresholds ranging from **72% to 80%** in `TASK_ASSESSMENT_RUBRICS`; blanket 75% removed in M3.1), `downgradeReasons.length === 0`, and `!interrupted`.
   - Each qualifying demonstration persists `taskId` (and `itemId`/`rubricId`). Broad competency rubric bundles require distinct, competency-relevant tasks (`minDistinctTasksForMastery: 2`) across separate sessions; repeating one elementary drill across two sessions does **not** confirm broad bundle mastery.
   - Historical demos lacking `taskId` are preserved read-only and are never silently upgraded to satisfy strengthened task-diversity checks.
   - Same-session repeats (`sessionId` already present in `qualifyingIndependentDemos`) are logged in `history` as `same_session_demo_not_counted_separately` and do **not** satisfy the 2nd demonstration.
2. **Delayed independent retention check NO EARLIER THAN 7 days UTC:**
   - `RETENTION_MIN_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000` (`604,800,000 ms`) after `qualifyingIndependentDemos[1].recordedAt` (sorted chronologically by valid UTC timestamp).
   - Verified boundary test: `6d 23h 59m 59s` → `retentionDue: false`; `7d 00h 00m 00s` → `retentionDue: true`.
3. **Bounded `non_audio_task` Modality Separation (DEC-M3-05):**
   - Deterministic notation/theory checks (`staff`, `symbols`, `music_theory_quiz`) emit `evidenceClass: 'non_audio_task'` stored separately in `nonAudioOutcomesByTask`.
   - `non_audio_task` can **never** count as an `audio_independent` demonstration, satisfy two-session audio mastery or 7-day audio retention, or imply instrument playing proficiency.
4. **Trust Boundary & Placement Scope:**
   - All client-computed assessment, mastery, retention, and non-audio records carry `verification_status: 'client_reported'` (never `server_verified`). Retention timestamps use the client UTC clock under this boundary.
   - Fast-start adaptive placement probes cover **Grades 1–5** (`Novice` through `Band Player`) across all six instruments; Grades 6–8 do not have adaptive diagnostic probes (advanced learners may use non-blocking recalibration).
   - All rubric thresholds (`72–80%`) and progression timing tolerances remain `provisional_heuristic` pending physical-device calibration under T0.

## State Transitions (Append-Only & Non-Blocking)

| Current State | Trigger Event | Next State | History Preserved? | Blocks Guided Path? |
|---|---|---|---|---|
| `not_started` | Guided practice or non-audio self-check | `practised` | Yes | **No** |
| `practised` | 1st qualifying independent demo (`sess-A`, `task-1`) | `independently_demonstrated` | Yes | **No** |
| `independently_demonstrated` | 2nd qualifying demo in SAME session (`sess-A`) | `independently_demonstrated` | Yes | **No** |
| `independently_demonstrated` | 2nd qualifying demo in SEPARATE session (`sess-B`) with SAME `task-1` on broad bundle | `independently_demonstrated` (`same_task_repeat_insufficient_for_bundle_mastery`) | Yes | **No** |
| `independently_demonstrated` | 2nd qualifying demo in SEPARATE session (`sess-B`) with DISTINCT competency-relevant `task-2` | `mastery_confirmed` | Yes | **No** |
| `mastery_confirmed` | UTC clock reaches `>= secondDemo + 7 days` | `retention_pending` (`retentionDue: true`) | Yes | **No** |
| `retention_pending` | Learner skips contextual retention check | `retention_pending` (`shouldPromptRetention: false`) | Yes | **No** |
| `retention_pending` | Independent retention check fails (`score < rubric.passScore`, high/med conf) | `needs_review` (targeted review offered) | **Yes** (all prior demos kept) | **No** |
| `retention_pending` / `needs_review` | Independent retention check passes (`>= 7 days`) | `retention_confirmed` (`shouldPromptRetention: false`) | Yes | **No** |

Anti-treadmill rule: once `retention_confirmed`, `shouldPromptRetention` returns `false` so the learner is not repeatedly re-tested without pedagogical reason.

## Authoritative Canonical Level Taxonomy (Specification Correction)

> The canonical level set is sourced from `QCOACH_LEVELS` / `QCOACH_LEVEL_LABELS` in `src/core/assessment-contracts.js`: Novice, Apprentice, Rhythm Player, Groove Specialist, Band Player, Worship Leader, Worship Arranger, Maestro. The earlier M3.3B scope line listing Beginner and Strummer was a documentation typo. Beginner and Strummer are legacy input values, not canonical output labels.
