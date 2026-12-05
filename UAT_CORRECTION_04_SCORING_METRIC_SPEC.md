# QCoach Studio — Coach Assessment Scoring Metric Specification (Workstream C1)
**Date:** 4 December 2026  
**Implementation:** `window.QCoachAssessmentScoring.computeSessionScores` in `index.html`

## 1. Root-Cause Audit of Prior Baseline Defects
In the Correction 03 baseline (`showListenPassSummaryIfReady`):
1. **Inflated Precision (`100%` on sparse detection):** `chordPct = Math.round((hits / vals.length) * 100)` divided only by `vals.length` (bars that happened to emit a detection) rather than all eligible non-rest bars in the pass. A learner with 1 detected hit out of 8 bars received `100%` precision.
2. **Fabricated Fluency (`100%` fallback):** When `transTotal === 0` (fewer than 2 consecutive recorded bars), `fluencyPct` silently fell back to `chordPct`, yielding `100%` fluency with zero transition evidence.
3. **Fabricated Timing fallback:** When `listenEngine.onsetCount === 0`, `rhythmPct` silently copied `chordPct`.

## 2. Canonical Metric Definitions
- **Minimum Evidence Thresholds:** `MIN_PRECISION_SAMPLES = 2`, `MIN_TIMING_SAMPLES = 2`, `MIN_FLUENCY_TRANSITIONS = 2`, `MIN_CONFIDENCE = 0.45`.
- **Precision (`precision`):**
  - *Measures:* Chord/pitch-class recognition correctness over eligible non-rest bars.
  - *Formula:* `round((hits / eligibleBarCount) * 100)`, where `eligibleBarCount = max(recordedNonRestBars, sectionNonRestBars)`.
  - *Insufficient evidence:* If `recordedNonRestBars < 2`, `eligibleBarCount < 2`, or `avgConfidence < 0.45`, returns `{ value: null, display: '—', insufficientEvidence: true }`.
  - *100% guard:* Cannot equal `100` if `hits < eligibleBarCount`, `explicitMisses > 0`, or `lowConfidenceCount > 0`.
- **Timing (`timing`):**
  - *Measures:* On-beat onset accuracy within the active unit's tolerance window (default `±185 ms` against the canonical playback tempo clock).
  - *Formula:* `round((onBeatCount / max(observedOnsets, expectedBeatCount)) * 100)` so both missed beats and extra/early/late onsets reduce the score honestly.
  - *Insufficient evidence:* If `observedOnsets < 2` or `avgConfidence < 0.45`, returns `null / '—'` (never falls back to Precision).
- **Fluency (`fluency`):**
  - *Measures:* Continuity across consecutive non-rest bar-to-bar transitions (`bar[i-1] === 'hit' && bar[i] === 'hit'` with `curIdx === prevIdx + 1`, penalizing gaps/interruptions).
  - *Formula:* `round((cleanTransitions / max(1, eligibleBarCount - 1)) * 100)`.
  - *Insufficient evidence:* If `eligibleTransitions < 2` or `recordedNonRestBars < 2` or `avgConfidence < 0.45`, returns `null / '—'` (never falls back to Precision).
- **Honest Pipeline Boundaries (Rests, Syncopation, Dynamics, Latency):**
  - Intentional rest bars (`restBarIndices` / `bar.isRest`) are excluded from eligible denominators.
  - The browser Web Audio RMS/chroma pipeline does **not** reliably measure nuanced expressive dynamics/weighting or micro-sub-millisecond latency; QCoach does not claim to score dynamics or sub-frame latency.

## 3. Before / After Examples (Verified in `tests/uat_correction_04.test.js`)
| Scenario | Before (Baseline) | After (UAT C04 Evidence-Safe) |
|---|---|---|
| 1 bar hit out of 8 eligible bars (`onsetCount=1`) | Precision `100%`, Timing `100%`, Fluency `100%` | Precision `—`, Timing `—`, Fluency `—` (`insufficientEvidence: true`) |
| 2 hits out of 4 eligible bars, 2/4 on-beat | Precision `100%`, Timing `50%`, Fluency `100%` | Precision `50%` (`2/4`), Timing `50%` (`2/4`), Fluency `33%` (`1/3`) |
| Noisy low-confidence pass (`avgConfidence=0.30`) | Precision `100%`, Timing `100%`, Fluency `100%` | Precision `—`, Timing `—`, Fluency `—` (`insufficientEvidence: true`) |
| 4/4 verified hits + 1 intentional rest excluded | Precision `100%`, Timing `100%`, Fluency `100%` | Precision `100%` (`4/4`), Timing `100%` (`4/4`), Fluency `100%` (`3/3`) |
| Extra onsets (6 observed vs 4 expected, 4 on-beat) | Timing `67%` (unbounded if expected > observed) | Timing `67%` (`4/6`, denominator = `max(6,4)`) |
