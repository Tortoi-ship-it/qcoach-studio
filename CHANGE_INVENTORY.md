# QCoach Studio — M3.3C.1-R1 Change Inventory

**Verified Starting Baseline HEAD:** `ceb706bff70436636abb90575ce77bc4df7d8dda`  
**Total Cumulative Changed/Added Files:** **24** (`20` modified, `4` added, `0` deleted)

## M3.3C.1-R1 Delta (3 files modified on top of C.1 overlay)
| Path | Reason |
|---|---|
| `src/core/assessment-contracts.js` | Added `REQUESTED_TASK_TYPE_COMPATIBILITY`, `isCandidateCompatibleWithRequestedTaskType`, `REQUESTED_TASK_TYPE_MISMATCH`, `DIFFICULTY_METADATA_MISSING`, `DIFFICULTY_METADATA_INVALID`; enforced R1 before anchor locking and R2 fail-closed candidate difficulty in `resolveAdaptivePoolPolicy` (`m3.3c.1-r1-v4`). |
| `tests/m3_3c_1_pool_equivalence.test.js` | Preserved `C31-01`–`C31-14` (aligning `C31-02` & `C31-04` to test anchor-level mismatches cleanly under R1) and added 4 test groups covering `R1-01`–`R1-14`. |
| `tests/m3_3c_consolidated_closure.test.js` | Aligned `ukeFoundationChords` (`drill-ch-c`/`drill-ch-am`, both `chord_and_rhythm`) request from `'chord_progression'` to `'chord_and_rhythm'` per R1-02. |

## Inherited Cumulative M3.3A + M3.3B + M3.3C + C.1 Files (21 unchanged in R1, included in `source_changes/`)
- `docs/M3_MASTERY_RETENTION_STATE_REPORT.md`
- `index.html`
- `packs/catholic_and_hymns.json`, `packs/christmas_and_worship.json`, `packs/community_catalog.json`, `packs/hindi_gospel.json`, `packs/marathi_gospel.json`, `packs/sword_of_the_spirit.json`
- `packs/syllabus.json`, `packs/syllabus_bass.json`, `packs/syllabus_guitar.json`, `packs/syllabus_harmonica.json`, `packs/syllabus_harmonium.json`, `packs/syllabus_piano.json`
- `src/core/assessment-engine.js`, `src/core/assessment-store.js`
- `tests/m3_2_1_1_progression_repetition_duration.test.js`, `tests/m3_2_1_2_chord_classification_integration.test.js`, `tests/m3_3a_core_integrity.test.js`, `tests/m3_3b_six_instrument_parity_and_taxonomy.test.js`, `tests/m4_personalised_practice_core.test.js`
