# QCoach Studio — M3.2.1.2 Implementation Report (`v7.3.2.2-m3.2.1.2`)

## 1. Release Identification & Verified Baseline
- **Working Source Archive:** `qcoach_studio_v7_3_2_1_1_m3_2_1_1.zip` (990,637 bytes)
- **Verified Baseline SHA-256:** `12ef5a9f2b85bc677017ec0a46173018c58cdbd19bb1680a5eec757b1c95b3bd` (exact match verified before extraction and edits)
- **Baseline Release:** `7.3.2.1-m3.2.1.1` (`M3.2.1.1`)
- **Target Corrective Release:** `7.3.2.2-m3.2.1.2` (`M3.2.1.2`)
- **Milestone Type:** Narrowly scoped corrective live chord-classification & progression integration release

## 2. Root-Cause Findings Resolved
1. **Missing task/instrument candidate propagation:** `normalizeDrillToTaskSpec()` did not populate `candidateChords`, so `assessment-runtime.js` called `assessInstrumentAttempt()` → `matchChordFromChroma()` with `candidateChords === undefined`, falling back to a 14-chord list (`C, G, Am, F, D, Em, Dm, A, E, G7, C7, D7, Bm, Bb`) that omitted real syllabus chords `E7`, `A7`, `Cmaj7`, `Fmaj7`, `G6`, `Am7`, and `Dm7`.
2. **Missing `'6'` template & silent quality coercion:** `CHORD_INTERVALS` lacked `'6'` (`G6`), and `parseChordPitchClasses()` silently coerced unknown chord qualities to major or minor (`qualRaw.startsWith('m') ? m : ''`) rather than rejecting unsupported chord symbols.
3. **Progression window scoring against opening chord only:** `assessInstrumentAttempt()` assigned `metrics.chordScore = Math.round(chordRes.targetScore * 100)` even during `chord_progression` windows where `task.expectedChord` was only `chords[0]` (e.g. `'G7'`), distorting per-window chord match scores on subsequent chords like `'E7'` in `drill-ch-g7`.
4. **Ambiguity suppression on ties & target-only bias:** `matchChordFromChroma()` suppressed ambiguity whenever `best.chord === targetChord` (even when `margin === 0` for pitch-class-identical chords like `Am7` vs `C6`) and did not reject target-only (`< 2` candidates) lists.

## 3. Changes Implemented

### 3.1 Instrument-Specific Candidate Vocabulary Contract (`src/core/assessment-contracts.js`)
- Added `SUPPORTED_CHORD_QUALITIES`, `INSTRUMENT_CHORD_VOCABULARIES`, `canonicalizeChordSymbol()`, and `buildCandidateChordVocabulary()`.
- **Ukulele, Guitar, Piano, Harmonium:** Full 21-chord polyphonic vocabulary covering all 19 verified syllabus chords (`A, A7, Am, Am7, Bb, Bm, C, Cmaj7, D, D7, Dm, Dm7, E7, Em, F, Fmaj7, G, G6, G7`) plus `E` and `C7` distractors.
- **Harmonica:** Strictly bounded native C-diatonic blow/draw chord vocabulary (`['C', 'G', 'G7', 'Dm', 'F', 'Am', 'Em']`) for explicitly supported chord drills only; monophonic drills emit `candidateChords: []`. Harmonica chord drills containing unsupported chords (e.g., `E7` in `drill-ch-g7`) flag `unsupportedChords: ['E7']`, `candidateCoverageComplete: false`, and `qualifiesForMastery: false` (formative/unassessable).
- **Bass:** `INSTRUMENT_CHORD_VOCABULARIES.bass = []` — never enters generic polyphonic chord classification.
- `normalizeDrillToTaskSpec()` binds `candidateChords`, `candidateVocabulary` (tagged with `taskId` and `instrumentId`), `unsupportedChords`, and `candidateCoverageComplete` directly to the active task spec.

### 3.2 Strict Chord Parser, Non-Biased Classifier & Ambiguity Separation (`src/core/assessment-audio.js`)
- Added `'6': [0, 4, 7, 9]` and `'m6': [0, 3, 7, 9]` to `CHORD_INTERVALS`.
- Removed silent fallback coercion in `parseChordPitchClasses()`; unknown/unsupported chord symbols (and slash chords) return `null` instead of simplifying.
- Updated `matchChordFromChroma()` to:
  - reject target-only / `< 2` explicit candidate lists (`insufficientCandidates: true`, `ambiguous: true`, `detectedChord: null`);
  - reject unsupported `targetChord` symbols (`unsupportedChord: true`);
  - report ambiguity whenever `activeBins >= 6` OR `(best.score > 0.3 && margin < 0.04)` regardless of whether `best.chord === targetChord`;
  - return distinct `detectedChord`, `runnerUpChord`, `bestScore`, `targetScore`, `targetMatched`, `margin`, `ambiguous`, and `candidateCount`.
- Updated `assessInstrumentAttempt()` to propagate `task.candidateChords` (or build instrument-specific candidates via `buildCandidateChordVocabulary`), expose distinct `bestChordScore`, `targetChordScore`, `chordMargin`, `chordAmbiguous`, `candidateCount`, and `candidateTaskId`, and return `unassessable` whenever `unsupportedChords` or `insufficientCandidates` occurs.

### 3.3 Active-Task Candidate Binding & Stale-Window Guard (`src/core/assessment-runtime.js`)
- Bound `taskId`, `instrumentId`, and `candidateCount` to each scalar `summaryRecord` in `feedLivePcmFrame()`.
- Added explicit `unsupportedChords` / `candidateCoverageComplete === false` formative fallback and active `taskId` + `instrumentId` window filtering in `aggregateWindowSummaries()` so stale windows or candidates from another drill/instrument/account can never contaminate progression evaluation.

### 3.4 Release & Service Worker Alignment (`src/core/config.js`, `sw.js`, `README.md`)
- Bumped `APP_META` to `7.3.2.2-m3.2.1.2` (`M3.2.1.2`, `previousWorkingReleaseId: '7.3.2.1-m3.2.1.1'`).
- Bumped `sw.js` `CACHE_NAME` to `'qcoach-studio-v7-3-2-2-m3-2-1-2'`.
