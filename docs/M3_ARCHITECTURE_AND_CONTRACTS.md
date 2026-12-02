# QCoach Studio — M3 Architecture & Data Contracts (`v7.3.0-m3`)

## 1. Modular Architecture (32 Zero-Build Client Modules)
M3 adds 5 dual-environment (Browser + Node.js) modules under `src/core/` without introducing any build step, framework, or external dependency:

| Module | Global Namespace | Responsibility |
|---|---|---|
| `src/core/assessment-contracts.js` | `QCoach.assessmentContracts` | Canonical 8 QCoach level labels, schema v1 enums, 6-instrument competency blueprints, transferable knowledge list, and runtime validators. |
| `src/core/assessment-audio.js` | `QCoach.assessmentAudio` | On-device PCM signal quality analyzer, YIN low-frequency pitch estimator, Goertzel chroma chord matcher, rhythm/onset/duration analyzer, 6 instrument adapters, honest feedback, and `releaseMediaStreamTracks()`. |
| `src/core/assessment-placement.js` | `QCoach.assessmentPlacement` | Fast-start placement engine (Beginner direct, Experienced accelerated, Unsure adaptive, non-blocking fallbacks, multidimensional level derivation, history-preserving recalibration). |
| `src/core/assessment-engine.js` | `QCoach.assessmentEngine` | Guided vs Independent mode provenance controller (metronome-only rule, tamper/interruption downgrade) and progressive non-blocking mastery/retention state machine. |
| `src/core/assessment-store.js` | `QCoach.assessmentStore` | Versioned account/instrument local storage, offline queue, transferable knowledge store, deterministic idempotent sync merge, and `profiles.learning_state.m3Assessment` payload builder/hydrator. |

## 2. Versioned Data Contracts (`schemaVersion: 1`)
- **Storage Keys (Account- and Instrument-Scoped):**
  - `qcoach_u_<uid>_<inst>_assessment_v1` — placement, `placementHistory`, `competencyProfile`, `attempts` (capped at 250), `masteryByBundle`.
  - `qcoach_u_<uid>_<inst>_assessment_queue_v1` — persistent offline sync queue for signed-in accounts (never populated for guest).
  - `qcoach_acct_<uid>_transfer_v1` — account-level transferable musical knowledge (`establishedConcepts`, `sourceInstruments`).
- **Cloud Persistence (Zero Schema Change):**
  - Serializes into existing `public.profiles.learning_state.m3Assessment` JSONB via `syncCloudProgressQuietly()` and hydrates via `loadCloudProgress()` using `QCoach.assessmentStore.hydrateCloudAssessmentPayload()`.
  - Legacy `drill_scorecards_v2` and `drill_scores_v4` remain intact and authoritative for Guided Path drill completion; M3 never overwrites `server_verified` scorecards.
- **Exact Eight QCoach Level Labels:**
  `Novice` (1), `Apprentice` (2), `Rhythm Player` (3), `Groove Specialist` (4), `Band Player` (5), `Worship Leader` (6), `Worship Arranger` (7), `Maestro` (8).
