# QCoach Studio — M3.3C.1-R1 Acceptance Traceability Matrix (R1-01..R1-14)

**Baseline HEAD:** `ceb706bff70436636abb90575ce77bc4df7d8dda`  
**Execution Timestamp:** `2026-12-08T14:51:30Z`

| ID | Scenario | Source Evidence | Test Evidence | Status |
|---|---|---|---|---|
| **R1-01** | Request `chord_progression`, provide eligible `melody_sequence` → `requested_task_type_mismatch`, cannot anchor | `src/core/assessment-contracts.js` (`isCandidateCompatibleWithRequestedTaskType`, `resolveAdaptivePoolPolicy`) | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-01/R1-02/R1-03`) | **PASS** |
| **R1-02** | Request `chord_progression`, provide eligible `chord_and_rhythm` → `requested_task_type_mismatch` | `REQUESTED_TASK_TYPE_COMPATIBILITY.chord_progression = ['chord_progression']` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-01/R1-02/R1-03`) | **PASS** |
| **R1-03** | Request `melody_sequence`, provide chord candidate → `requested_task_type_mismatch` | `REQUESTED_TASK_TYPE_COMPATIBILITY.melody_sequence = ['melody_sequence']` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-01/R1-02/R1-03`) | **PASS** |
| **R1-04** | Mixed compatible/incompatible candidates in original order → only compatible accepted | Pre-anchor R1 check in `resolveAdaptivePoolPolicy` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-04/R1-05/R1-06`) | **PASS** |
| **R1-05** | Same mixed candidates reversed → same accepted membership & anchor (no hijack) | Pre-anchor R1 check before anchor locking | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-04/R1-05/R1-06`) | **PASS** |
| **R1-06** | Explicit caller anchor with incompatible candidate still rejected before anchor match | Step 3b runs unconditionally before Step 4 anchor checks | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-04/R1-05/R1-06`) | **PASS** |
| **R1-07** | Candidate missing `difficultyBand`/`unit`/`level` → `difficulty_metadata_missing` | Step 2 in `resolveAdaptivePoolPolicy` (no fallback to `diffBand`) | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-07..R1-10`) | **PASS** |
| **R1-08** | Candidate with invalid/unmappable difficulty → `difficulty_metadata_invalid` | Step 2 `if (!itemBand)` rejection | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-07..R1-10`) | **PASS** |
| **R1-09** | Candidate with authoritative mapped difficulty matching band → accepted | `normalizeDifficultyBand('Rhythm Player') === 'developing'` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-07..R1-10`) | **PASS** |
| **R1-10** | Candidate with authoritative mapped difficulty in different band → `difficulty_band_mismatch` | `normalizeDifficultyBand('Maestro') === 'advanced' !== 'developing'` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-07..R1-10`) | **PASS** |
| **R1-11** | Existing valid equivalent candidate set remains unchanged | `C31-01` & `R1-11/12/13` | `RAW_TEST_LOGS/03_c31_and_r1_targeted.log` | **PASS** |
| **R1-12** | Bass/Harmonica restrictions, inactive song capstones, unrestricted free practice intact | `C31-06..13` & `R1-11/12/13` | `RAW_TEST_LOGS/03_c31_and_r1_targeted.log` | **PASS** |
| **R1-13** | Repeated identical inputs return deep-equal deterministic output & deduplicated `reasonCodes` | `Array.from(new Set(reasonCodes))` | `tests/m3_3c_1_pool_equivalence.test.js` (`R1-11/12/13`) | **PASS** |
| **R1-14** | Full M3.3A/B/C/C.1 + full Node regression green | `RAW_TEST_LOGS/04_m3_all_suites.log`, `05_full_node_suite.log` | **296 / 296 PASS** | **PASS** |
