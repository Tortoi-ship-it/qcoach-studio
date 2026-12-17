# FW-07 DEC-05 — Batch 2: Ukulele Competencies (9)

**Status:** APPROVED — PRODUCT OWNER (Option A).  
**Decision authority:** Product Owner  
**Process authority:** FW-07 DEC-05 Option B (controlled batch review)  
**Decision date:** Pending  
**Source branch:** `main`  
**Source register:** `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_CROSSWALK.csv`

## Purpose and scope

This batch presents the nine ukulele-specific competency recommendations UKU-01 through UKU-09. It exposes the architect-recommended role, introduced/practised-from/demonstrated-by levels, candidate modality, current evidence state and a competency-specific architect recommendation. These are proposals for Product Owner ratification, not approved runtime gates.

**Instrument configuration:** Standard G-C-E-A (High-G) is the canonical configuration; Low-G remains optional. This batch does not change tuning/configuration policy.

## Interpretation and approval boundaries

- Level triplet means **introduced / practised-from / demonstrated-by**.
- Essentiality and maturity are independent. In particular, UKU-01 and UKU-02 are `essential_candidate` while remaining `B_future`; essentiality does not make them Ready or eligible for progression gating. This follows confirmed FW-07 DEC-01 Option A.
- Candidate audio modality is conditional on T0 calibration and reliability validation. It is not approval to treat current heuristics as valid mastery evidence.
- Human-observed/future-hybrid methods must not be replaced by microphone-only scoring.
- UKU-09 is one of the modality exceptions governed by FW-07 DEC-04 Option A: approve the corrected candidate direction only, without activating assessment.
- All nine source rows currently have mandatory_gate=no and are not eligible for active curriculum pending validation or Future restrictions. This batch does not change that.
- **Capstone contribution:** no capstone assignment is recommended for any of the nine. Keep it unassigned pending validated competency-to-etude mapping, Ready status and separate explicit Product Owner approval.
- Ratification of the curriculum recommendations does not authorise runtime assessment, mastery gates, progression changes or capstone unlocks.

## Batch summary

- 9 ukulele-specific competencies.
- 7 are proposed as essential candidates; 1 supporting/optional candidate is UKU-09; UKU-01 and UKU-02 are essential candidates with Future maturity.
- UKU-04 has the strongest current evidence validity (supported), but its reliability remains provisional and unvalidated.
- UKU-06 has proxy-only assessment and unsupported construct validity.
- UKU-07 has only partial coverage; four upper-scale drills are unassessable.
- UKU-08 must be assessed through underlying performance, not milestone-drill metadata.
- UKU-09 remains Future and requires human-observed/future-hybrid evidence.

## Product Owner review table

| ID | Competency | Recommended role | Levels I / P / D | Candidate modality | Current evidence status | Architect recommendation |
|---|---|---|---:|---|---|---|
| UKU-01 | Instrument setup/tuning | essential_candidate | 1 / 1 / 2 | human_observed_or_future_hybrid | Future; no teaching or assessment task; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007; GAP-M35G-017) | Retain essentiality and Future maturity independently. No audio-only assessment; requires a safe, observable setup/tuning protocol. |
| UKU-02 | Fretting control | essential_candidate | 1 / 2 / 3 | human_observed_or_future_hybrid | Future; partial teaching drills, no assessment task; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007) | Retain essentiality and Future maturity independently. Existing drills do not establish reliable fretting-control mastery; design human-observed/hybrid evidence. |
| UKU-03 | Chord formation | essential_candidate | 1 / 2 / 3 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; partial assessment; partial validity; provisional heuristic not validated (GAP-M35G-001; GAP-M35G-002) | Retain audio-bounded candidate only after T0. Add a construct-valid way to distinguish correct chord formation from a plausible-sounding result. |
| UKU-04 | Chord transitions | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching and assessment; supported validity; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002) | Strongest current evidence coverage in this profile, but not Ready. Preserve candidate modality subject to T0 and reliability validation. |
| UKU-05 | Strumming | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; partial assessment/validity; mixed evidence; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002; GAP-M35G-007) | Retain candidate modality with separate rhythm-task interpretation; do not treat the non-audio rhythm challenge as proof of full instrumental strumming. |
| UKU-06 | Fingerpicking | essential_candidate | 1 / 3 / 5 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; proxy-only assessment; validity unsupported; advanced drill unassessable (GAP-M35G-001; GAP-M35G-002; GAP-M35G-004; GAP-M35G-007) | Retain essentiality but do not rely on current proxy assessment. Require independent evidence that distinguishes fingerpicking patterns and technique before mastery use. |
| UKU-07 | Melodic playing | essential_candidate | 1 / 3 / 5 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; partial assessment/validity; only basic C-major drill independently assessable; four upper drills unassessable (GAP-M35G-001; GAP-M35G-002; GAP-M35G-004) | Retain candidate modality subject to T0, but do not infer upper-level melodic-playing validity from the basic C-major drill. |
| UKU-08 | Accompaniment integration | essential_candidate | 3 / 4 / 5 | audio_bounded_candidate_subject_to_T0 | Pending validation; partial teaching/assessment; milestone meta-drills unassessable; underlying song progression may provide audio-independent evidence; reliability provisional (GAP-M35G-001; GAP-M35G-002; GAP-M35G-016) | Retain candidate modality subject to T0, but assess underlying accompaniment performance—not milestone metadata or completion events. |
| UKU-09 | Extended techniques | supporting_or_optional_candidate | 1 / 3 / 5 | human_observed_or_future_hybrid | Future; modality exception; partial teaching; no assessment; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007; GAP-M35G-015) | Retain supporting/optional candidate and Future maturity independently. Accept human-observed/future-hybrid direction; no assessment activation. |

