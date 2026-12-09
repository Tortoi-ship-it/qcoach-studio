# QCoach Studio — M3.3C.1-R1 Implementation Report

**Baseline HEAD:** `ceb706bff70436636abb90575ce77bc4df7d8dda`  
**Resolver Policy Version:** `m3.3c.1-r1-v4` (`src/core/assessment-contracts.js`)

## 1. R1 — Requested Task-Type Compatibility Enforced Per Candidate Before Anchor Selection
- Added `REQUESTED_TASK_TYPE_COMPATIBILITY` and pure helper `isCandidateCompatibleWithRequestedTaskType(requestedTaskTypeLower, candidateSpecTaskType)` in `src/core/assessment-contracts.js`.
- **Exact compatibility mapping:**
  - Narrow concrete requests enforce strict target-type matching:
    - `'chord_progression'` → `['chord_progression']` (`chord_and_rhythm` and `melody_sequence` rejected)
    - `'chord_and_rhythm'` → `['chord_and_rhythm']`
    - `'melody_sequence'` → `['melody_sequence']`
    - `'scale'` → `['melody_sequence']` (existing repo alias where scale drills normalize to `melody_sequence`)
    - `'monophonic_note'` → `['monophonic_note']`
  - Broad policy-class requests (`'chord_or_rhythm_competency'`, `'canonical_scale_or_technical'`, `'milestone_capstone'`) admit their documented target types at the requested-type gate, while anchor locking still forbids mixing different target types inside one pool (`target_type_mismatch`).
- **Execution order:** Every candidate is checked against `isCandidateCompatibleWithRequestedTaskType()` **before** anchor locking or anchor matching (even if the caller supplies explicit anchor fields). Incompatible candidates are rejected with `requested_task_type_mismatch` (`EQUIVALENCE_REJECTION_REASONS.REQUESTED_TASK_TYPE_MISMATCH`), eliminating input-order competency hijacking (`R1-04`, `R1-05`, `R1-06`).

## 2. R2 — Missing & Invalid Candidate Difficulty Fail Closed
- Removed the fallback to the caller's requested `diffBand` in `resolveAdaptivePoolPolicy()`.
- Candidate difficulty is derived strictly from authoritative candidate fields (`difficultyBand`, `unit`, `level`):
  - All three absent/empty → rejected with `difficulty_metadata_missing` (`EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_MISSING`).
  - Present but unmappable/invalid → rejected with `difficulty_metadata_invalid` (`EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_INVALID`).
  - Valid but mapped to a different band → rejected with `difficulty_band_mismatch` (`EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_BAND_MISMATCH`).
- Aggregate `reasonCodes` surfaces rejection reasons deterministically and deduplicated (`Array.from(new Set(reasonCodes))`).

## 3. Minimal Test Fixture Alignments (Documented)
- `tests/m3_3c_consolidated_closure.test.js` (2 lines): `ukeFoundationChords` (`drill-ch-c`, `drill-ch-am` — both 1-chord `chord_and_rhythm` drills) updated from `taskType: 'chord_progression'` to `taskType: 'chord_and_rhythm'` to match the tightened R1-02 rule without weakening any assertion.
- `tests/m3_3c_1_pool_equivalence.test.js`: Kept all `C31-01`–`C31-14` assertions intact (`C31-02` uses two `chord_progression` drills with distinct `competencyIntent`; `C31-04` uses broad `chord_or_rhythm_competency` to exercise anchor-level `target_type_mismatch`) and appended 4 new test groups covering `R1-01`–`R1-14`.
