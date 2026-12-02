# QCoach Studio — M3.2.1.1 Security & Data Integrity Report (`v7.3.2.1-m3.2.1.1`)

## 1. On-Device Transient Audio & Privacy
- **Raw audio non-retention:** All PCM analysis occurs transiently in-memory inside `src/core/assessment-audio.js` and `src/core/assessment-runtime.js`. `progressionWindowSummaries` stores strictly bounded scalar metadata (`windowId`, `startMs`, `endMs`, `durationMs`, `rms`, chord label, score, confidence, boundary flags) capped at 256 entries and discarded when the attempt ends. `retainedWindows` remains capped at 4 transient windows and cleared on cancel/finish.
- **Zero raw audio upload or storage:** Verified by `tests/m3_2_1_1_progression_repetition_duration.test.js` (`T09`, `T11`) asserting `rawAudioRetained === false`, `rawAudioUploaded === false`, and zero `Float32Array` or `"pcm"` serialization in local storage dumps.

## 2. Secrets, Dependencies & Network Surfaces
- **Secret scan:** `python3 scripts/check_syntax_and_secrets.py` scanned 49 client files and passed with `0` secrets, `0` service-role keys, and `0` hard-coded administrator credentials.
- **Dependencies & infrastructure:** Zero new npm/Python packages, zero paid dependencies, zero build pipelines, and zero new external network endpoints introduced.

## 3. Account, Instrument & Session Isolation
- Account A / Account B / Guest storage isolation and six-instrument separation remain intact (verified by `T11` in `m3_2_1_1_progression_repetition_duration.test.js` and all M0/M1/M2/M2.3/M3.1/M3.2 baseline suites).
- Client-side assessment attempts continue to record `verification_status: 'client_reported'` and never overwrite `server_verified` records.

## 4. Governance & Non-Publication Confirmation
- **No GitHub actions performed** (no commit, push, PR, or release tag).
- **No Supabase actions performed** (no schema, RLS, migration, or Edge Function modifications).
- **No production publication performed.**
