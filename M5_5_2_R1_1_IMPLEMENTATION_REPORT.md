# QCoach Studio — M5.5.2 R1.1 Implementation Report

**Working Candidate Source:** `QCoach_Studio_v7.5.5_M5.5.2_R1_Universal_Stage_Architecture.zip`  
**Working Candidate SHA-256:** `9e89a55d4b73a9a812f5d17338bc954e93fe95460d55fe46fcfff0d1eb9b4fe8`  
**Accepted Immutable Baseline:** `QCoach_Studio_v7.5.5_M5.5.1_R1_1_Design_System_Foundation.zip`  
**Accepted Baseline SHA-256:** `236d012ab9f8b5ef42d5949427f734f8ea52f336ec866d33f2f399ae1127fb63`  
**Historical R1 Kit SHA-256 Verified:** `d565aa60c919961eabadb05e90c828d7c69df1ecfc62587dd40bb742e22de2e5`

## Executive Summary

M5.5.2 R1.1 resolves the two residual lifecycle defects identified in the independent R1 architect review without widening scope, altering UX/navigation, modifying Supabase/schema/auth/progress/theme foundations, or adding dependencies:

1. **R1.1-01 — Stage Lifecycle-Owned Microphone Release:** Microphone stream ownership is now explicitly bound to the active Stage owner and `sessionToken`, released deterministically on every Stage lifecycle boundary (`play()` replacement/error, `interrupt()`, `complete()`, `returnToLearn()`, and explicit stop), and cleaned up completely on post-acquisition `AudioContext` / audio-node setup failures.
2. **R1.1-02 — Immutable Engine-Session Origin Identity:** The drill/song playback engine captures an immutable frozen `{ activityId, sourceRef, instrumentId, activityType, sessionToken }` snapshot at engine start and propagates it by closure through `startPlayback()`, `beginImmediatePlayback()`, `tickLoop()`, `advanceOneSubdivision()`, and `showListenPassSummaryIfReady()` into `openCoachDiagnosisCard()`. Mutable global state (`state._qcActiveOriginSession` and `activeRunOriginSession`) is never read at completion time, and missing/malformed origin identity fails closed.
3. **R1.1-03 & R1.1-04 — Real-Path Integration Tests & Reconciled Inventory:** Added `tests/m5_5_2_r1_1_lifecycle_and_origin_identity.test.js` (12 real-path integration tests) and generated a programmatically verified change inventory with exact reconciled totals.

## R1.1-01 Architecture & Code Changes (Microphone Lifecycle)

### Design Choice: Narrow Lifecycle Cleanup Hook + Session-Bound Coordinator
To keep `src/stage/stage-shell.js` decoupled from `index.html`'s Web Audio `listenEngine` internals while guaranteeing deterministic release at Stage lifecycle boundaries, `stage-shell.js` owns the microphone stream/session state and exposes `registerMicCleanup(fn)`. `src/stage/stage-dom-adapter.js` registers a single cleanup hook that tears down `listenEngine` (`stopChordListener(true, { fromShellRelease: true })`) whenever Stage releases microphone ownership.

### Specific Changes
- **`src/stage/stage-shell.js`**:
  - Added `micOwnerSessionToken` to `shellState` and exposed `micOwner`, `micOwnerSessionToken`, and `micRequestSeq` in `getState()`.
  - Added `registerMicCleanup(fn)`, `isSessionInvalidatedForMic(sessionToken)`, and synchronous idempotent `releaseActiveMicStream(reason, opts)` with a re-entrancy guard (`releasingMic`) so tracks are stopped at most once and cleanup hooks never recurse.
  - Hardened `coordinateMicStream('acquire', opts)` to reject stale `sessionToken` owners (`STALE_MIC_OWNER`), reuse live streams only when both `owner` and `micOwnerSessionToken` match a still-valid session, release any prior differing owner before acquiring, and immediately stop tracks if `getUserMedia()` resolves after `micRequestSeq` advanced or the session was replaced/interrupted/completed/errored (`STALE_MIC_ACQUISITION`).
  - Wired `releaseActiveMicStream(...)` directly into `play()` (both replacement and error paths), `interrupt()`, `complete()`, and `returnToLearn()`.
