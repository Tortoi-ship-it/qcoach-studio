# FW-07 DEC-05 — Batch 4: Piano Competencies (11)

**Status:** APPROVED — PRODUCT OWNER (Option A).  
**Decision authority:** Product Owner  
**Process authority:** FW-07 DEC-05 Option B (controlled batch review)  
**Decision date:** 2026-12-17  
**Source branch:** `main`  
**Primary source:** `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_CROSSWALK.csv`

## Purpose and scope

This batch presents all eleven piano-specific competencies PNO-01 through PNO-11 in the current canonical crosswalk. It includes the architect-recommended role, introduced/practised-from/demonstrated-by levels, candidate assessment modality, source teaching/assessment status, evidence limitations and a competency-specific recommendation for Product Owner review.

**Instrument configuration:** Acoustic and digital keyboard share one Piano curriculum, as recorded in the source crosswalk. This batch does not split the profile or approve separate acoustic/digital pathways.

## Interpretation and approval boundaries

- Level triplet means **introduced / practised-from / demonstrated-by**.
- Essentiality and maturity are independent. PNO-02, PNO-03, PNO-10 and PNO-11 remain `B_future`; their role classifications do not make them Ready or eligible for progression gating.
- Audio-bounded candidates remain conditional on T0 physical-device calibration, task-specific construct validity and reliability validation. Provisional heuristics are not validated mastery evidence.
- Human-observed/future-hybrid methods must not be replaced by microphone-only scoring for fingering, hand coordination, sustain-pedal technique or holistic arrangement execution.
- The source crosswalk currently marks every PNO row `mandatory_gate=no`. All eleven remain ineligible for active curriculum pending validation or Future restrictions. This batch does not change those states.
- **Capstone contribution:** no capstone assignment is proposed for any of the eleven. Keep it unassigned pending validated competency-to-etude/arrangement mapping, Ready status and separate explicit Product Owner approval.
- Ratification of mappings does not authorise runtime assessment, mastery gates, progression changes or capstone unlocks.

## Batch summary

- 11 piano-specific competencies.
- Ten are recommended as `essential_candidate`; PNO-10 is `supporting_or_optional_candidate`.
- Four remain Future: PNO-02, PNO-03, PNO-10 and PNO-11.
- PNO-01 is only proxy-assessed; the current audio evidence does not establish full keyboard geography or physical key-location knowledge. GAP-M35G-017 specifically recommends bounded non-audio orientation/geography checks if prioritised.
- PNO-02 and PNO-03 have partial teaching but no assessment tasks; their physical technique/coordination constructs remain unassessable by microphone-only methods.
- PNO-04 has independent audio evidence for the C-major scale drill only; the pentatonic scale drill is unassessable due missing sequence metadata.
- PNO-05 has direct teaching and direct assessment with supported construct validity, but reliability remains provisional and unvalidated.
- PNO-06 is proxy-only with unsupported construct validity; current inversions/voicing tasks do not establish mastery.
- PNO-07 has partial assessment; upper milestone exam pools and arrangement verification remain a known gap.
- PNO-08 has independent audio evidence for C-major only; upper melody drills are unassessable due missing sequence metadata.
- PNO-09 has partial teaching but no assessment tasks; polyphonic execution is currently unassessable.
- PNO-10 is a supporting/optional Future competency; sustain pedal technique is a physical construct requiring human-observed/future-hybrid evidence.
- PNO-11 is a Future essential candidate and an explicit modality exception corrected to human-observed/future-hybrid. Full arrangement execution lacks verified arrangements, upper exam pools and holistic performance rubrics.

## Product Owner review table