## Detailed interpretation and risks

### UKU-01 — Instrument setup/tuning

The current framework has no teaching or assessment task. This is a basic safety and instrument-readiness competency, but the current evidence does not support an automated pass/fail judgement. Design an observable setup/tuning checklist and define safe handling, reference pitch and acceptable tuning tolerance before assessment.

### UKU-02 — Fretting control

Existing drills provide partial teaching, but there is no assessment task and the construct is currently unassessable. Fretting control involves physical hand placement, pressure, muting and clean note production; audio alone may not isolate the cause of a poor result. Human observation or a future hybrid method is required.

### UKU-03 — Chord formation

Teaching and assessment coverage are partial. The audio candidate must be limited to what can be validated: chord identity and audible completeness do not by themselves prove correct finger placement or sustainable technique. T0 and reliability validation remain prerequisites.

### UKU-04 — Chord transitions

The source records direct teaching, direct assessment and supported construct validity. This is the most mature evidence chain among the nine, but reliability remains provisional and no Ready status is established. It remains pending validation.

### UKU-05 — Strumming

The source mixes audio evidence with a non-audio rhythm challenge. Keep rhythm-task evidence distinct from instrumental strumming performance. Do not let a rhythm challenge alone establish strumming technique, pattern execution or control.

### UKU-06 — Fingerpicking

Current assessment is proxy-only and construct validity is unsupported. The advanced `drill-sc-arp6-master` is explicitly unassessable. Existing audio heuristics should not be used for mastery. A validated task must test the actual fingerpicking construct and distinguish pattern/role execution from general rhythmic accuracy.

### UKU-07 — Melodic playing

The basic C-major drill has independent audio evidence, but four upper drills are unassessable. Do not generalise evidence from the basic task to pentatonic, melodic-fill, chord-melody or riff execution. Upper-level coverage needs its own task and validation.

### UKU-08 — Accompaniment integration

The milestone drills are meta-level records and are not themselves assessable performances. Evidence may be drawn from the underlying song progression when the learner actually performs it. The assessment design must identify the relevant accompaniment behaviours and not mistake milestone completion for competency evidence.

### UKU-09 — Extended techniques

The source flags a modality exception. The corrected candidate is human-observed/future-hybrid; the source maturity remains Future, with no assessment and unsupported validity. The existing drills may teach examples but do not create an assessment method. No current gate or mastery claim is appropriate.

## Architect recommendations

1. Ratify the proposed role and level triplets only as curriculum classifications; preserve each source maturity and eligibility state.
2. Retain audio-bounded candidates for UKU-03 through UKU-08 only subject to task-specific construct validation, T0 and reliability evidence. UKU-06 and upper-level UKU-07 need material assessment redesign before mastery use.
3. Keep UKU-01 and UKU-02 essentiality independent from Future maturity; develop human-observed/hybrid evidence before any assessment activation.
4. Keep UKU-09 supporting/optional and Future, with human-observed/future-hybrid modality; do not activate assessment.
5. Leave capstone contribution unassigned for all nine.
6. Do not activate runtime assessment, progression gates or mastery gates through this decision.

## Product Owner response

**Batch disposition:** APPROVED — OPTION A.

## Product Owner decision record

On 2026-12-17, the Product Owner explicitly approved all nine recommendations (UKU-01 through UKU-09) as presented. Capstone contribution remains unassigned for all nine.

**Approved scope:** role, introduced/practised-from/demonstrated-by levels and candidate assessment modality exactly as proposed in this review. This is a curriculum-mapping ratification only.

**Restrictions preserved:** all existing maturity, active-curriculum eligibility, Future status, evidence sufficiency, construct-validity, reliability and modality constraints remain unchanged. UKU-01, UKU-02 and UKU-09 remain Future and not eligible; UKU-03 through UKU-08 remain pending validation and not eligible pending validation. No competency is promoted to Ready. Candidate audio modalities remain conditional on task-specific construct validation, T0 and reliability validation. UKU-09 remains human-observed/future-hybrid. No runtime implementation, assessment activation, mastery gate, progression change or capstone assignment is authorised.

**No additional approvals are inferred:** this decision applies only to the nine ukulele competencies in Batch 2. The remaining 55 instrument-specific competencies remain pending separate Product Owner decisions.

The Product Owner may approve all nine recommendations as shown, approve with specified row-level amendments, or return the batch for rework. No approval is implied by review, silence or approval of DEC-05 Option B.

## Source references

- `PROFILE_COMPETENCY_CROSSWALK.csv` — competency role, level, candidate modality, teaching/assessment status, construct validity, reliability, maturity and eligibility.
- `PROFILE_COMPETENCY_EVIDENCE_TRACE.csv` — source trace for competency evidence.
- `PROFILE_GAP_REGISTER.csv` — open teaching, assessment, reliability and modality gaps.
- `PROFILE_MODALITY_EXCEPTION_REGISTER.csv` — modality exception evidence, including UKU-09.
- `FW_07_DEC05_BATCH_01_COMMON_COMPETENCIES.md` — Batch 1 process and approval boundaries.
- `FW_07_PRODUCT_OWNER_DECISION_PACK.md` — governing FW-07 decisions, including DEC-01 and DEC-04.
