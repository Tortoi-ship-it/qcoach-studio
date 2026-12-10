# M3.5K-PROFILES (R5.1) — Test & Validation Report

**Date:** 9 December 2026  
**Scope:** Documentation-only consistency correction to R5 (`QCoach_M3_5K_PROFILES_R5_2026-12-09.zip`). All checks below were freshly executed on the R5.1 staged tree and output ZIP.

## Freshly Executed R5.1 Checks & Actual Results

1. **Exact Inventory & Byte-for-Byte Preservation Check:**
   - Command: Python check verifying all 27 return files (`26` R5 baseline files + `R5_1_CHANGELOG.md`) + `1` handoff README (`28` total), and verifying SHA-256 byte-for-byte equality of the 21 untouched R5 baseline files against `01_SOURCE_OF_TRUTH/QCoach_M3_5K_PROFILES_R5_2026-12-09.zip`.
   - Result: **PASS** (`28/28` files present; `21/21` untouched baseline files byte-for-byte identical).
2. **Decision-Text Consistency Scan (`DEC-PROF-09` & `DEC-PROF-10`):**
   - Command: Python regex scan across all 28 R5.1 files checking for stale phrasing (`"After PO selection"`, `"Pending PO selection"`, `"Explicit PO selection"`, `"until PO decides"`, `"without PO approval"`) and verifying `TR-03` & `TR-04` both retain `Implementation authorised? NO`.
   - Result: **PASS** (`0` stale contradictions remaining; `DEC-PROF-09` Option A and `DEC-PROF-10` Option B consistently described as approved/resolved; `TR-01..TR-05` all retain `Implementation authorised? NO`).
3. **CSV Parse, Row-Width & Primary-Key Uniqueness Check:**
   - Command: Python UTF-8 `csv.reader` width check and `csv.DictReader` primary-key uniqueness check across all 11 CSV files.
   - Result: **PASS** (`11/11` CSVs valid, `0` malformed row widths, `0` duplicate primary keys).
4. **105-ID Preservation & Key Counts Check:**
   - Command: Python assertions on `PROFILE_COMPETENCY_CROSSWALK.csv`, `48_CELL_LEVEL_PROFILE_MATRIX.csv`, `PROFILE_MODALITY_EXCEPTION_REGISTER.csv`, `PROFILE_GAP_REGISTER.csv`, `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv`, `PROFILE_ACCEPTANCE_REGISTER.csv`, `PROFILE_DECISION_REGISTER.csv`, and `M3_5K_CLOSURE_READINESS_REPORT.md`.
   - Result: **PASS** (`105` unique competency IDs = `41` common + `64` instrument-specific; `Ready = 0`; `105/105` `PO_decision_* = PENDING`; `48` cells; `16` modality exceptions; `23` gaps = `17` canonical + `6` profile; `12` Harmonica disposition rows; `10/10` PO decisions approved; Piano/Harmonium Accepted, Ukulele/Guitar/Bass Accepted with Conditions, Harmonica Deferred; `CONDITIONAL CLOSE` preserved).
5. **`CHANGED_FILES.csv` Non-Modification Check:**
   - Command: Python verification that `CHANGED_FILES.csv` contains only the 7 actual R5.1 changed/added files and every row has `changes_runtime == 'no'`.
   - Result: **PASS** (`7/7` entries, all `changes_runtime = no`).
6. **SHA-256 Checksum Verification:**
   - Convention: `SHA256SUMS.txt` covers every file in `developer/returns/M3.5/M3.5K-PROFILES/R5.1/` except `SHA256SUMS.txt` itself (`26` files).
   - Command: `sha256sum -c SHA256SUMS.txt` (executed inside `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`)
   - Result: **PASS** (`26/26` `OK`).
7. **ZIP CRC Integrity Test:**
   - Command: `python3 -m zipfile -t QCoach_M3_5K_PROFILES_R5_1_2026-12-09.zip`
   - Result: **PASS** (`28/28` entries, `testzip() is None`).

## Skipped Tests
- **Runtime Application / DSP / Syllabus Tests (`npm test`):** **SKIPPED** — zero runtime, syllabus JSON, schema, migration, DSP, or assessment-contract files were modified.
- **T0 Physical-Device Calibration Execution:** **SKIPPED** — out of scope; `GAP-M35G-001` remains open pending separate Gate G1 execution.