| ID | Competency | Recommended role | Levels I / P / D | Candidate modality | Current evidence status | Architect recommendation |
|---|---|---|---:|---|---|---|
| PNO-01 | Keyboard geography | essential_candidate | 1 / 1 / 2 | audio_bounded_candidate_subject_to_T0 | Partial teaching; proxy-only assessment; audio-independent proxy; validity partial; reliability provisional/not validated (GAP-M35G-001; -002; -017) | Approve as an essential foundation, but distinguish audible pitch output from keyboard geography/key-location knowledge. Add a bounded non-audio orientation/geography task before claiming the full construct is assessed. |
| PNO-02 | Fingering | essential_candidate | 1 / 2 / 3 | human_observed_or_future_hybrid | Future; partial teaching; no assessment; human observation; unassessable; validity unsupported; reliability absent (GAP-M35G-002; -007) | Keep essentiality independent of Future maturity. Fingering numbers and physical finger placement cannot be verified by microphone audio; require human observation or validated hybrid sensing before activation. |
| PNO-03 | Hand coordination | essential_candidate | 2 / 3 / 4 | human_observed_or_future_hybrid | Future; partial teaching; no assessment; human observation; unassessable; validity unsupported; reliability absent (GAP-M35G-002; -007) | Keep Future. Define observable coordination constructs and an appropriate human-observed/future-hybrid assessment; do not infer independent hand mechanics from a monophonic or mixed audio result. |
| PNO-04 | Scale execution | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Direct teaching; partial assessment; C-major drill independently assessable; pentatonic drill unassessable; validity partial; reliability provisional/not validated (GAP-M35G-001; -002; -004) | Retain audio-bounded candidate only for validated sequence targets. Do not extrapolate the C-major drill to pentatonic or other upper-level scales until verified sequence metadata and tasks exist. |
| PNO-05 | Chord execution | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Direct teaching and direct assessment; audio-independent/audio-guided; construct validity supported; reliability provisional/not validated (GAP-M35G-001; -002) | Retain audio-bounded candidate subject to T0 and reliability validation. The source supports the construct more strongly than other piano rows, but no Ready promotion or gate follows from this approval. |
| PNO-06 | Inversions/voicing | essential_candidate | 1 / 3 / 5 | audio_bounded_candidate_subject_to_T0 | Direct teaching; proxy-only assessment; audio proxy evidence; construct validity unsupported; reliability provisional/not validated (GAP-M35G-001; -002) | Do not use current proxy-only tasks as mastery evidence. Design a task that distinguishes inversion/voicing targets from generic chord or pitch/onset proxies, then validate it. |
| PNO-07 | Accompaniment patterns | essential_candidate | 3 / 4 / 5 | audio_bounded_candidate_subject_to_T0 | Direct teaching; partial assessment; audio-independent/audio-guided; validity partial; reliability provisional/not validated (GAP-M35G-001; -002; -016) | Retain candidate modality subject to T0 and task-level validation. Preserve the upper milestone exam-pool and arrangement-verification gap; song/milestone completion is not arrangement mastery. |
| PNO-08 | Melody | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Direct teaching; partial assessment; C-major drill independently assessable; upper drills unassessable; validity partial; reliability provisional/not validated (GAP-M35G-001; -002; -004) | Retain audio-bounded candidate only for verified sequence targets. Do not extrapolate C-major evidence to melodic fill, waltz riff or chord-melody drills without sequence metadata and valid tasks. |
| PNO-09 | Polyphonic execution | essential_candidate | 4 / 5 / 7 | audio_bounded_candidate_subject_to_T0 | Partial teaching; no assessment; unassessable; validity unsupported; reliability absent (GAP-M35G-002; -004; -007; -016) | Treat as a major upper-level assessment gap. The source candidate remains audio-bounded, but current evidence does not support any assessment activation; require validated polyphonic/voice-separation capability and task design before mastery claims. |
| PNO-10 | Pedal/sustain | supporting_or_optional_candidate | 1 / 3 / 5 | human_observed_or_future_hybrid | Future; partial teaching; no assessment; human observation; unassessable; validity unsupported; reliability absent (GAP-M35G-002; -007) | Retain supporting/optional role and Future maturity. Sustain-pedal technique is explicitly a physical non-claim for microphone-only assessment; define applicability across acoustic and digital keyboard setups before designing an assessment. |
| PNO-11 | Arrangement execution | essential_candidate | 4 / 5 / 7 | human_observed_or_future_hybrid | Future; explicit modality exception; indirect teaching only; no assessment; validity not established; reliability absent (GAP-M35G-002; -011; -016) | Accept the corrected human-observed/future-hybrid direction only. Keep Future; require verified arrangements, upper exam pools and holistic performance rubrics before any assessment or progression use. |

