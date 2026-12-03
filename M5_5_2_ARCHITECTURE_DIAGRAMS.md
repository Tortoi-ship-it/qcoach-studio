# QCoach Studio — M5.5.2 Architecture Diagrams

## 1. Current-to-Target Activity Flow

```mermaid
flowchart LR
  subgraph Launchpads["Authoritative Launchpads (Boundaries Preserved)"]
    L["Learn Workspace (#viewLearnPath)"]
    S["Songs / Songbook (#viewSongbook)"]
    A["M3 Placement & Gate-Pass Entry"]
  end

  subgraph M552["M5.5.2 Universal Stage Architecture (src/stage/)"]
    R["Activity Registry\n(activity-registry.js)"]
    D["Activity Descriptor\n(activity-descriptor.js)"]
    SH["Universal Stage Shell\n(stage-shell.js)"]
    RM["6x4 Renderer Registry\n(instrument-renderers.js)"]
  end

  subgraph Engines["Existing Engines (Reused Unchanged)"]
    E1["Guided/Skill Drill Engine\n(launchInteractiveDrill / saveDrillScore)"]
    E2["Song Practice Engine\n(selectSongById / finishListenSession)"]
    E3["M3 Assessment Runtime\n(QCoach.assessmentRuntime)"]
    E4["M4 Plan & M5 Achievements\n(personalised-practice / achievement-*)"]
  end

  L -->|"Play / Resume"| R
  S -->|"Song Reference (song.id)"| R
  A -->|"Assessment Request"| R
  R -->|"Validate against syllabus/songs"| D
  D -->|"Validated Descriptor"| SH
  SH -->|"Resolve (instrumentId:activityType)"| RM
  SH -->|"Delegate Execution"| E1
  SH -->|"Delegate Execution"| E2
  SH -->|"Delegate Execution"| E3
  E1 -->|"Engine Completion Signal"| SH
  E2 -->|"Engine Completion Signal"| SH
  E3 -->|"Engine Completion Signal"| SH
  E1 -.-> E4
  SH -->|"Done -> Return to Learn"| L
```

## 2. Activity Descriptor & Registry Validation Flow

```mermaid
flowchart TD
  REQ["Launch Request\n(activityType, instrumentId, sourceRef, context)"] --> VAL1{"Schema & Canonical Check\n(6 instruments, 4 families,\nnon-empty sourceRef)"}
  VAL1 -- "Invalid" --> ERR["Reject Safely\n(SHELL_STATES.ERROR + Back to Learn)"]
  VAL1 -- "Valid" --> SRC{"Authoritative Source Match\n(syllabus / Songbook / M3 placement\n& instrument consistency)"}
  SRC -- "Missing or Instrument Mismatch" --> ERR
  SRC -- "Matched" --> REND{"6x4 Renderer Lookup\n(instrumentId:activityType)"}
  REND -- "Unregistered" --> ERR
  REND -- "Matched Adapter" --> OK["Frozen ActivityDescriptor +\nInstrument Renderer Adapter"]
```

## 3. Stage Shell Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> ACTIVE: play(validRequest)
  IDLE --> ERROR: play(invalidRequest)
  ACTIVE --> ACTIVE: next(validNextDescriptor)\n[does NOT complete previous]
  ACTIVE --> END_OF_SEQUENCE: next(noNext / prerequisite_locked)
  ACTIVE --> INTERRUPTED: interrupt(back / tab / pagehide)\n[saves scoped resume, never completes]
  INTERRUPTED --> ACTIVE: resume(account + instrument)\n[restores snapshot, no duplicate awards]
  ACTIVE --> COMPLETION_READY: notifyEngineCompleted(validSignal)
  COMPLETION_READY --> COMPLETED: complete()\n[idempotent once, clears resume, -> Learn]
  COMPLETED --> IDLE: returnToLearn()
  END_OF_SEQUENCE --> IDLE: returnToLearn()
  ERROR --> IDLE: returnToLearn()
```

## 4. Shell vs. Renderer Responsibility Boundary

| Layer | Owns | Explicitly Does NOT Own |
|---|---|---|
| **Universal Stage Shell (`stage-shell.js`)** | Layout framing, activity/instrument badges, status pill, `Play`/`Done`/`Next`/`Interrupt`/`Resume` lifecycle, idempotency guard, single-stream mic coordination, error & end-of-sequence fallback, accessibility landmarks & `aria-live`. | Curriculum order/prerequisites, drill scoring, M3 assessment scoring/trust, M4 adaptive scheduling, M5 achievement awards, Songbook database, M5.5.1 R1.1 appearance/auth sync. |
| **Instrument Renderers (`instrument-renderers.js`)** | Instrument-specific surface profile (`surfaceType`, `notationModel`, `tuningSummary`, `actionVerb`, visible/hidden controls, sight-reading clef, pitch bounds), DOM dataset mounting/unmounting. | Cross-instrument fallback substitution, persistence, completion awarding, or account state. |
| **Existing Engines (`src/core/*`, `src/instruments/*`, `index.html`)** | Syllabus progression, real-time audio/pitch detection, drill & song scorecards, M3 competency trust, M4 10-minute plans, M5 achievements, Songbook search/storage, Tuner utility, R1.1 theme sync. | Duplicated Stage routing or ad-hoc per-activity shell bars. |
