# FW-07 DEC-05 — Batch 3: Guitar Competencies (11)

**Status:** APPROVED — PRODUCT OWNER (Option A).  
**Decision authority:** Product Owner  
**Process authority:** FW-07 DEC-05 Option B (controlled batch review)  
**Decision date:** 2026-12-17  
**Source branch:** `main`  
**Primary source:** `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_CROSSWALK.csv`

## Purpose and scope

This batch presents all eleven guitar-specific competencies GTR-01 through GTR-11 in the current canonical crosswalk. It includes the architect-recommended role, introduced/practised-from/demonstrated-by levels, candidate assessment modality, source teaching/assessment status, evidence limitations and a competency-specific recommendation for Product Owner review.

**Instrument configuration:** Unified acoustic/electric guitar curriculum, as recorded in the source crosswalk. This batch does not split the profile or approve separate acoustic/electric pathways.

## Interpretation and approval boundaries

- Level triplet means **introduced / practised-from / demonstrated-by**.
- Essentiality and maturity are independent. GTR-01, GTR-02, GTR-09, GTR-10 and GTR-11 are essential candidates while remaining `B_future`; essentiality does not make them Ready or eligible for progression gating.
- Audio-bounded candidates remain conditional on T0 physical-device calibration, task-specific construct validity and reliability validation. The current provisional heuristics are not validated mastery evidence.
- Human-observed/future-hybrid methods must not be replaced by microphone-only scoring for physical technique, polyphonic execution or holistic arrangement performance.
- The source crosswalk currently marks every GTR row `mandatory_gate=no`. All eleven remain ineligible for active curriculum pending validation or Future restrictions. This batch does not change those states.
- **Capstone contribution:** no capstone assignment is proposed for any of the eleven. Keep it unassigned pending validated competency-to-etude mapping, Ready status and separate explicit Product Owner approval.
- Ratification of mappings does not authorise runtime assessment, mastery gates, progression changes or capstone unlocks.

## Batch summary

- 11 guitar-specific competencies.
- All 11 are proposed as essential candidates.
- Five remain Future: GTR-01, GTR-02, GTR-09, GTR-10 and GTR-11.
- GTR-03 has a modality mismatch worth explicit attention: recommended candidate modality is `non_audio`, while current teaching/assessment trace lists audio response and audio tasks. The non-audio recommendation should be interpreted as structured chord-vocabulary knowledge, not as a claim that existing audio tasks measure it.
- GTR-04 has the strongest current evidence coverage: direct teaching, direct assessment and supported construct validity; reliability remains provisional and unvalidated.
- GTR-06 is proxy-only and has unsupported construct validity.
- GTR-07 has independent evidence for the C-major drill only; upper-scale drills are unassessable.
- GTR-08 has no teaching or assessment tasks and no established construct validity.
- GTR-10 and GTR-11 are explicit modality exceptions requiring human-observed/future-hybrid methods.

## Product Owner review table

