# M5.6 Virtual Coach Foundation (Proposed Workstream) — Architecture

**Status:** Candidate returned for independent architect review; not accepted, not owner-approved, not authorised for publication.  
**Workstream:** M5.6 Virtual Coach Foundation (proposed numbering; no milestone renumbering vs. Charter M6/M7).

## Module Boundaries (`src/coach/`)
1. `src/coach/specialist-registry.js` — Six internal instrument capability declarations (`ukulele`, `guitar`, `piano`, `bass`, `harmonica`, `harmonium`) under one learner-facing `QCoach` identity.
2. `src/coach/evidence-adapter.js` — Read-only normalization of existing assessment/practice/activity/history records into immutable Coach-only evidence envelopes (`schemaVersion: 1`). Never mutates source stores or retains raw audio.
3. `src/coach/decision-engine.js` — Pure deterministic selection rules (`RULE_VERSION: 1.0.0`) producing at most 1 strength, 1 improvement priority, and 1 catalogue-verified next activity (or truthful `insufficient_evidence`).
4. `src/coach/phrase-library.js` — Versioned local templates (`1.0.0`) for welcome, introduction, count-in, encouragement, corrective instruction, transition, break, completion, debrief, and help unavailable.
5. `src/coach/language-composer.js` — Controlled composer rendering validated decisions + templates with HTML/text sanitization, safety guards against physical/longitudinal claims, and exact caption/speech parity.
6. `src/coach/coach-profile.js` — Guest/account-isolated preference facade reusing `qcoach_coach_modality_v1` / `qcoach_coach_modality_v1:user:<uid>` and local-only voice prefs `qcoach_coach_voice_prefs_v1` / `qcoach_coach_voice_prefs_v1:user:<uid>`.
7. `src/coach/speech-engine.js` — QCoach-owned speech engine abstraction wrapping `speechSynthesis` with honest `offline: 'unknown'`, voice listing/selection/preview, `speak`/`stop`/`pause`/`resume`/`repeatLast`, bounded `setRate`/`setPitch`, active-playing suppression, no page-load autoplay, and readable text fallback.
8. `src/coach/teacher-orchestrator.js` — Single `QCoach` teacher orchestrator coordinating specialist lookup → evidence normalization → decision engine → language composer → presentation payload. No DOM ownership.
9. `src/coach/coach-integration.js` — Lifecycle bridge (`prepareIntroduction`, `handleActivityCompleted`, `recommendNextActivity`, `requestHelp`, `onPlaybackStateChange`) wired to real embedded syllabus catalogues and existing Stage launch contracts without stealing Stage transport.

## Data Flow
`existing app activity + assessment/practice outputs` → `evidence-adapter` → `specialist-registry` → `decision-engine` → `language-composer + phrase-library` → `teacher-orchestrator` → `speech-engine / text presentation`.
