# QCoach Studio — M5.5.2 R1 Change Inventory

**Working Starting Archive:** `QCoach_Studio_v7.5.5_M5.5.2_Universal_Stage_Architecture.zip` (`be5affc09c7bc2372435c5169fbafe25ccb25df0beb589e030a36731d968c6b0`)  
**Accepted Immutable Foundation:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip` (`236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`)

## Summary vs. M5.5.2 Candidate

- **Added files:** `8` (`1` integration test suite + `7` R1 governance reports/logs)
- **Modified files:** `6` (`5` source files + `CHECKSUMS_SHA256.txt`)
- **Deleted files:** `0`
- **Supabase / schema / RLS / Edge Function changes:** `0`
- **External / paid dependencies added:** `0`

## Added Files (R1)

| Path | Reason |
|---|---|
| `tests/m5_5_2_r1_integration_rectification.test.js` | Real adapter and callback integration test suite exercising `stage-dom-adapter.js` and real `index.html` placement, chord-listener, daily-plan, and diagnosis paths (R1-01..R1-05). |
| `M5_5_2_R1_IMPLEMENTATION_REPORT.md` | Summary of all five R1 rectifications and preserved invariants. |
| `M5_5_2_R1_CHANGE_INVENTORY.md` | File-by-file change inventory against the M5.5.2 candidate and R1.1 baseline. |
| `M5_5_2_R1_ACCEPTANCE_TRACEABILITY.md` | Complete mapping of `R1-01a` through `BASE-05` to code, tests, and evidence. |
| `M5_5_2_R1_QA_AND_TEST_REPORT.md` | Environment versions, exact validation commands, exit codes, and test counts. |
| `M5_5_2_R1_RAW_TEST_LOG.txt` | Full raw stdout/stderr log of all 6 validation commands. |
| `M5_5_2_R1_KNOWN_LIMITATIONS.md` | Honest disclosure of deferred browser/device/mic/UAT checks and assumptions. |
| `M5_5_2_R1_RELEASE_MANIFEST.md` | Complete R1 provenance, hashes, cache key, and verification commands. |

## Modified Files (R1)

| Path | Reason |
|---|---|
| `src/stage/activity-descriptor.js` | Added stable `planId` field to `launchContext` and `sequenceContext` so daily-plan launches carry explicit plan identity (R1-03). |
| `src/stage/activity-registry.js` | Enforced strict `planId`, `instrumentId`, and `planBlockKey` validation plus prerequisite checks in `resolveNextActivity()` for daily plans, with safe `plan_unavailable_or_stale` fallback (R1-03). |
| `src/stage/stage-shell.js` | Hardened `coordinateMicStream()` with monotonic `micRequestSeq`, in-flight coalescing, single-owner track stopping, denial recovery, and stale late-resolution release (R1-02); added `captureOriginSession()`, `createOriginBoundCompletionCallback()`, strict `sessionToken` checking, and `requireOriginBinding` enforcement in `notifyEngineCompleted()` (R1-04). |
| `src/stage/stage-dom-adapter.js` | Wired real placement completion/cancellation (`openPlacementCheckModal`, `closePlacementCheckModal`, `applyPlacementResult`) (R1-01), added `launchDailyPlanBlock()` and authoritative `dailyPlan`/`dailyPlanDoneMap` in `getStageSources()` (R1-03), enabled `requireOriginBinding: true` with captured origin session on all callbacks (R1-04), and fixed async re-entrancy in `selectSongById` wrapper. |
| `index.html` | Connected real `startChordListener()` / `stopChordListener()` to `QCoach.stageShell.coordinateMicStream()` (R1-02), routed `renderWeeklyPracticePlan` block clicks through `QCoach.stageDomAdapter.launchDailyPlanBlock()` (R1-03), and passed `state._qcActiveOriginSession` to `openCoachDiagnosisCard()` (R1-04). Zero changes to `QCoach.appearance`, R1.1 theme bootstrap, or M3/M4/M5 engines. |
| `src/core/config.js` | Added `stageRevision: 'R1'` while preserving `version: '7.5.5-m5'`, `designSystemMilestone: 'M5.5.1'`, `stageMilestone: 'M5.5.2'`, `stageArchitectureVersion: '7.5.5-m5.5.2'`, and `serviceWorkerCacheName: 'qcoach-studio-v7-5-5-m5-5-2'`. |
| `CHECKSUMS_SHA256.txt` | Regenerated SHA-256 checksums covering every delivered file except itself. |

## Inherited Baseline Preservation (vs. M5.5.1 R1.1)

- `src/core/ui-components.js` (`QCoach.appearance`), `src/core/supabase-auth.js`, `src/core/onboarding.js`, `src/core/assessment-*`, `src/core/personalised-practice.js`, `src/core/achievement-*`, `packs/*`, and `supabase/*` remain **100% untouched** relative to the accepted M5.5.1 R1.1 baseline.