| ID | Competency | Recommended role | Levels I / P / D | Candidate modality | Current evidence status | Architect recommendation |
|---|---|---|---:|---|---|---|
| GTR-01 | Setup/tuning | essential_candidate | 1 / 1 / 2 | human_observed_or_future_hybrid | Future; no teaching or assessment tasks; human observation; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007; GAP-M35G-017) | Approve as an essential foundation only; keep Future. Require an observable setup/tuning protocol; do not use audio-only scoring. |
| GTR-02 | Fretting | essential_candidate | 1 / 3 / 5 | human_observed_or_future_hybrid | Future; partial teaching drills; no assessment tasks; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007) | Keep essentiality independent of Future maturity. Fretting mechanics, barre pressure and muting require human observation or validated hybrid sensing. |
| GTR-03 | Chord vocabulary | essential_candidate | 1 / 1 / 2 | non_audio | Pending validation; direct teaching; partial assessment; current response/evidence fields show audio tasks; validity partial; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002) | Preserve the recommended non-audio modality for chord-symbol/vocabulary knowledge, but flag the source mismatch: current tasks are audio performance tasks. Do not treat those audio tasks as proof of non-audio vocabulary knowledge; define a dedicated structured task. |
| GTR-04 | Chord transitions | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching and assessment; supported validity; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002) | Retain audio-bounded candidate subject to T0 and reliability validation. No Ready promotion or gate. |
| GTR-05 | Strumming/rhythm accompaniment | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; partial assessment; mixed audio and non-audio evidence; validity partial; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002; GAP-M35G-007; GAP-M35G-016) | Retain candidate modality subject to T0. Separate instrumental strumming performance from the non-audio rhythm challenge; the latter alone cannot prove guitar technique. |
| GTR-06 | Picking | essential_candidate | 1 / 3 / 5 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; proxy-only assessment; audio proxy evidence; upper drill unassessable; validity unsupported; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002; GAP-M35G-004; GAP-M35G-007) | Do not use current proxy-only tasks as mastery evidence. Validate a task that measures picking pattern/role execution rather than general pitch/onset proxies. |
| GTR-07 | Scale/fretboard navigation | essential_candidate | 2 / 3 / 4 | audio_bounded_candidate_subject_to_T0 | Pending validation; direct teaching; partial assessment; C-major drill independently assessable; upper scales unassessable; validity partial; reliability provisional/not validated (GAP-M35G-001; GAP-M35G-002; GAP-M35G-004) | Retain audio-bounded candidate only for validated sequence targets. Do not extrapolate the C-major drill to pentatonic, melodic-fill or riff navigation. |
| GTR-08 | Lead articulation | essential_candidate | 3 / 4 / 5 | audio_bounded_candidate_subject_to_T0 | Pending validation; no teaching or assessment tasks; response modality not specified; unassessable; validity not established; reliability absent (GAP-M35G-002; GAP-M35G-010; GAP-M35G-015) | Treat as a major pathway gap. The source candidate modality is not supported by current instruction or assessment; create a construct-specific teaching and expression/articulation rubric before any mastery claim. |
| GTR-09 | Muting/tone | essential_candidate | 3 / 4 / 5 | human_observed_or_future_hybrid | Future; partial teaching drills; no assessment; human observation; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-007) | Keep essentiality independent of Future maturity. Physical string muting and tone-production mechanics cannot be verified by current microphone pipeline alone. |
| GTR-10 | Fingerstyle/polyphonic | essential_candidate | 4 / 5 / 7 | human_observed_or_future_hybrid | Future; modality exception; partial teaching; no assessment; unassessable; validity unsupported; reliability absent (GAP-M35G-002; GAP-M35G-004; GAP-M35G-015) | Accept corrected human-observed/future-hybrid direction only. Polyphonic voice separation and right-hand mechanics are not measurable by current monophonic/chroma pipeline. Retain Future. |
| GTR-11 | Arrangement execution | essential_candidate | 4 / 5 / 7 | human_observed_or_future_hybrid | Future; modality exception; indirect teaching only; no assessment; validity not established; reliability absent (GAP-M35G-002; GAP-M35G-011; GAP-M35G-016) | Accept corrected human-observed/future-hybrid direction only. Requires verified arrangements, upper exam pools and holistic performance rubrics. Retain Future. |

## Detailed interpretation and risks

### GTR-01 — Setup/tuning

There are no teaching activities or assessment tasks. The construct involves physical instrument setup, string handling and tuning procedure. A safe observable checklist and appropriate reference-pitch/tuning tolerance need to be defined before assessment. Keep the competency essential-candidate/Future and human-observed or future-hybrid.

### GTR-02 — Fretting

Existing drills partially teach fretting-related movement, but no assessment task exists. Fretting position, pressure, barre mechanics and muting are physical constructs explicitly outside current microphone-only claims. Keep Future maturity and require human observation or validated hybrid evidence.

### GTR-03 — Chord vocabulary

The crosswalk recommends `non_audio`, while the M3.5G trace records direct teaching and partial assessment through tasks whose response modality is audio. This is a trace/design mismatch, not an approval to reinterpret the existing tasks. Chord vocabulary as knowledge (e.g. identifying/understanding chord symbols) needs a dedicated structured non-audio assessment. Audio performance may evidence playing a chord, but should not be substituted for a knowledge assessment.

### GTR-04 — Chord transitions

The source records direct teaching and assessment and supported construct validity. Reliability is still provisional and not validated; GAP-M35G-001 and GAP-M35G-002 remain open. Keep the audio-bounded candidate conditional on T0 and reliability validation.

### GTR-05 — Strumming/rhythm accompaniment

The evidence mix includes audio-independent performance tasks and a non-audio rhythm challenge. These must remain distinct. A rhythm challenge may measure rhythm recognition or response but cannot independently prove physical strumming execution, string contact or pattern control. GAP-M35G-007 also preserves the physical-technique non-claim.

### GTR-06 — Picking

The source classifies current assessment as proxy-only. The arp/Travis tasks provide proxy evidence, while the advanced arp6 master drill is unassessable. Construct validity is unsupported. Do not use current tasks as mastery evidence until a construct-valid picking assessment is designed and validated.

### GTR-07 — Scale/fretboard navigation

The C-major drill has independent audio evidence. Upper-scale drills (pentatonic, melodic fill and riff) lack verified sequence metadata and are unassessable under GAP-M35G-004. Do not extrapolate from the C-major drill to upper-level fretboard navigation.

### GTR-08 — Lead articulation

