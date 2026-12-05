# M5.7 Architecture & Guided Practice State Machine

## 1. Module Responsibilities & Boundaries

M5.7 extends the M5.6 Virtual Coach Foundation incrementally without modifying primary navigation, Stage transport ownership, or persistence schemas:

- **`src/coach/qa-engine.js` (`QCoach.coach.qaEngine`)**: Pure, deterministic local intent classifier and grounded responder. Reads approved QCoach syllabi (`EMBEDDED_ALL_SYLLABI_BACKUP` / `packs/syllabus*.json`), specialist capability declarations (`src/coach/specialist-registry.js`), and verified live Stage context. Emits frozen responses with internal `knowledgeSources` citations and `isAssessmentFinding: false`. Never makes network calls or guesses unverified voicings.
- **`src/coach/guided-practice.js` (`QCoach.coach.guidedPractice`)**: Deterministic, cancellable state machine owning guided-practice sequencing, call-and-response turn ownership (`teacher` vs `learner`), count-in timing, repeatable/cancellable demonstrations, verified tempo adjustments, non-blocking hints, and strict completion gating. Never writes progress or achievements directly.
- **`src/coach/interactive-coach-ui.js` (`QCoach.coach.interactiveUi`)**: Subordinate UI controller bound inside `#stageCoachStrip` (Stage) and `#coachWeakSpotCard` (Learn). Enforces modality parity (`voice_text`, `voice_only` with accessible `Show transcript` recovery, `text_only`), speech idempotency across rerenders/reopens, and automatic teardown on navigation/instrument/account switches.
- **`src/coach/speech-engine.js`**: Extended with `dedupeKey` suppression (cleared on `stop()` or session change) to prevent duplicate speech on rerender/reopen/navigation.
- **`src/coach/coach-integration.js`**: Exposes M5.7 facade methods (`askQuestion`, `createGuidedSession`, `getSixInstrumentCapabilities`) alongside all existing M5.6 methods.

## 2. Guided Practice State Machine

### States
- **Inactive:** `idle`
- **Active:** `ready`, `count_in`, `demonstration`, `learner_attempt`, `hint`, `repeat`
- **Terminal (re-enterable via `idle` or `ready`):** `completed`, `cancelled`, `exited`, `interrupted`, `error`

### Legal Transition Table (`LEGAL_TRANSITIONS`)

| From State | Legal Next States |
|---|---|
| `idle` | `ready` |
| `ready` | `count_in`, `demonstration`, `learner_attempt`, `hint`, `cancelled`, `exited`, `interrupted`, `error` |
| `count_in` | `demonstration`, `learner_attempt`, `cancelled`, `exited`, `interrupted`, `error` |
| `demonstration` | `ready`, `count_in`, `learner_attempt`, `hint`, `repeat`, `cancelled`, `exited`, `interrupted`, `error` |
| `learner_attempt` | `hint`, `repeat`, `demonstration`, `completed`, `cancelled`, `exited`, `interrupted`, `error` |
| `hint` | `ready`, `count_in`, `demonstration`, `learner_attempt`, `repeat`, `cancelled`, `exited`, `interrupted`, `error` |
| `repeat` | `ready`, `count_in`, `demonstration`, `learner_attempt`, `cancelled`, `exited`, `interrupted`, `error` |
| `completed` / `cancelled` / `exited` / `interrupted` / `error` | `idle`, `ready` |

Any transition not listed above is rejected (`{ ok: false, rejected: true, reason: 'illegal_transition' }`) with zero state mutation and zero side effects.

## 3. Lifecycle Ownership, Cancellation & Stale-Async Guard

1. **Generation Token (`generationId`):** Incremented on every transition, cancel, exit, interrupt, or reset. Every scheduled timer (`setTimeout`) and async demo/count-in callback checks `myGen === generationId` before executing; stale callbacks are silently discarded.
2. **Timer & Audio Disposal:** `clearAllTimers()` and `stopExternalPlaybackAndSpeech()` run on every transition out of an active state and on `cancel()`, `exit()`, `interrupt()`, `reset()`, and `dispose()`.
3. **Automatic Teardown Hooks (`index.html`):** Active guided practice is retired immediately on:
   - Tab navigation away from Stage (`switchTab(tabName !== 'stage')`)
   - Instrument switch (`qcoach:instrument-changed`)
   - Account switch (`qcoach:account-changed`)
   - Page refresh / unload (`pagehide`, `beforeunload`)
   - Stage Shell transition to `idle` or `interrupted`

## 4. Completion Gating & Trust Boundaries

- `completeFromActivityContract(payload)` succeeds **only** when:
  1. `state === 'learner_attempt'`
  2. `payload.verified === true && payload.genuineCompletion === true`
  3. `payload.sessionToken` matches the bound Stage session token (when present)
  4. `completionCommitted === false` (idempotent single-commit)
- Teacher demonstrations, count-ins, prompts, hints, repeat requests, cancellations, exits, and interruptions **never** trigger `completed` and **never** invoke progress, scorecard, or achievement persistence.
- No raw audio is recorded, stored, or uploaded. No learner questions or personal data are sent to any external service.
