# QCoach Studio — M3.1 Implementation Report (`v7.3.1-m3.1`)

**Milestone:** M3.1 — Runtime Integration & Assessment Integrity Completion (corrective continuation within M3)  
**Release ID:** `7.3.1-m3.1`  
**Working Source Modified:** `qcoach_studio_v7_3_0_m3.zip` (SHA-256 `09ae4953490e472c860f2c8b6738c1af4e614253c48131bd1053fdb059e57ba5`)  
**Original Accepted Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (SHA-256 `47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)  
**Date:** 2026-12-02  

---

## Resolution of All 10 Independent Review Findings

1. **Blocker 1 — Live Quick Placement UI Wired (`INT-01..INT-06`):**
   - Added `src/core/assessment-runtime.js` (`QCoach.assessmentRuntime`) and `#m3FastStartPlacementModal` in `index.html`.
   - `#btnM3QuickPlacement` now opens `openM3FastStartPlacementModal()`, routing Beginner Direct (0 probes → immediate Novice), Experienced/Band Accelerated (2–3 probes → Band Player), Unsure Adaptive (<=4 probes, early stop), Skip/No-Mic provisional fallback, and Recalibration through real `QCoach.assessmentPlacement` + `QCoach.assessmentStore.savePlacement()`, then immediately launching the recommended Guided Path drill via `routeM3PlacementToGuidedPath()`.
2. **Blocker 2 — Live Practice & Mic PCM Pipeline Wired (`INT-07..INT-11`):**
   - `launchInteractiveDrill()` calls `QCoach.assessmentRuntime.beginPracticeAttempt()` with a genuine per-session `sessionId` (reused across attempts in the same session), instrument rubric, `state` controls, and `sharedStream: listenEngine.stream`.
   - `chordListenLoop()` feeds real `Float32Array` PCM frames (`listenEngine.timeData`) into `QCoach.assessmentRuntime.feedLivePcmFrame()` without requesting duplicate mic permissions.
   - Drill completion calls `QCoach.assessmentRuntime.finishPracticeAttempt()`, running `assessmentAudio.assessInstrumentAttempt()`, finalizing provenance, storing idempotently in `assessmentStore`, rendering `#m3PostAttemptFeedbackPanel`, and preserving shared Stage streams (`owner: 'shared_stage'`) while releasing M3-exclusive streams (`owner: 'm3_exclusive'`).
3. **Blocker 3 — Attempt-Scoped Independent Mode Enforced (`INT-12..INT-14`):**
   - `beginPracticeAttempt()` snapshots Guided preferences and forcibly disables all 7 prohibited aids (`hintsEnabled`, `displayedSolutions`, `liveCorrectnessFeedback`, `slowedPlayback`, `backingAccompaniment`, `waitModeEnabled`, `autoSlowdownEnabled`) at the actual controls while keeping `metronomeEnabled` permitted, then restores the user's original Guided settings on attempt end.
   - Mid-attempt aid activation (`recordLiveControlAid`) or interruption (`interruptActiveAttempt`) downgrades the attempt out of independent mastery.
4. **Blocker 4 — Duplicate `evidenceCount` Fixed (`INT-16`):**
   - `updateCompetencyProfileFromAttempt()` deduplicates input dimensions and increments `d.evidenceCount` exactly once per unique attempt.
5. **Blocker 5 — Full `recordAttempt()` Idempotency & Conflict Detection (`INT-17`):**
   - `recordAttempt()` checks `attemptFingerprint()` on existing `attemptId`: identical replays return immediately as `duplicate_noop` without mutating attempts, profile, mastery, history, or queue; differing immutable content is rejected (`conflict_rejected`), original data preserved, and conflict recorded in `state.conflicts`.
6. **Finding 6 — Task-Specific Assessment Criteria (`INT-15`):**
   - Added `TASK_ASSESSMENT_RUBRICS` and `resolveTaskRubric()` in `assessment-contracts.js` with explicit per-instrument thresholds and rationales (Ukulele 72/78%, Guitar 72/78%, Piano 78/80%, Bass 74/76%, Harmonica 74/72%, Harmonium 74/76%). Uncalibrated tasks (e.g. Sight-Reading) return `rubricPassScore: null` (`uncalibrated_task_rubric`) and give formative feedback without silently applying a blanket 75 threshold.
7. **Finding 7 — Selective Offline Queue Acknowledgement (`INT-22`):**
   - `syncCloudProgressQuietly()` captures `m3SyncSnapshot = QCoach.assessmentStore.buildCloudAssessmentSnapshotWithQueue()` before upsert, and calls `QCoach.assessmentStore.acknowledgeSyncedAttemptIds(m3SyncSnapshot.includedAttemptIdsByInstrument)` ONLY AFTER confirmed profile + song sync success.
8. **Finding 8 — Chronological Mastery, Deduped Merge & Cloud Validation (`INT-18..INT-21`):**
   - `evaluateMasteryState()` sorts `qualifyingIndependentDemos` by valid UTC `recordedAt` before selecting the 2nd chronological separate-session demo and computing `retentionEligibleAt`.
   - `deduplicateHistory()` deduplicates merged history by deterministic `eventKey`.
   - `validateCloudAssessmentPayload()` validates `schemaVersion === 1`, 6-instrument whitelist, types, timestamps, and bounded array sizes before hydration; `boundAttemptsPreservingMastery()` never prunes qualifying mastery/retention attempts.
9. **Finding 9 — Truthful Learn Strip (`INT-05`):**
   - `getLearnStripViewModel()` displays `"Choose a starting point"` when no real placement is stored (never a false `"Novice · Provisional"` badge).
10. **Finding 10 — App-Level Integration Tests (`INT-01..INT-27`):**
    - Added `tests/m3_1_runtime_integration_and_integrity.test.js` (10 integration test groups) verifying real runtime paths; total suite now **132/132 PASS**.
