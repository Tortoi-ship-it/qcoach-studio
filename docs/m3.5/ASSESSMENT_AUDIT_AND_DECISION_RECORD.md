# M3.5 Assessment Audit & Product Owner Decision Record

**Document ID:** QCS-M35-AUDIT-001  
**Revision:** 1.0  
**Prepared:** 17 December 2026  
**Status:** Controlling audit-navigation and decision-summary record; underlying source registers and decision records remain authoritative.  
**Repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`  
**Audit source baseline:** `main` at `444ea5d3fe853edbd2ef22dbd9d585e47ee902a5` before this documentation publication.

## 1. Purpose

This record preserves the M3.5 curriculum, competency and assessment audit trail so that a future architect, curriculum author, assessment engineer and developer can continue without depending on the chat in which the work was performed.

It is an index and consolidated interpretation of existing evidence. It does not replace source CSVs, individual batch reviews, prior milestone acceptance reports or Product Owner decision records.

## 2. Audit evidence set and integrity

Canonical R5.1 files:

| Source | Repository path | Role |
|---|---|---|
| Competency crosswalk | `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_CROSSWALK.csv` | Canonical 105-ID crosswalk and source recommendations |
| Evidence trace | `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_EVIDENCE_TRACE.csv` | Claim-to-source trace records |
| Gap register | `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_GAP_REGISTER.csv` | 23 recorded curriculum, assessment, evidence and profile gaps |
| Modality exceptions | `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_MODALITY_EXCEPTION_REGISTER.csv` | 16 corrected modality exceptions and explicit non-claims |

M3.5K R1 QA evidence recorded in the prior architect review:
- ZIP integrity/CRC and SHA manifest checks passed for the supplied return.
- Independent structural validator rerun: 14 PASS / 0 FAIL.
- 105 unique competency IDs: 41 common and 64 instrument-specific.
- 48 standards: six instruments × eight levels.
- Traceability: 322 rows, comprising 310 provisional links and 12 standards without demonstrated-by-grade competency mapping.
- Maturity snapshot: 69 Provisional, 36 Future, zero Ready.
- 19 `essential_candidate` competencies also remain `B_future`; essentiality and maturity are separate axes.
- 16 modality exceptions were identified.
- 221 catalogue songs were recorded as `arrangement_unverified`.

The 14-check validator is structural evidence, not proof of educational correctness, complete source fidelity or assessment construct validity. The earlier QA disposition was ACCEPTED WITH CONDITIONS for the read-only reconciliation/audit scope only, not final canonical publication or implementation authority. Full upstream M3.5E v2, M3.5G and M3.5I-R1 source archives were not all present on main at the time of that QA; GAP-PROF-01 remains a source-archival follow-up in the R5.1 gap register.

## 3. Product Owner decision authority and records

### 3.1 Governing decisions DEC-01 through DEC-06

See [FW-07 Product Owner Decision Pack](FW_07_PRODUCT_OWNER_DECISION_PACK.md). The approved dispositions are:

| Decision | Approved position | Boundary |
|---|---|---|
| DEC-01 | Essentiality and maturity remain independent; 19 essential-candidate/Future exceptions retain both classifications | No Ready promotion, progression eligibility or mandatory gate |
| DEC-02 | 12 unmapped standards remain draft; commission explicit competency-to-standard mapping | No progression gate, pass criteria or capstone requirement until mapped and validated |
| DEC-03 | Retain canonical Grade 6 “Worship Leader” and Grade 7 “Worship Arranger” names | No renaming/splitting implied |
| DEC-04 | Corrected candidate modality direction approved for all 16 modality exceptions | Design direction only; remain unassessed/Future until method is designed and validated |
| DEC-05 | Controlled batch ratification process approved (Option B) | Batch approvals are limited to role, level mapping and candidate modality |
| DEC-06 | Conservative evidence sufficiency principles approved | Numeric tolerances, attempt counts and reliability thresholds deferred until T0 calibration/validation |

### 3.2 DEC-05 batch ratification — complete

All seven controlled batches were explicitly approved by the Product Owner as Option A. The approvals cover 105 competency mappings:

| Batch | Scope | Competencies | Record |
|---|---|---:|---|
| B01 | Common | 41 | [Batch 1](FW_07_DEC05_BATCH_01_COMMON_COMPETENCIES.md) |
| B02 | Ukulele | 9 | [Batch 2](FW_07_DEC05_BATCH_02_UKULELE_COMPETENCIES.md) |
| B03 | Guitar | 11 | [Batch 3](FW_07_DEC05_BATCH_03_GUITAR_COMPETENCIES.md) |
| B04 | Piano | 11 | [Batch 4](FW_07_DEC05_BATCH_04_PIANO_COMPETENCIES.md) |
| B05 | Bass | 11 | [Batch 5](FW_07_DEC05_BATCH_05_BASS_COMPETENCIES.md) |
| B06 | Harmonica | 11 | [Batch 6](FW_07_DEC05_BATCH_06_HARMONICA_COMPETENCIES.md) |
| B07 | Harmonium | 11 | [Batch 7](FW_07_DEC05_BATCH_07_HARMONIUM_COMPETENCIES.md) |
| **Total** | **Common + six instruments** | **105** | [Decision register](FW_07_DEC05_BATCH_DECISION_REGISTER.csv) |

Approved scope for every batch: role classification, introduced/practised-from/demonstrated-by levels and candidate assessment modality exactly as presented in the relevant batch record.

**Capstone contribution is UNASSIGNED for all 105 competencies.** The register records `implementation_authorised=NO` for all seven batches.

The [row-level Competency Decision Overlay](FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv) materialises all 105 approved mappings, links each row to its batch decision and review file, preserves source maturity/eligibility flags, and records capstone as UNASSIGNED and implementation_authorised as NO. It is a derived Product Owner decision record; it does not overwrite the canonical R5.1 crosswalk or source gap/modality registers. Read it together with the source crosswalk and individual batch reviews.

The batch approvals do not:
- promote any competency to Ready;
- change maturity or active-curriculum eligibility;
- activate runtime assessments, mastery gates or progression rules;
- assign capstones or approve song arrangements;
- validate audio, physical, human-observed or hybrid assessment methods;
- approve additional instrument configurations, repertoire, ragas or stylistic pathways beyond each batch's stated scope.

### 3.3 Other approved curriculum policy to preserve

- M3.5J DEC-M3.5J-01 through DEC-M3.5J-26 remain approved as recorded in the M3.5J decision register and disposition.
- Harmonium Indian music orientation remains primary.
- Harmonica initial core remains 10-hole C diatonic; no cross-harp/position-playing pathway was approved by Batch 6.
- Bass Unit 7 double-stops remain formative/non-gated until validated polyphonic assessment (DEC-PROF-09).
- Harmonica Units 5–8 non-diatonic/cross-harp material remains subject to the approved content disposition (DEC-PROF-10); a separate syllabus milestone is still required.
- Candidate modality is not validated modality. The corrected modality exception register remains controlling for the 16 exceptions.

## 4. Assessment and curriculum audit findings

The following are evidence findings, not Product Owner approvals to implement fixes.

1. **Reliability/calibration:** all 12 instrument rubric families are provisional heuristics; no empirical T0 physical-device calibration or inter-rater/test-retest reliability evidence is recorded in the gap register (GAP-M35G-001).
2. **Competency traceability:** syllabus drills, challenges and assessment contracts lack explicit `competency_id` links to the 105-ID taxonomy (GAP-M35G-002).
3. **Sight-reading rubric routing:** string-valued `sightReadingMode` settings are not handled by a strict-boolean check, creating invalid audio-rubric routing and false mastery qualification risk (GAP-M35G-003).
4. **Sequence metadata:** only the C-major scale drill has verified sequence targets; 24 higher-level scale drills lack sequence metadata (GAP-M35G-004).
5. **Bass evidence coverage:** 45 of 51 non-milestone Bass drills lack verified monophonic note/sequence targets; only six currently qualify for audio mastery evidence (GAP-M35G-005).
6. **Harmonica authenticity:** the source gap register reports 20 non-diatonic chord drills and physically contradictory blow/draw pairs for the approved 10-hole C diatonic profile; only 8/51 non-milestone drills qualify for mastery evidence (GAP-M35G-006).
7. **Physical technique:** 28 competencies include constructs disclaimed from microphone-only assessment (GAP-M35G-007).
8. **Theory/notation:** structured persistent non-audio assessment is missing (GAP-M35G-008).
9. **Aural musicianship:** blind listening, interval recognition, melodic playback-by-ear and aural error-detection pathways are missing (GAP-M35G-009).
10. **Expression/dynamics:** phrasing, articulation, dynamics, style and communication lack teaching/rubrics (GAP-M35G-010).
11. **Creative musicianship:** variation, improvisation, adaptation and full arrangement pathways are missing (GAP-M35G-011).
12. **Ensemble:** no true multi-part ensemble listening, band responsiveness or role-awareness pathway exists (GAP-M35G-012).
13. **Independent musicianship:** structured practice planning, validated self-evaluation and independent repertoire preparation are missing (GAP-M35G-013).
14. **Challenge coverage:** rhythm and sight-reading challenges cover only subsets of instruments and do not persist as assessment evidence (GAP-M35G-014).
15. **Idiomatic content:** instrument-specific idiomatic techniques have zero or near-zero dedicated lessons and valid rubrics (GAP-M35G-015).
16. **Capstones/arrangements:** upper-unit exam pools are incomplete for several instruments; all 221 catalogue songs are arrangement-unverified (GAP-M35G-016).
17. **Setup/orientation:** guided setup, tuning, posture and instrument geography lessons/assessments are missing (GAP-M35G-017).
18. **Source archive:** verified M3.5E v2, M3.5G and M3.5I-R1 source package archival to GitHub remains flagged (GAP-PROF-01).
19. **Harmonica octave contradiction:** Hole 4 Blow is documented as C4 in the instrument module but C5 in assessment/placement sources; documentation evidence supports C5, but a separately authorised code-fix milestone and physical-device test are required (GAP-PROF-02 / TR-01).
20. **Pitch-band mismatch:** Ukulele, Guitar and Bass module ranges differ from assessment-contract ranges; canonical bounds must wait for T0 evidence (GAP-PROF-03 / TR-02).
21. **Harmonica Units 5–8 conflict:** approved policy disposition exists, but syllabus changes remain pending a separate milestone (GAP-PROF-04 / TR-03).
22. **Bass Unit 7 double-stops:** policy disposition exists; syllabus metadata must explicitly keep these formative/non-gated until polyphonic assessment is validated (GAP-PROF-05 / TR-04).
23. **Syllabus schema asymmetry:** top-level instrument/schema versions and legacy category keys need normalisation with compatibility review (GAP-PROF-06 / TR-05).

The detailed source descriptions, priorities, owners, references and status values remain in [PROFILE_GAP_REGISTER.csv](../../developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_GAP_REGISTER.csv). Do not rewrite its status values based on this summary.

## 5. Modality safety and evidence principles

The 16 exception rows are in [PROFILE_MODALITY_EXCEPTION_REGISTER.csv](../../developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_MODALITY_EXCEPTION_REGISTER.csv). The key rule is construct alignment:
- Audio may be used only for a bounded construct that the task actually measures and after calibration/validity/reliability validation.
- Microphone pitch/onset evidence does not prove posture, fingering, fretting, bellows, hole selection, blow/draw direction, embouchure, expressive intent, ensemble interaction or musical tradition interpretation.
- Human-observed/future-hybrid and deferred-no-credible-current-method classifications must not be silently replaced with audio scoring.
- Inconclusive or low-confidence evidence is neither pass nor fail.
- Practice completion, streaks, song completion or Coach opinion are not mastery.
- Numeric tolerances, attempt counts and reliability thresholds remain deferred until T0 calibration/validation.

## 6. Current authoritative development programme

See [Competency Development Backlog](COMPETENCY_DEVELOPMENT_BACKLOG.md). It converts all 23 source gap-register entries plus the 12 unmapped standards finding into traceable work packages. It is a planning baseline, not an implementation authorisation. Each package requires its own developer handoff and acceptance record before implementation.

## 7. Audit/change control

When a gap is addressed:
1. Keep the original gap ID and source citation.
2. Record the implementation milestone, exact paths/commit, test evidence and QA result.
3. Update the backlog status only when evidence supports it.
4. Preserve the source audit finding and historical state; append resolution evidence rather than deleting history.
5. Separate curriculum/content approval, assessment-method validation, runtime implementation, Ready promotion, gate activation and capstone approval.
6. Re-fetch and verify the relevant files on GitHub `main` after each publication.

## 8. Source-of-truth hierarchy

1. Explicit Product Owner decision and its recorded scope.
2. Canonical R5.1 source evidence and source gap/modality registers.
3. Individual approved batch reviews and the decision register.
4. This consolidated audit record and the development backlog.
5. Roadmap/manifest/session handoff as navigation and transition aids.

If a summary conflicts with a canonical source or explicit Product Owner decision, stop and reconcile; do not silently overwrite the controlling record.