## Detailed interpretation and risks

### PNO-01 — Keyboard geography

The source records partial teaching through drills such as C-major scale and chord tasks, but assessment is proxy-only. Audible pitch can indicate which notes were produced; it does not by itself establish the learner's spatial knowledge of keyboard layout, key identification or physical orientation. GAP-M35G-017 explicitly identifies missing setup/orientation lessons and recommends bounded non-audio orientation/geography checks if prioritised. Keep the candidate modality conditional and do not overclaim the current proxy.

### PNO-02 — Fingering

Teaching is partial, but there are no assessment tasks. Fingering numbers and physical finger placement are explicit physical-technique non-claims in GAP-M35G-007. Retain Future maturity and human-observed/future-hybrid modality; do not substitute note accuracy for correct fingering.

### PNO-03 — Hand coordination

Teaching activities partially cover coordination, but the source records no assessment tasks. The construct concerns coordinated physical action across hands, not merely whether a combined audio output contains expected pitches. Retain Future and human-observed/future-hybrid modality until a suitable observable method is designed and validated.

### PNO-04 — Scale execution

The C-major drill has independent audio evidence. The pentatonic scale drill is unassessable because verified sequence metadata covers only `drill-sc-cmaj`; GAP-M35G-004 identifies the broader upper-scale metadata gap across instruments. Do not extrapolate the C-major result to higher-level scale execution.

### PNO-05 — Chord execution

The source records direct teaching and direct assessment across multiple chord drills, with supported construct validity. Reliability remains provisional and not validated. Keep the audio-bounded candidate conditional on T0 and reliability validation; no threshold, Ready status or mastery gate is authorised by this mapping decision.

### PNO-06 — Inversions/voicing

Current assessment is proxy-only and construct validity is unsupported. Chord-transition or generic chord-output proxies cannot automatically demonstrate inversion choice or voicing control. A construct-specific task and validated scoring rubric are required before mastery evidence can be claimed.

### PNO-07 — Accompaniment patterns

Teaching is direct and assessment partial, using audio-independent/audio-guided tasks. Validity is partial and reliability remains provisional. GAP-M35G-016 records missing upper Piano milestone exam pools (mile-5..8) and arrangement-verification issues across the catalogue. Do not treat milestone-song completion as verified accompaniment mastery.

### PNO-08 — Melody

The C-major drill has independent audio evidence; upper drills are unassessable due missing sequence metadata under GAP-M35G-004. Do not generalise from C-major to melodic fill, waltz riff or chord-melody execution without verified sequence targets and validated tasks.

### PNO-09 — Polyphonic execution

The source records partial teaching activities but no assessment tasks; the construct is unassessable, construct validity unsupported and reliability absent. GAP-M35G-004 identifies missing sequence metadata for upper play-mode drills, while GAP-M35G-007 preserves physical-technique non-claims and GAP-M35G-016 records upper milestone exam-pool/arrangement gaps. The source candidate modality is audio-bounded, but this is only a candidate direction: no current evidence supports activation. Do not infer hand independence, voice separation or polyphonic control from monophonic/chroma proxies.

### PNO-10 — Pedal/sustain

The competency is classified as supporting/optional and Future. Teaching is partial, but there is no assessment task. Sustain-pedal technique is explicitly listed among physical constructs that cannot be verified by microphone audio in GAP-M35G-007. Because the profile combines acoustic and digital keyboards, any future assessment design should also state the supported pedal/input configuration rather than assuming identical hardware availability.

### PNO-11 — Arrangement execution

The modality exception register corrects the original audio-bounded candidate to human-observed/future-hybrid. The source records indirect teaching only, no assessment, no established construct validity and absent reliability. GAP-M35G-011 identifies the missing creative/arrangement pathway; GAP-M35G-016 records upper Piano exam-pool gaps and unverified song arrangements. Retain Future maturity and do not treat song completion or milestone completion as arrangement mastery.

## Architect recommendations

