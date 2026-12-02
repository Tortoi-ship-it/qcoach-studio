# QCoach Studio — M3.1 Security & Data-Integrity Report (`v7.3.1-m3.1`)

1. **Idempotency & Immutable Conflict Protection (`INT-16`, `INT-17`):**
   - `recordAttempt()` computes `attemptFingerprint()` over immutable attempt fields. Replaying an existing `attemptId` with matching content returns `duplicate_noop` without modifying `attempts`, `competencyProfile.dimensions[*].evidenceCount`, `masteryByBundle`, `history`, or the offline queue.
   - Replaying an existing `attemptId` with altered immutable fields returns `conflict_rejected`, preserves the original stored attempt, and appends a bounded record to `state.conflicts`.
2. **Chronological Mastery & Bounded History Integrity (`INT-18..INT-20`):**
   - `evaluateMasteryState()` sorts qualifying demonstrations by valid UTC `recordedAt` before selecting the 2nd chronological separate-session demo and computing `retentionEligibleAt` (`+604,800,000 ms`).
   - `mergeAssessmentStates()` deduplicates history via deterministic `eventKey` and `boundAttemptsPreservingMastery()` ensures qualifying mastery/retention attempts are never pruned when capping `attempts` at 250.
3. **Cloud Payload Validation (`INT-21`):**
   - `validateCloudAssessmentPayload()` enforces `schemaVersion === 1`, whitelists only the 6 supported instruments, rejects malformed objects, invalid timestamps, and oversized arrays (`> 500` attempts), and isolates per-instrument validation failures so one bad instrument payload never corrupts other instruments.
4. **Selective Offline Queue Acknowledgement (`INT-22`):**
   - `syncCloudProgressQuietly()` captures exact included queued `attemptId`s prior to upsert and calls `acknowledgeSyncedAttemptIds()` ONLY AFTER both `profiles` upsert and `song_progress` sync confirm success. Offline, rejected, or failed syncs retain all pending items.
5. **Safe Microphone Ownership & On-Device Audio Privacy (`INT-10`, `INT-26`):**
   - `releaseAttemptMicSafely()` distinguishes `owner: 'shared_stage'` (never stopped when ending an M3 attempt) from `owner: 'm3_exclusive'` (stopped via `releaseMediaStreamTracks()`).
   - Zero raw microphone audio is uploaded or persisted; all PCM analysis runs in-memory on device.
6. **Trust Boundaries, Secrets & Zero DB Operations (`INT-26`):**
   - All client M3 records enforce `verification_status: 'client_reported'`; `server_verified` scorecards remain protected.
   - Secret scan passed across 49 client files (0 secrets); zero database migrations, DDL/DML, or GitHub operations were performed.
