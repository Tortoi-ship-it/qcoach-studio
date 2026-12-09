# M3.3C.1-R1 — Non-Regression Report

## 1. Preserved M3.3A, M3.3B, M3.3C & M3.3C.1 Invariants

All cumulative M3.3A, M3.3B, M3.3C, and M3.3C.1 guarantees remain intact and verified by `node --test tests/m3_*.test.js` (`36/36` PASS) and `node --test tests/*.test.js` (`296/296` PASS):

- **Canonical 8 QCoach Level Labels (`src/core/assessment-contracts.js` `QCOACH_LEVEL_LABELS`):** Preserved verbatim (`Novice`, `Apprentice`, `Rhythm Player`, `Groove Specialist`, `Band Player`, `Worship Leader`, `Worship Arranger`, `Maestro`). No level renaming or taxonomy drift.
- **M3.3A Core Assessment Integrity:** Assessment scoring, progression/duration gating, and retention/state contracts pass (`tests/m3_3a_core_integrity.test.js`, `tests/m3_2_1_1_progression_repetition_duration.test.js`, `tests/m3_2_1_2_chord_classification_integration.test.js`).
- **M3.3B Six-Instrument Parity:** All 6 instruments (Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium), 362 drills across 6 syllabi, and 216 unique songs across 6 packs pass both `tests/m3_3b_six_instrument_parity_and_taxonomy.test.js` and `scripts/validate_and_build_packs.py --packs-dir packs --check` (`0` errors).
- **M3.3C Consolidated Closure:** Consolidated closure checks pass (`tests/m3_3c_consolidated_closure.test.js`). One fixture (`ukeFoundationChords`, whose two candidates `drill-ch-c` and `drill-ch-am` are both 1-chord `chord_and_rhythm` drills) was aligned from requesting `'chord_progression'` to `'chord_and_rhythm'` so it exercises exact requested-task-type compatibility per `R1-02` rather than relying on the pre-R1 defect.
- **M3.3C.1 Pool Equivalence (`C31-01`–`C31-14`):** All 8 original C.1 test groups in `tests/m3_3c_1_pool_equivalence.test.js` remain green alongside the 4 new R1 test groups (`12/12` PASS). Within `C31-02` and `C31-04`, fixtures were aligned to preserve their exact C.1 target assertions (`competency_intent_mismatch` across two `chord_progression` drills in `C31-02`; anchor-level `target_type_mismatch` under broad `chord_or_rhythm_competency` in `C31-04`) now that R1 enforces `requested_task_type_mismatch` prior to anchor locking.
- **Non-Assessment Practice Isolation:** No adaptive pool restrictions were leaked into free practice, Guided Path, or Skill Gym (`tests/m4_personalised_practice_core.test.js` PASS; no `src/instruments/*.js` or practice-mode routing changes).

---

## 2. `mile-7` / `mile-8` Pool Immutability Check

The `mile-7` and `mile-8` pool definitions in `src/instruments/*.js` were hashed before and after applying the M3.3C.1-R1 changes (raw logs in `RAW_TEST_LOGS/01_mile7_mile8_before_hash.txt` and `RAW_TEST_LOGS/09_mile7_mile8_after_hash.txt`):

| Checkpoint | Combined SHA-256 | Status |
| --- | --- | --- |
| Before M3.3C.1-R1 edit | `e3267ce89b3e63e2e9401afe06f4c7ec61ffef1f19634515ebce460886fd185f` | Baseline |
| After M3.3C.1-R1 edit | `e3267ce89b3e63e2e9401afe06f4c7ec61ffef1f19634515ebce460886fd185f` | **Exact Match (Unchanged)** |

---

## 3. Governance & Boundary Compliance

| Boundary | Status |
| --- | --- |
| GitHub commit / push | **Not performed** (working tree changes packaged locally only) |
| Database / Supabase / SQL / RPC / RLS changes | **None** (`0` files touched) |
| Production deployment / activation | **Not performed** |
| Rights clearance / 216-song remapping | **None** (`221/221` artwork check passed, `0` songs remapped) |
| Secrets / syntax hygiene | **Clean** (`scripts/check_syntax_and_secrets.py` exit `0`, `0` syntax errors, `0` secrets) |
| Acceptance authority | **Not claimed** — Architect & Product Owner retain sole acceptance authority |
