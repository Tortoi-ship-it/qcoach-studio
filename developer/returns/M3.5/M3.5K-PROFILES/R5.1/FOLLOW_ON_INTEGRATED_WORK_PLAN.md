# M3.5K Follow-On Integrated Work Plan (Post-R5 Roadmap)

**Status:** Planning & Handoff Document Only — **No workstream below is authorised for implementation by R5.** Each workstream requires explicit Product Owner / Architect gate authorisation before code, syllabus, or schema edits begin.

---

## Sequenced Workstreams & Gate Dependencies

| Workstream ID | Title | Primary Owner Role | Dependencies / Predecessors | Required Evidence | Exit / Acceptance Criteria | Separate Authorisation Gate |
|---|---|---|---|---|---|---|
| **FW-01** | T0 Physical-Device Audio Calibration & DSP Boundary Decision (`GAP-M35G-001`, `TR-02`) | Architect & Audio Engineering | R5 `T0_AUDIO_CALIBRATION_AND_DSP_DEPENDENCY_PLAN.md` | Raw WAV/JSON captures across 6-device cohort, 3 SNR tiers, `N >= 30` trials/cell, 95% Wilson CIs | Empirical T0 report accepted; canonical `minHz/maxHz` chosen for Ukulele, Guitar, Bass; `GAP-M35G-001` closed for tested audio candidates | Gate G1 (T0 Test Execution + DSP PR Approval) |
| **FW-02** | Harmonica Octave-Map Code Correction & Physical Verification (`TR-01`, `GAP-PROF-02`) | Architect & Audio Engineering | R5 Seydel `16201C` verification + `FW-01` test harness | Physical 10-hole C Richter capture (`Hole 4 Blow = C5`) + automated unit tests | `src/instruments/harmonica.js` `HARMONICA_SCALE_MAP` aligned to `C5–C6` matching `assessment-contracts.js` & `assessment-placement.js` | Gate G2 (Harmonica Code-Fix PR Approval) |
| **FW-03** | Harmonica Syllabus Core vs Future/Optional Elective Encoding (`TR-03`, `DEC-PROF-10`) | Curriculum Author & Architect | `FW-02` completed + R5 `HARMONICA_UNITS_5_8_CONTENT_DISPOSITION.csv` | Diff of `packs/syllabus_harmonica.json` + QA check against `HMC-01..11` | Units 5–8 non-diatonic/cross-harp items cleanly moved to Future/Optional elective; `PROF-HARMONICA` resubmitted for formal PO acceptance | Gate G3 (Harmonica Syllabus PR + PO Profile Acceptance) |
| **FW-04** | Bass Unit 7 Double-Stop Formative/Non-Gated Metadata & Future Polyphonic R&D (`TR-04`, `DEC-PROF-09`) | Curriculum Author & Architect | R5 `BASS_UNIT7_POLICY_DISPOSITION.md` (Option A) | Diff of `packs/syllabus_bass.json` metadata + learner UI copy review | Unit 7 double-stops tagged `formative_non_gated`; monophonic contract preserved; optional long-term polyphonic R&D logged separately | Gate G4 (Bass Metadata PR Approval) |
| **FW-05** | Cross-Instrument Syllabus Metadata & Schema Normalisation (`TR-05`, `GAP-PROF-06`) | Architect | `FW-03` & `FW-04` (to avoid merge churn on `packs/syllabus_*.json`) | Schema specification + regression test suite across all 6 loaders | All 6 `packs/syllabus*.json` include `"instrument"`, aligned `schemaVersion`, and documented semantic `drillLibrary` mapping with zero loader regressions | Gate G5 (Schema Normalisation PR Approval) |
| **FW-06** | Source Archive & GitHub Preservation (`GAP-PROF-01` + R5 Publication) | Architect / Repo Maintainer | Verified R5 ZIP & `02_FULL_SOURCE_ARCHIVE/` SHA-256 manifests | Verified GitHub branch heads, commit SHAs, and `sha256sum -c` parity | R5 return committed to `developer/M3.5/M3.5K-PROFILES-R5`; verified M3.5E v2, M3.5G, M3.5I-R1 archives preserved on GitHub | Gate G6 (Repo Archival Verification) |
| **FW-07** | Competency-Level PO Classification (`105` M3.5I-R1 Rows) & `Ready` Promotion Review | Product Owner & Architect | `FW-01` (T0 empirical evidence required before any audio competency `Ready` promotion) | Signed M3.5I-R1 105-row classification table + T0 reliability review | Explicit PO decisions on role, level mapping, modality, and capstone contribution; `Ready` promotions strictly evidence-gated | Gate G7 (PO M3.5I Sign-Off & Readiness Gate) |

---

## Recommended Execution Sequence
1. **Immediate (No Code Risk):** Execute `FW-06` (publish R5 return & archive verified M3.5E/G/I source packages on GitHub).
2. **Wave 1 (Empirical & P0 Unblockers):** Execute `FW-01` (T0 physical-device calibration) and `FW-02` (Harmonica `C5–C6` code fix + physical verification).
3. **Wave 2 (Syllabus & Metadata Alignment):** Execute `FW-03` (Harmonica Units 5–8 elective split → unlocks `PROF-HARMONICA` PO acceptance) and `FW-04` (Bass Unit 7 `formative_non_gated` metadata), followed by `FW-05` (cross-instrument schema normalisation).
4. **Wave 3 (Competency Readiness):** Execute `FW-07` (105-row PO classification & evidence-gated `Ready` review) once `FW-01` empirical results are available.
