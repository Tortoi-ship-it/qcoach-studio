# M3.5K Closure Readiness Report (R5)

- **Milestone:** `M3.5K-PROFILES` (Six-Instrument Profile Specification & Reconciliation)
- **Return Version:** R5
- **Date:** 9 December 2026
- **Architect Closure Recommendation:** **`CONDITIONAL CLOSE`**
- **Governance Notice:** This is an **Architect recommendation only**, NOT Product Owner closure approval. No runtime code, syllabus JSON, schema, migration, DSP constant, or competency `Ready` promotion is authorised by this report.

---

## 1. Five-Layer Status Separation (No Conflation)

| Governance Layer | R5 State | Authority / Evidence |
|---|---|---|
| **1. Profile Definition Acceptance** | **5/6 Accepted** (`PROF-PIANO`, `PROF-HARMONIUM` Accepted; `PROF-UKULELE`, `PROF-GUITAR`, `PROF-BASS` Accepted with Conditions); **1/6 Deferred** (`PROF-HARMONICA`) | `PROFILE_ACCEPTANCE_REGISTER.csv`, `PRODUCT_OWNER_DECISIONS_APPROVED.md` |
| **2. Curriculum Content Policy** | **10/10 PO Profile Decisions Approved** (`DEC-PROF-01`–`DEC-PROF-10`), including Bass Unit 7 Option A and Harmonica Units 5–8 Option B | `PROFILE_DECISION_REGISTER.csv`, `BASS_UNIT7_POLICY_DISPOSITION.md`, `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` |
| **3. Competency Classification / Maturity** | **PENDING** — `105` unique IDs (`41` common + `64` instrument-specific) preserved; **`Ready = 0`** (`69` `pending_validation`, `36` `B_future`); `105/105` `PO_decision_* = PENDING` | `PROFILE_COMPETENCY_CROSSWALK.csv` (verified against original M3.5E v2, M3.5G, M3.5I-R1 ZIPs) |
| **4. Assessment Validity & Modality** | **UNVALIDATED FOR AUDIO** — `59` audio-bounded candidates blocked on `GAP-M35G-001` (T0 physical-device calibration); `16` modality exceptions preserved; song capstones fail-closed (`active: false`) | `T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md`, `PROFILE_MODALITY_EXCEPTION_REGISTER.csv` |
| **5. Runtime Implementation Authorisation** | **NOT AUTHORISED (`NO`)** — Zero runtime, syllabus, schema, DSP, or production edits performed or authorised | `CHANGED_FILES.csv`, `TEST_REPORT.md` |

---

## 2. Rationale for `CONDITIONAL CLOSE` Verdict
- **Why NOT `REMAIN OPEN`:** All documentation, evidence-traceability, and PO policy reconciliation objectives for M3.5K are complete, internally consistent, and verified against original M3.5E/G/I source ZIPs (`0` missing/duplicate IDs, `10/10` PO profile decisions resolved, `5/6` profiles accepted at definition scope). No documentation defect blocks accepting the R5 baseline.
- **Why NOT unconditional `CLOSE`:** Clearly owned follow-on engineering, calibration, syllabus, archival, and competency-classification obligations remain outside R5's documentation-only authority, and `PROF-HARMONICA` remains explicitly **DEFERRED** pending `TR-01` code fix and `TR-03` syllabus remediation.

---

## 3. Residual Obligations Register

| Residual ID | Owner Role | Dependency | Evidence Needed | Acceptance Criterion | Target Workstream |
|---|---|---|---|---|---|
| `TR-01` / `GAP-PROF-02` | Architect & Audio Engineering | Separate code-fix authorisation + physical C harp test | Physical-device capture confirming `Hole 4 Blow = C5 (523.25 Hz)` + unit tests | `src/instruments/harmonica.js` aligned to `C5–C6` with passing device verification | `FW-02` |
| `TR-02` / `GAP-PROF-03` | Architect & Audio Engineering | `GAP-M35G-001` (T0 calibration execution) | Raw WAV/JSON T0 dataset across 6 devices + 95% Wilson CIs | Single canonical `minHz/maxHz` per instrument selected from empirical T0 data | `FW-01` |
| `TR-03` / `GAP-PROF-04` | Architect & Curriculum Author | `DEC-PROF-10` (approved) + separate syllabus authorisation + `FW-02` | Updated `packs/syllabus_harmonica.json` matching `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` | Units 5–8 non-diatonic/cross-harp items isolated in Future/Optional elective; `PROF-HARMONICA` resubmitted for PO acceptance | `FW-03` |
| `TR-04` / `GAP-PROF-05` | Architect & Curriculum Author | `DEC-PROF-09` (approved) + separate syllabus metadata authorisation | Updated `packs/syllabus_bass.json` metadata + learner copy | Unit 7 double-stops explicitly tagged `formative_non_gated`; monophonic contract preserved | `FW-04` |
| `TR-05` / `GAP-PROF-06` | Architect | Separate schema normalisation authorisation | Schema migration spec + loader compatibility test suite | All 6 `packs/syllabus*.json` include `"instrument"`, aligned `schemaVersion`, and semantic `drillLibrary` mapping | `FW-05` |
| `GAP-PROF-01` & GitHub Pub | Architect / Repository Maintainer | GitHub write credentials | Verified branch heads, commit SHAs, and SHA-256 parity on GitHub | R5 return and verified M3.5E/G/I source archives committed and verified on GitHub | `FW-06` |
| `105` `PO_decision_*` Rows | Product Owner & Architect | M3.5I-R1 review + `FW-01` T0 results (for `Ready` eligibility) | Signed M3.5I-R1 PO classification register | Explicit PO decisions on role, level mapping, modality, and capstone contribution across 105 IDs | `FW-07` |
