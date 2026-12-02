# QCoach Studio — M3 Security, Privacy & Data-Integrity Report (`v7.3.0-m3`)

## 1. Client/Server Trust Boundaries (`SEC-01`)
- Every M3 placement record, attempt evidence record, and merged cloud record enforces `verification_status: 'client_reported'` (`assessment-contracts.js`, `assessment-engine.js`, `assessment-store.js`).
- Browser code never writes or promotes records to `server_verified`.
- Legacy `drill_scorecards_v2` `server_verified` protection (`practice-session.js` & `index.html`) remains untouched and verified by M0, M2, and M3 regression tests.

## 2. On-Device Audio Privacy (`SEC-02`)
- All signal analysis (quality, YIN pitch, Goertzel chroma, rhythm/duration) runs 100% locally in-memory on browser PCM frames (`src/core/assessment-audio.js`).
- Zero raw microphone audio is uploaded, transmitted, or persisted (`rawAudioRetained: false`, `rawAudioUploaded: false` enforced by `validateAttemptEvidence()`).
- Zero paid cloud audio services or third-party audio SDKs added.
- `QCoach.assessmentAudio.releaseMediaStreamTracks(stream)` stops all active `MediaStreamTrack` instances when an attempt ends.

## 3. Secret Scan & Zero Database Operations (`SEC-03`, `SEC-04`)
- `python3 scripts/check_syntax_and_secrets.py` passed across all **48 client files** with **0 secrets** and **0 syntax errors**.
- **Zero database schema changes or migrations:** M3 persists versioned assessment state inside existing `public.profiles.learning_state.m3Assessment` JSONB (already protected by M0/M2 RLS policies and least-privilege grants). No DDL, DML, RLS, Auth, or Supabase operations were performed.

## 4. Account, Guest & Instrument Isolation (`DATA-01..DATA-06`)
- Guest data stays strictly local (`qcoach_u_guest_<inst>_assessment_v1`); `buildCloudAssessmentPayload()` returns `null` for guest and never populates cloud queues.
- Signed-in accounts isolate data by `qcoach_u_<uid>_<inst>_assessment_v1` across all 6 instruments; Account A and Account B have zero cross-contamination.
- Offline attempts persist in local storage and `qcoach_u_<uid>_<inst>_assessment_queue_v1`; `mergeAssessmentStates()` deduplicates by stable `attemptId` and orders by UTC `recordedAt` for idempotent sync retries.
- Accepted M2.3-R1 / R1.1 instrument preference isolation and latest-selection precedence remain 100% intact (all 20/20 R1 + R1.1 tests pass).
