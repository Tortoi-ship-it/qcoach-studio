# QCoach Studio — M3.2.1.1 Implementation Report (`v7.3.2.1-m3.2.1.1`)

## 1. Release Identification & Verified Baseline
- **Working Source Archive:** `qcoach_studio_v7_3_2_1_m3_2_1.zip` (960,396 bytes)
- **Verified Baseline SHA-256:** `a2cc26df39c315f598c7eb055a2e3c44da4369d807b475b866f85af3b3031bce` (exact match verified prior to extraction and edits)
- **Baseline Release:** `7.3.2-m3.2.1` (`M3.2.1`)
- **Target Corrective Release:** `7.3.2.1-m3.2.1.1` (`M3.2.1.1`)
- **Milestone Type:** Narrow corrective assessment integrity release (zero UI redesign, zero schema/RLS/production side effects)

## 2. Root-Cause Defect Resolved
In `7.3.2-m3.2.1`, `assessChordProgression()` in `src/core/assessment-audio.js` collapsed adjacent identical expected chords before matching:
- `C → C → F → G` was reduced to `C → F → G`, allowing a shortened 3-chord observation to pass a 4-bar repeated-chord progression.
- Real syllabus records such as `drill-ch-dm` (`['Dm', 'Dm', 'Em', 'Em', 'Dm', 'Dm', 'Em', 'Em']`, `bpm: 70`, `meter: '4/4'`, `strumCode: 'bal4'`) were vulnerable to compressed observations (`Dm → Em → Dm → Em`).
- `normalizeDrillToTaskSpec()` in `src/core/assessment-contracts.js` defaulted missing `meter` to `'4/4'` and did not construct an explicit bar/occurrence progression contract with timing provenance.
- `assessment-runtime.js` passed only `isNewSegment: Boolean(w.isNewOnset)` without bounded `startMs`/`endMs`/`durationMs`, `windowId` deduplication, or re-articulation boundary semantics, and capped `windowSummaries` at 64 entries (which could drop early bars on longer 8-bar progressions).

## 3. Architectural Changes Implemented

### 3.1 Normalized Expected Progression Target (`src/core/assessment-contracts.js`)
- Added `PROGRESSION_TIMING_TOLERANCES` explicitly tagged `calibrationStatus: 'provisional_heuristic'` (not empirically calibrated).
- Added `parseMeterMetadata()` and `buildExpectedProgressionTarget()` so `normalizeDrillToTaskSpec()` preserves **every chord occurrence in order**, including adjacent duplicates, with explicit `occurrenceIndex`, `barIndex`, `segmentId`, `chord`, `isRepeatedFromPrevious`, `beats`, and `expectedDurationMs`.
- Removed silent `'4/4'` meter invention from both `buildExpectedBeatGridMs()` and `normalizeDrillToTaskSpec()`. Missing `meter` or `bpm` remains `null`, and `timingProvenance` explicitly records `'drill_metadata'`, `'derived_from_drill_metadata'`, `'derived_from_strum_code'`, `'drill_chords_bar_order'`, or `'unavailable'` per field.
- Real syllabus drills across `packs/syllabus*.json` (all 46 multi-chord drills per instrument, including all 12 adjacent-repeated-chord drills such as `drill-ch-dm`, `drill-st-waltz`, `drill-st-dadra`, `drill-st-keherwa`) derive bar duration strictly from real `bpm`, `meter`, `strumCode`, and optional `splitBar` metadata.
- Duration-dependent progression drills lacking authoritative meter/tempo/duration metadata set `durationMetadataAvailable: false` and `qualifiesForMastery: false` (formative/unassessable).

### 3.2 Bounded Observed-Evidence & Window Deduplication (`src/core/assessment-runtime.js` & `index.html`)
- `feedLivePcmFrame()` now enforces `windowId` deduplication (`active.seenWindowIds`) alongside the non-overlapping frame throttle so repeated analyser frames are never double-counted.
- Each accepted window summary records bounded scalar fields: `windowId`, `startMs`, `endMs`, `windowDurMs`, `durationMs`, scalar `rms`, `isNewOnset`, `rearticulationDetected`, `explicitBarBoundary`, `boundaryType`, `ambiguous`, `clipping`, and `silence` (zero raw PCM persisted).
- Added bounded `progressionWindowSummaries` (capped at 256 lightweight scalar summaries, zero PCM) so 8-bar progressions retain all bars while keeping `windowSummaries` capped at `MAX_INCREMENTAL_WINDOWS` (64).
- Updated the live capture hook in `index.html` to pass `windowId`, inter-onset `durationMs`, `rearticulationDetected: Boolean(isStrumOnset)`, and `boundaryType` to `QCoach.assessmentRuntime.feedLivePcmFrame()`.

### 3.3 Repetition-Preserving, Duration-Aware Evaluator (`src/core/assessment-audio.js`)
- Replaced duplicate-collapsing logic in `assessChordProgression()` with `segmentObservedChordEvents()`, `hasUnrearticulatedSustainedRepeat()`, and strict ordered occurrence matching over `target.occurrences`.
- **Window deduplication:** Duplicate `windowId` entries are ignored and counted in `metrics.duplicateWindowsIgnored`.
- **Defensible repeated-chord segmentation:** Same-chord frames without a genuine re-articulation boundary never split into multiple bars. Intra-bar strum onsets occurring before `sameChordRearticulationRatio * expectedDurationMs` (0.78 for 4/4 & 3/4, 0.85 for 6/8; minimum 350ms) extend the active bar rather than falsely inflating bar counts.
- **Sustained / un-rearticulated repeated-chord fallback:** When a single continuous chord span covers a multi-bar identical run without an observable re-articulation boundary (or when timing timestamps or authoritative duration metadata are absent), the evaluator returns `score: null`, `confidence: 'unassessable'`, `evidenceClass: 'unassessable'`, `musicalOutcome: 'unassessable'`, `passed: false` (formative only; Guided Path remains non-blocking).
- **Strict duration & sequence enforcement:** Shortened segments (`< 0.65 * expectedDurationMs`), overlong segments (`> 1.65 * expectedDurationMs`), missing repeated occurrences, wrong order, extra/unmatched chord segments (`maxExtraUnmatchedEvents: 0`), clipping, ambiguity, and silence all fail Independent mastery regardless of chord-label score.
- **Preserved invariants:** One-chord tasks remain `chord_and_rhythm`; Bass remains excluded from generic polyphonic chord progression evaluation (`bass_not_polyphonic_chord_instrument`); non-repeated progressions retain valid behavior.

### 3.4 Release & PWA Cache Alignment (`src/core/config.js`, `sw.js`, `README.md`)
- Updated `APP_META` to `version: '7.3.2.1-m3.2.1.1'`, `releaseId: '7.3.2.1-m3.2.1.1'`, `previousWorkingReleaseId: '7.3.2-m3.2.1'`, `milestone: 'M3.2.1.1'`.
- Bumped `sw.js` `CACHE_NAME` to `'qcoach-studio-v7-3-2-1-m3-2-1-1'` so modified `src/core/` modules and `index.html` invalidate stale PWA caches cleanly.