There are no teaching activities or assessment tasks. Construct validity is not established and reliability is absent. GAP-M35G-010 identifies the missing expression/dynamics pathway. The source's audio-bounded candidate should remain a candidate only; it is not presently supported by an instructional or assessment pathway. Define the construct (e.g. articulation behaviours and stylistic/dynamic dimensions) and an appropriate rubric before assessment.

### GTR-09 — Muting/tone

Teaching is partial, but there is no assessment task. Physical string muting and tone-production mechanics cannot be inferred reliably from the current microphone pipeline. Keep Future maturity and human-observed/future-hybrid modality.

### GTR-10 — Fingerstyle/polyphonic

The modality exception register corrects the original audio-bounded candidate to human-observed/future-hybrid. Polyphonic voice separation and right-hand mechanics cannot be assessed by the current chroma/monophonic audio pipeline. Teaching is partial, but assessment is absent and construct validity unsupported. Keep Future maturity and do not create an audio-only proxy gate.

### GTR-11 — Arrangement execution

The modality exception register corrects the original audio-bounded candidate to human-observed/future-hybrid. The current pathway is indirect, with no assessment task or established construct validity. Verified arrangements, upper exam pools and holistic performance rubrics are absent. Keep Future maturity and do not treat song completion or milestone completion as arrangement mastery.

## Architect recommendations

1. Ratify the proposed role and level triplets only as curriculum classifications; preserve every source maturity and eligibility state.
2. Retain GTR-03's non-audio candidate modality for chord-vocabulary knowledge, while explicitly requiring a dedicated structured task and not treating current audio tasks as proof of that construct.
3. Retain audio-bounded candidates for GTR-04 through GTR-07 only within the validated construct boundaries and subject to T0/reliability evidence. GTR-06 requires assessment redesign; GTR-07 requires upper-level sequence metadata and tasks.
4. Keep GTR-01, GTR-02 and GTR-09 essentiality independent from Future maturity; require human-observed/future-hybrid evidence before any assessment activation.
5. Keep GTR-10 and GTR-11 Future and human-observed/future-hybrid in accordance with the modality exception register.
6. Treat GTR-08 as a major teaching/assessment pathway gap; do not infer a functioning assessment pathway from its candidate modality.
7. Leave capstone contribution unassigned for all eleven.
8. Do not activate runtime assessment, progression gates or mastery gates through this decision.

## Product Owner response

**Batch disposition: APPROVED — OPTION A — PRODUCT OWNER.**

**Decision date:** 2026-12-17

The Product Owner approved all eleven recommendations GTR-01 through GTR-11 exactly as presented in this document: role, introduced/practised-from/demonstrated-by levels and candidate assessment modality. Capstone contribution remains unassigned for all eleven.

**Approval boundaries and retained restrictions:**
- Approval ratifies curriculum classifications only; it does not change maturity, active-curriculum eligibility, Future status, evidence sufficiency, construct validity, reliability or modality limitations.
- GTR-01, GTR-02, GTR-09, GTR-10 and GTR-11 remain Future and ineligible for active progression gating.
- GTR-03 retains the non-audio candidate for chord-vocabulary knowledge; the source mismatch remains explicit and a dedicated structured task is required. Existing audio performance tasks are not treated as proof of chord-vocabulary knowledge.
- GTR-04 through GTR-07 retain their stated audio-bounded candidate status only within validated construct boundaries and subject to T0/reliability validation. GTR-06 proxy-only evidence remains insufficient; GTR-07 upper-scale evidence remains unassessable without verified sequence metadata/tasks.
- GTR-08 remains a major teaching/assessment pathway gap; its candidate modality does not establish a functioning assessment pathway.
- GTR-10 and GTR-11 remain human-observed/future-hybrid modality exceptions.
- Capstone contribution is unassigned for all eleven.
- No Ready promotion, runtime implementation, assessment activation, mastery gate, progression change or capstone assignment is authorised.
- No approval is inferred for any other instrument batch or competency.

## Source references

- `PROFILE_COMPETENCY_CROSSWALK.csv` — role, level, candidate modality, teaching/assessment status, construct validity, reliability, maturity and eligibility.
- `PROFILE_COMPETENCY_EVIDENCE_TRACE.csv` — source trace for profile competency claims; guitar profile is identified as `PROF-GUITAR`.
- `PROFILE_GAP_REGISTER.csv` — particularly GAP-M35G-001, -002, -004, -007, -010, -011 and -016.
- `PROFILE_MODALITY_EXCEPTION_REGISTER.csv` — corrected modality for GTR-10 and GTR-11.
- `FW_07_DEC05_BATCH_02_UKULELE_COMPETENCIES.md` — prior batch format and approval boundaries.
- `FW_07_PRODUCT_OWNER_DECISION_PACK.md` — governing FW-07 decisions, including DEC-01 and DEC-04.
