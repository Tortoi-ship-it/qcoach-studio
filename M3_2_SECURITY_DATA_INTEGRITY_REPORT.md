# QCoach Studio — M3.2 Security & Data-Integrity Report (`v7.3.2-m3.2`)

1. **Transient, Bounded On-Device Audio (`M32-07`, `M32-30`):**
   - `assessment-runtime.js` caps incremental window summaries at `64` and transient PCM re-evaluation buffers at `4`, explicitly clearing `retainedWindows.length = 0` on attempt completion or cancellation.
   - Zero raw microphone audio is uploaded, written to `localStorage`, stored in IndexedDB, or included in cloud sync payloads.
   - Shared Stage microphone streams (`owner: 'shared_stage'`) are never stopped when ending an M3 attempt; M3-exclusive streams (`owner: 'm3_exclusive'`) are stopped via `releaseMediaStreamTracks()`.
2. **Honest Provenance & Trust Boundaries (`M32-01`, `M32-30`):**
   - Self-report placement buttons record `provenanceClass: 'self_check'`, `placementStatus: 'provisional'`, `placementConfidence: 'low'`, and `isIndependentMastery: false`.
   - All browser-generated evidence enforces `verification_status: 'client_reported'` and never overwrites `server_verified` scorecards.
3. **Session & Account Isolation (`M32-23`, `M32-29`):**
   - Practice sessions persist under scoped keys `qcoach_u_<scopeId>_<inst>_practice_session_v1` with a 30-minute idle timeout boundary, preserving strict Guest / Account A / Account B and six-instrument isolation.
   - Offline queue selective acknowledgement (`acknowledgeSyncedAttemptIds`) clears only IDs demonstrably included in a confirmed cloud sync snapshot.
4. **Zero Unauthorized Changes (`M32-33`):**
   - `python3 scripts/check_syntax_and_secrets.py` scanned 49 client files with 0 secrets and 0 syntax errors.
   - Zero Supabase schema/RLS/migration changes, zero GitHub writes/pushes, zero paid dependencies.