- **`src/stage/stage-dom-adapter.js`**:
  - Registered the Stage microphone cleanup hook on `shell` during `initStageDomAdapter()` so `listenEngine` (`rafId`, `source`, `ctx`, `analyser`, `stream`, `state.listenEnabled`) is torn down deterministically on any Stage lifecycle release.
  - Reordered `launchInteractiveDrill` and `selectSongById` wrappers so `shell.play(..., { skipTabSwitch: true, launchEngine: null })` executes before the underlying engine starts — releasing any prior activity's mic and establishing the new `sessionToken` before the new engine acquires mic or captures origin identity.
  - Removed the redundant manual `stopChordListener(true)` call from `btnStageShellBack` because `shell.interrupt()` now owns microphone release across all interrupt paths (`btnStageShellBack`, `pagehide`, `visibilitychange`, programmatic `interrupt()`).
- **`index.html`**:
  - Hardened `startChordListener()` (preserving its exact zero-arg signature for backward compatibility with existing tests while reading optional `arguments[0]`) to:
    - Verify live tracks and active Stage mic ownership before skipping acquisition.
    - Guard against Stage lifecycle release occurring while `await ctx.resume()` is pending.
    - Release acquired stream ownership (`coordinateMicStream('release', { reason: 'audio_setup_failed', skipCleanupHooks: true })`), disconnect partial `source` nodes, close partial `AudioContext` instances, cancel any `rafId`, and reset `listenEngine` / `state.listenEnabled` in `catch (err)` on any post-acquisition setup failure.
  - Updated `stopChordListener(silent = false, opts = {})` to support `{ fromShellRelease: true }`, disconnect `listenEngine.source`, close `listenEngine.ctx`, and avoid double-stopping tracks.

## R1.1-02 Architecture & Code Changes (Immutable Origin Identity)

### Specific Changes
- **`index.html`**:
  - Added `captureImmutableEngineOrigin(explicitOrigin = null)` which returns a deeply immutable `Object.freeze({ activityId, sourceRef, instrumentId, activityType, sessionToken })` snapshot captured at engine start (or `null` if absent/incomplete).
  - Updated `startPlayback(skipCountdown = false, explicitOrigin = null)` to capture `playbackOriginSession` at start and close over it through both the countdown `setInterval` callback and immediate playback.
  - Updated `beginImmediatePlayback(fromYouTubePlayer = false, explicitOrigin = null)` to capture `playbackOriginSession` at engine start and close over it inside `tickLoop()`, passing it into `advanceOneSubdivision(playbackOriginSession)` and the YouTube end-of-pass `showListenPassSummaryIfReady(playbackOriginSession)` call.
  - Updated `advanceOneSubdivision(originSession = null)` to pass `originSession` into `showListenPassSummaryIfReady(originSession)`.
  - Updated `showListenPassSummaryIfReady(originSession = null)` to remove `state._qcActiveOriginSession || null` completely and pass `originSession || null` directly to `openCoachDiagnosisCard(...)`.
- **`src/stage/stage-dom-adapter.js`**:
  - Removed the fallback to mutable `activeRunOriginSession` in the `openCoachDiagnosisCard` wrapper so missing or malformed `explicitOriginSession` fails closed for Stage completion rather than substituting the currently active session.
  - Hardened `applyPlacementResult` wrapper so an explicitly passed `null`/malformed `explicitOriginSession` argument fails closed instead of falling back to `placementOriginSession`.
- **`src/core/config.js`**:
  - Updated `stageRevision` from `'R1'` to `'R1.1'` while preserving all other version and cache identifiers.

## Preserved Invariants & Governance Compliance

- **Zero scope expansion:** No new features, UX changes, navigation changes, or learning-engine rewrites.
- **M5.5.1 R1.1 foundation intact:** `QCoach.appearance`, head theme bootstrap, auth/preference sync, and all 14/14 M5.5.1 R1 regression tests pass untouched.
- **Existing M5.5.2 & R1 behaviour intact:** Placement assessment, daily-plan sequencing, and six-instrument × four-family renderer coverage (`M5_5_2_RENDERER_COVERAGE_MATRIX.md`) remain unchanged and passing.
- **No external/production actions:** Zero GitHub actions, zero remote repository changes, zero deployments, zero Supabase/schema changes, and zero new external or paid dependencies.
- **Deviations from kit:** None.