1. Ratify the proposed role and level triplets only as curriculum classifications; preserve every source maturity and eligibility state.
2. Retain PNO-01 as an essential candidate while explicitly distinguishing audible note output from keyboard geography; consider a bounded non-audio orientation/geography task before claiming full construct coverage.
3. Retain audio-bounded candidates for PNO-04 through PNO-09 only as conditional design directions. PNO-04/08 are limited by sequence metadata; PNO-05 has the strongest current assessment evidence but still requires T0/reliability validation; PNO-06 remains proxy-only/unsupported; PNO-07 remains partial; PNO-09 has no assessment and remains unassessable.
4. Keep PNO-02 and PNO-03 essentiality independent from Future maturity; require human-observed/future-hybrid evidence before assessment activation.
5. Retain PNO-10 as supporting/optional and Future with human-observed/future-hybrid modality.
6. Keep PNO-11 essential-candidate/Future and human-observed/future-hybrid in accordance with the modality exception register.
7. Leave capstone contribution unassigned for all eleven.
8. Do not activate runtime assessment, progression gates or mastery gates through this decision.

## Product Owner response

**Batch disposition: APPROVED — OPTION A — PRODUCT OWNER.**

**Decision date:** 2026-12-17

The Product Owner approved all eleven recommendations PNO-01 through PNO-11 exactly as presented in this document: role, introduced/practised-from/demonstrated-by levels and candidate assessment modality. Capstone contribution remains unassigned for all eleven.

**Approval boundaries and retained restrictions:**
- Approval ratifies curriculum classifications only; it does not change maturity, active-curriculum eligibility, Future status, evidence sufficiency, construct validity, reliability or modality limitations.
- PNO-02, PNO-03, PNO-10 and PNO-11 remain Future; no Ready promotion or active progression gating is authorised.
- Audio-bounded candidate modalities remain conditional on T0 calibration, task-specific construct validity and reliability validation. Provisional heuristics are not validated mastery evidence.
- PNO-01 remains proxy-only for keyboard geography; audible pitch output does not prove spatial keyboard knowledge. The bounded non-audio orientation/geography task gap remains.
- PNO-02 and PNO-03 remain human-observed/future-hybrid; microphone-only evidence cannot establish fingering or physical hand coordination.
- PNO-04 and PNO-08 remain limited by missing upper-level sequence metadata; C-major evidence must not be extrapolated to upper-level scales or melody tasks.
- PNO-05 retains supported construct validity but provisional/unvalidated reliability; no assessment gate is activated.
- PNO-06 remains proxy-only with unsupported construct validity; no mastery claim is authorised.
- PNO-07 remains partial and subject to upper milestone exam-pool/arrangement-verification gaps.
- PNO-09 remains unassessable with no current assessment task; the audio-bounded candidate is not approval to activate polyphonic scoring.
- PNO-10 remains supporting/optional and human-observed/future-hybrid; pedal applicability across acoustic/digital configurations remains to be specified.
- PNO-11 remains human-observed/future-hybrid and Future, with arrangement teaching, assessment, exam-pool and rights/verification gaps unresolved.
- Capstone contribution is unassigned for all eleven.
- No runtime implementation, assessment activation, mastery gate, progression change or capstone assignment is authorised.
- No approval is inferred for any other instrument batch or competency.

## Source references

- `PROFILE_COMPETENCY_CROSSWALK.csv` — role, level, candidate modality, teaching/assessment status, construct validity, reliability, maturity and eligibility.
- `PROFILE_COMPETENCY_EVIDENCE_TRACE.csv` — Piano profile trace rows ET-0267 through ET-0277 and the Piano level-standard references.
- `PROFILE_GAP_REGISTER.csv` — particularly GAP-M35G-001, -002, -004, -007, -011, -016 and -017; also cross-profile gaps -003, -008 and -014 where applicable.
- `PROFILE_MODALITY_EXCEPTION_REGISTER.csv` — corrected modality for PNO-11.
- `FW_07_DEC05_BATCH_03_GUITAR_COMPETENCIES.md` — prior batch format and approval boundaries.
- `FW_07_PRODUCT_OWNER_DECISION_PACK.md` — governing FW-07 decisions, including DEC-01 and DEC-04.
