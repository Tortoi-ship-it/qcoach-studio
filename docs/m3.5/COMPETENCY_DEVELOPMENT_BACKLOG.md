# QCoach Studio — Competency Development Backlog & Roadmap

**Document ID:** QCS-M35-BACKLOG-001  
**Revision:** 1.1  
**Prepared:** 17 December 2026  
**Status:** Prioritised planning baseline; no runtime implementation authorisation is conveyed by this document.  
**Authority:** Product Owner direction to develop identified curriculum and assessment gaps; each milestone remains subject to a bounded developer handoff, required approvals and acceptance gates.  
**Source baseline:** GitHub `main` at `444ea5d3fe853edbd2ef22dbd9d585e47ee902a5`.

## 1. Purpose

Convert the M3.5 curriculum/assessment audit into a controlled, traceable development programme covering all six instruments and common musicianship competencies, delivered in Product Owner-approved sequential waves: Ukulele/Guitar, Piano/Bass, then Harmonium/Harmonica.

The programme must produce a coherent learning system, not merely more drills. For each competency, the delivery chain is:

**Approved competency definition → teachable curriculum sequence → practice activity → construct-aligned assessment → validated evidence → separate Ready/eligibility decision → separately approved progression/capstone activation.**

A completed lesson or assessment implementation is not automatically validated mastery evidence.

## 2. Governing boundaries

1. The 105 competency mappings are ratified: 41 common + 64 instrument-specific. See the seven batch reviews, [batch decision register](FW_07_DEC05_BATCH_DECISION_REGISTER.csv) and [row-level competency decision overlay](FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv).
2. The seven batch approvals cover role, introduced/practised-from/demonstrated-by levels and candidate assessment modality only.
3. Capstone contribution is unassigned for all 105 competencies.
4. Existing maturity, active-curriculum eligibility, Future status, evidence, construct-validity, reliability and modality restrictions remain unchanged.
5. All 16 modality exceptions retain their corrected modality directions; no audio-only inference may override the register.
6. All 12 instrument rubric families remain provisional heuristics pending empirical calibration/reliability evidence.
7. The 12 standards without demonstrated competency mapping remain draft until an explicit mapping exercise is completed and reviewed.
8. The 221-song arrangement status remains unverified; rights clearance is a separate M6.8/M6.9 process.
9. Harmonium remains Indian-music-oriented. Harmonica remains initially a 10-hole C diatonic profile. Bass Unit 7 double-stops remain formative/non-gated pending validated polyphonic assessment.
10. This backlog is a plan. It does not approve changes to production data, database schemas, assessment contracts, progression rules, paid services, external APIs, rights status or public release. Those require explicit milestone scope and approvals.

## 3. Product Owner-approved instrument delivery waves

The Product Owner changed the earlier equal-priority/in-parallel development approach on 17 December 2026. The six-instrument vision and all 105 approved competency mappings remain intact, but instrument-specific implementation must now follow this sequence:

| Wave | Instruments | Scope | Rule |
|---|---|---|---|
| 1 | Ukulele + Guitar | Complete end-to-end learning, teaching, practice, assessment, evidence, progression, rights-cleared song experience, Coach, UX, analytics, QA and entitlement readiness | First instrument release candidate; no claim that later instruments are complete |
| 2 | Piano + Bass | Same end-to-end scope using shared platform foundations | Start after Wave 1 acceptance; validate each instrument independently |
| 3 | Harmonium + Harmonica | Same end-to-end scope with instrument/tradition-specific requirements | Start after Wave 2 acceptance; preserve Indian-music-first Harmonium and 10-hole C diatonic Harmonica boundaries |

### 3.1 How the QCD work packages are to be sequenced

- Shared architecture, data contracts, entitlement services and common UI should be implemented once with six-instrument compatibility; do not build duplicate systems per wave.
- Common competencies may share teaching components, but implement and validate the learner-facing pathway for the active wave first. Later-wave instrument demonstrations remain pending until their own content and evidence are ready.
- Split cross-instrument QCD packages into wave-specific slices. For example, QCD-01 calibration begins with Ukulele/Guitar and expands to Piano/Bass and Harmonium/Harmonica before those instruments make calibrated assessment claims.
- P0 validity defects must be closed for each instrument before that instrument's assessment can be used for mastery or progression. A fix to shared code does not establish validation for every instrument.
- Wave 2 starts only after Wave 1 has passed agreed product acceptance gates; Wave 3 starts only after Wave 2 acceptance. Shared foundations and compliance work may proceed in parallel where dependencies allow.
- Preserve all later-wave competency IDs, role/level decisions, source gaps and maturity restrictions. Deferral is not deletion, demotion or a change to the approved mapping.

## 4. Prioritisation model

- **P0 — validity/safety blockers:** defects or evidence gaps that can produce false mastery, invalid scoring, physically impossible tasks or unsupported assessment claims.
- **P1 — essential coverage and traceability:** missing mappings, curriculum, assessment tasks, source provenance or content prerequisites that block credible progression.
- **P2 — broader capability and maturity:** important physical, expressive, creative, ensemble, metacognitive and orientation capabilities that require new modalities or future product design.

Priority is inherited from the source gap register where it exists. The proposed sequencing also accounts for dependencies. It is not a claim that a package is already approved for implementation.

## 5. Portfolio overview — every source gap mapped

| Work package | Priority | Source gap(s) | Main scope |
|---|---:|---|---|
| QCD-00 Source provenance and archival | P1 | GAP-PROF-01 | Archive and checksum verified M3.5E v2, M3.5G and M3.5I-R1 source packages; document provenance |
| QCD-01 T0 calibration and rubric reliability | P0 | GAP-M35G-001 | Wave-staged physical T0, repeatability and reliability evidence: Ukulele/Guitar first, then each later wave |
| QCD-02 Sight-reading assessment routing defect | P0 | GAP-M35G-003 | Correct non-audio sight-reading rubric routing; prevent false audio mastery |
| QCD-03 Bass monophonic target coverage | P0 | GAP-M35G-005 | Replace unsupported chord-array targets with verified monophonic sequences where appropriate |
| QCD-04 Harmonica C-diatonic authenticity | P0 | GAP-M35G-006 | Redesign contradictory/unplayable drills for approved 10-hole C diatonic core |
| QCD-05 Harmonica Hole 4 octave contradiction | P0 | GAP-PROF-02 | Align source-of-truth note mapping after separate code-fix authorisation and physical test |
| QCD-06 Competency metadata traceability | P1 | GAP-M35G-002 | Link lessons, challenges and assessment contracts to approved competency IDs |
| QCD-07 Upper-level sequence metadata | P1 | GAP-M35G-004 | Author and verify sequence targets for 24 upper-level scale/melody drills |
| QCD-08 Theory and notation assessment | P1 | GAP-M35G-008 | Persistent non-audio theory/notation learning and assessment |
| QCD-09 Aural musicianship pathway | P1 | GAP-M35G-009 | Blind listening, interval, melodic memory and aural error-detection tasks |
| QCD-10 Challenge modality coverage | P1 | GAP-M35G-014 | Extend rhythm/sight-reading challenge coverage where pedagogically valid; define evidence persistence |
| QCD-11 Instrument-idiomatic curriculum | P1 | GAP-M35G-015 | Authentic idiomatic content across six profiles, including Harmonica/Harmonium/Bass/Guitar/Ukulele |
| QCD-12 Exam pools and arrangement verification | P1 | GAP-M35G-016 | Align milestone exam pools, prerequisites and arrangements; rights process remains separate |
| QCD-13 Pitch-band reconciliation | P1 | GAP-PROF-03 | Reconcile Ukulele/Guitar/Bass pitch bounds only after T0 calibration evidence |
| QCD-14 Harmonica Units 5–8 syllabus disposition | P1 | GAP-PROF-04 | Implement already-approved policy disposition in a separate syllabus milestone |
| QCD-15 Bass Unit 7 double-stop metadata | P1 | GAP-PROF-05 | Encode double-stops as formative/non-gated pending validated polyphonic assessment |
| QCD-16 Syllabus schema normalisation | P2 | GAP-PROF-06 | Normalise metadata/category keys with compatibility review |
| QCD-17 Physical-technique modality framework | P2 | GAP-M35G-007 | Design human-observed/future-hybrid or approved sensor modalities for physical constructs |
| QCD-18 Expression and dynamics | P2 | GAP-M35G-010 | Teach and assess phrasing, articulation, dynamics, style and communication |
| QCD-19 Creative musicianship pathway | P2 | GAP-M35G-011 | Bounded variation, improvisation, adaptation and arrangement learning |
| QCD-20 Ensemble musicianship | P2 | GAP-M35G-012 | Multi-part listening, ensemble response and role-awareness pathway |
| QCD-21 Independent musicianship/metacognition | P2 | GAP-M35G-013 | Practice planning, self-evaluation, problem-solving and repertoire preparation |
| QCD-22 Instrument setup and orientation | P2 | GAP-M35G-017 | Guided setup, posture, tuning and instrument geography across six profiles |
| QCD-23 Competency-to-standard mapping | P1 | DEC-02 / 12 unmapped standards | Resolve Grade 1 and Grade 6 standard mappings across six instruments without inventing evidence |

**Coverage check:** 23 of 23 source gap-register rows are mapped (17 GAP-M35G entries + 6 GAP-PROF entries). QCD-23 additionally addresses the separate DEC-02 finding of 12 standards without demonstrated-by-grade competency mappings.

### 5.1 First-delivery slice by QCD package

This table identifies the first wave in which each package must produce an instrument-specific delivery slice. Cross-wave packages are extended only when the later wave is scheduled.

| Package | First delivery slice | Later-wave treatment |
|---|---|---|
| QCD-00 | Shared pre-wave provenance foundation | Reuse source inventory for every wave |
| QCD-01 | Wave 1 Ukulele + Guitar | Repeat/extend T0 and reliability validation for each later wave |
| QCD-02 | Wave 1 regression for applicable Ukulele/Guitar tasks | Shared fix may be reused; test each later instrument's task routing before release |
| QCD-03 | Wave 2 Bass | Not a Wave 1 blocker; close before Bass assessment/mastery use |
| QCD-04 | Wave 3 Harmonica | Close and validate before Harmonica assessment/mastery use |
| QCD-05 | Wave 3 Harmonica | Separate code-fix approval and physical test required before relevant claims |
| QCD-06 | Wave 1 common + Ukulele/Guitar competency links | Extend to Piano/Bass, then Harmonium/Harmonica |
| QCD-07 | Wave 1 Ukulele/Guitar sequence targets | Extend sequence metadata per later wave before calibrated assessment claims |
| QCD-08 | Wave 1 theory/notation tasks | Extend content and task mapping to later instruments |
| QCD-09 | Wave 1 aural pathway | Extend instrument-specific aural demonstrations by wave |
| QCD-10 | Wave 1 rhythm/sight-reading challenge evidence | Add and validate each later instrument's modality separately |
| QCD-11 | Wave 1 Ukulele/Guitar idiomatic curriculum | Wave 2 Piano/Bass; Wave 3 Harmonium/Harmonica |
| QCD-12 | Wave 1 exam pools and rights-cleared arrangements | Build each later instrument's pools before its release; no unverified song as mastery gate |
| QCD-13 | Wave 1 Ukulele/Guitar pitch-band reconciliation | Wave 2 Bass bounds; only after relevant T0 evidence |
| QCD-14 | Wave 3 Harmonica | Preserve approved 10-hole C diatonic scope |
| QCD-15 | Wave 2 Bass | Preserve formative/non-gated double-stop policy |
| QCD-16 | Shared pre-wave schema foundation | Maintain compatibility as each wave's content is added |
| QCD-17 | Wave 1 physical-technique modality design for Ukulele/Guitar | Extend construct-by-construct to each later instrument |
| QCD-18 | Wave 1 expression/dynamics curriculum | Extend with instrument-appropriate methods by wave |
| QCD-19 | Wave 1 bounded creative musicianship slice | Extend only where construct and validation support it |
| QCD-20 | Wave 1 ensemble pathway design/appropriate tasks | Extend interaction evidence by instrument and modality |
| QCD-21 | Wave 1 independent-practice/metacognition pathway | Reuse common workflow; instrument-specific tasks by wave |
| QCD-22 | Wave 1 setup/orientation for Ukulele/Guitar | Add Piano/Bass then Harmonium/Harmonica orientation |
| QCD-23 | Wave 1 standards mapping for Ukulele/Guitar | Resolve relevant standards for each later wave before that instrument's mandatory progression claims |

A package's first-delivery slice does not mean that the full cross-instrument gap is closed. Mark each later-wave slice separately in the work tracker. The instrument cannot use an assessment or progression construct until its own task, evidence, validation and approvals are complete.

## 6. Work package definitions

### QCD-00 — Source provenance and archival (P1)
**Gap:** GAP-PROF-01.  
**Deliverables:** identify verified source package versions; archive M3.5E v2, M3.5G and M3.5I-R1 source returns where licensing/repository constraints permit; publish SHA-256 manifest and provenance notes; link each derivative R5.1 dataset to exact source package/file/row.  
**Acceptance:** archive opens and checksum verifies; source inventory is complete; no corrupt/ambiguous archive is treated as authoritative; R5.1 derivation is reproducible.  
**Dependency:** none; do before any source reconciliation that depends on unavailable upstream artifacts.

### QCD-01 — T0 calibration and rubric reliability (P0)
**Gap:** GAP-M35G-001.  
**Deliverables:** approved physical test protocol; representative device/browser/instrument matrix; Wave 1 Ukulele/Guitar descriptive pilot and calibration/repeatability dataset; test-retest and inter-rater study where applicable; instrument-specific reliability report; subsequent wave datasets before each instrument's calibrated claims; revised rubric calibration status only when evidence supports it.  
**Acceptance:** Product Owner/specialist approval of protocol and thresholds before calibrated claims; reproducible evidence for each instrument before that instrument's calibrated claims; explicit confidence/uncertainty and fail-closed handling. Existing DEC-T0-PHYS-01..04 permit only a limited non-calibrated exploratory pilot; that approval does not authorise calibrated thresholds or production profiles.  
**Dependency:** FW-01 physical pilot and T0 approvals; begin with Ukulele/Guitar (Wave 1), then extend calibration/validation to Piano/Bass (Wave 2) and Harmonium/Harmonica (Wave 3) before each instrument makes calibrated claims. Do not infer numeric pass thresholds.

### QCD-02 — Sight-reading assessment routing defect (P0)
**Gap:** GAP-M35G-003.  
**Deliverables:** defect reproduction; dedicated `non_audio_task` routing for visual staff/symbol sight-reading; contract-level regression tests; evidence that sight-reading cannot fall through to audio chord rubrics.  
**Acceptance:** staff and symbol modes route to the intended non-audio construct; no false `qualifiesForMastery` from an audio chord rubric; regression tests cover all affected instrument profiles.  
**Dependency:** preserve existing contracts and establish a separately scoped defect-fix milestone.

### QCD-03 — Bass monophonic target coverage (P0)
**Gap:** GAP-M35G-005.  
**Deliverables:** audit all 51 non-milestone Bass drills; define valid expected-note/sequence targets for playable monophonic tasks; identify tasks that must remain formative or non-gated; add contract and syllabus tests.  
**Acceptance:** every qualifying task has verified playable monophonic targets; unsupported chord arrays fail closed; no polyphonic/double-stop mastery claim.  
**Dependency:** Bass profile and DEC-PROF-09; Unit 7 double-stops remain formative/non-gated.

### QCD-04 — Harmonica C-diatonic authenticity (P0)
**Gap:** GAP-M35G-006.  
**Deliverables:** instrument expert audit of all 51 non-milestone drills; correct playable blow/draw/chord targets for the approved 10-hole C diatonic instrument; remove impossible simultaneous blow/draw pairs; separate non-diatonic/position material into explicitly optional/future scope.  
**Acceptance:** each published task is physically playable on the approved configuration and has a verified target; all 51 tasks are dispositioned; no unsupported cross-harp pathway is silently introduced.  
**Dependency:** DEC-PROF-10 and QCD-14 content disposition.

### QCD-05 — Harmonica Hole 4 octave contradiction (P0)
**Gap:** GAP-PROF-02 / TR-01.  
**Deliverables:** source-of-truth decision record; authorised code change aligning `harmonica.js` with the documented Hole 4 Blow reference; regression tests for scale map, assessment targets and placement tasks; physical-device verification.  
**Acceptance:** all modules and test fixtures agree on the verified octave; physical test evidence is recorded; CAL-01 Harmonica support remains disabled until separate acceptance.  
**Dependency:** separate authorised code-fix milestone and physical device test. Documentation verification alone is not implementation authorisation.

### QCD-06 — Competency metadata traceability (P1)
**Gap:** GAP-M35G-002.  
**Deliverables:** approved `competency_id` links from lessons, practice drills, challenges, assessment contracts and evidence records to the 105 competency taxonomy; schema validation and traceability report.  
**Acceptance:** no unknown IDs; all links resolve; every active lesson/task has an explicit scope; no inferred mapping from a generic shared template; changes preserve original IDs.  
**Dependency:** batch-approved mappings and QCD-00 provenance.

### QCD-07 — Upper-level sequence metadata (P1)
**Gap:** GAP-M35G-004.  
**Deliverables:** expected pitch/note sequences for the 24 identified upper-level scale/melody drills across six instruments; authored target source, sequence metadata validation and tests.  
**Acceptance:** sequence targets are musically and instrumentally correct, reproducible and match the actual drill; unsupported tasks remain unassessable and fail closed.  
**Dependency:** QCD-01 for any mastery claims; QCD-06 traceability.

### QCD-08 — Theory and notation assessment (P1)
**Gap:** GAP-M35G-008.  
**Deliverables:** structured non-audio lessons and persistent tasks for theory, harmonic analysis, chord-symbol knowledge, notation and sight-reading constructs; independent rubrics that do not reuse audio performance rubrics.  
**Acceptance:** task measures the named knowledge/notation construct; persistence and evidence provenance are tested; visual/theory tasks cannot award audio-performance mastery.  
**Dependency:** QCD-02 routing fix and QCD-06 metadata links.

### QCD-09 — Aural musicianship pathway (P1)
**Gap:** GAP-M35G-009.  
**Deliverables:** blind aural prompts, interval recognition, pitch/melody matching by ear, musical memory and aural error-detection lessons/tasks. Keep visual chord charts separate from blind listening tasks.  
**Acceptance:** learner response is not exposed to the answer before assessment; tasks measure listening rather than visual recognition; evidence and scoring are repeatable.  
**Dependency:** task/rubric design, QCD-06 metadata; audio capture only where the construct requires it.

### QCD-10 — Challenge modality coverage (P1)
**Gap:** GAP-M35G-014.  
**Deliverables:** instrument-by-instrument gap analysis for rhythm and sight-reading challenges; pedagogically authentic modality extensions; explicit distinction between practice challenge, formative evidence and persistent assessment evidence.  
**Acceptance:** coverage matrix across six instruments; unsupported modality gaps documented rather than copied; evidence-store persistence and progression boundaries tested.  
**Dependency:** QCD-02, QCD-06 and relevant instrument profiles.

### QCD-11 — Instrument-idiomatic curriculum (P1)
**Gap:** GAP-M35G-015.  
**Deliverables:** authentic instrument-specific lessons, practice progressions, demonstrations and rubrics for named idiomatic constructs. At minimum, cover Ukulele extended techniques; Guitar lead articulation/fingerstyle; Bass advanced articulation; Harmonica bending/position limitations; Harmonium ornamentation, drone/tonal support and Indian-music interpretation.  
**Acceptance:** subject-matter expert review per instrument; tasks are physically playable and culturally/musically authentic; modality matches construct; Future items remain Future until credible teaching and assessment exist.  
**Dependency:** QCD-17 for physical/expressive constructs; separate content approvals where scope expands.

### QCD-12 — Exam pools and arrangement verification (P1)
**Gap:** GAP-M35G-016.  
**Deliverables:** audit all milestone exam pools against taught prerequisites; correct missing upper-unit pools and prerequisite mismatches; arrangement-specific content for each instrument; arrangement verification records.  
**Acceptance:** every exam task is playable and taught; prerequisite alignment is explicit; song/arrangement provenance and rights status are independently recorded; no unverified song is used as a mastery gate.  
**Dependency:** M6.8 rights clearance and M6.9 verification workflow. The 221 arrangement-unverified catalogue songs are not automatically cleared by this work package.

### QCD-13 — Pitch-band reconciliation (P1)
**Gap:** GAP-PROF-03 / TR-02.  
**Deliverables:** compare instrument module and assessment-contract bounds for Ukulele, Guitar and Bass; collect relevant T0 evidence; propose canonical range policy and tests.  
**Acceptance:** Product Owner/technical approval follows T0; no arbitrary widening/narrowing; boundary tests cover low/high notes and device limitations.  
**Dependency:** QCD-01. Do not select final bounds before calibration evidence.

### QCD-14 — Harmonica Units 5–8 syllabus disposition (P1)
**Gap:** GAP-PROF-04 / TR-03.  
**Deliverables:** implement the already-approved DEC-PROF-10 disposition; move unsupported non-diatonic/cross-harp tasks to Future/Optional elective scope; correct misleading mandatory content and metadata.  
**Acceptance:** core syllabus is playable on a 10-hole C diatonic harmonica; no false mandatory chord/key claims; Future/Optional labels are consistent in UI and data.  
**Dependency:** QCD-04 authenticity audit; preserve DEC-PROF-10 exactly and do not infer a broader cross-harp approval.

### QCD-15 — Bass Unit 7 double-stop metadata (P1)
**Gap:** GAP-PROF-05 / TR-04.  
**Deliverables:** implement DEC-PROF-09 metadata disposition so double-stops are formative/non-gated until validated polyphonic assessment exists.  
**Acceptance:** double-stops cannot qualify for monophonic mastery; UI and assessment contracts communicate formative status; no progression gate depends on this content.  
**Dependency:** Bass syllabus metadata milestone; separate polyphonic assessment research if later proposed.

### QCD-16 — Syllabus schema normalisation (P2)
**Gap:** GAP-PROF-06 / TR-05.  
**Deliverables:** schema-version inventory; explicit instrument identifiers; semantic mapping for legacy drill-library keys; compatibility/migration tests.  
**Acceptance:** all six syllabus files validate against documented schema; no category meaning is lost; backward compatibility and runtime consumers are tested.  
**Dependency:** QCD-06; do not combine schema migration with unrelated content rewrites.

### QCD-17 — Physical-technique modality framework (P2)
**Gap:** GAP-M35G-007.  
**Deliverables:** construct-by-construct modality decision for posture, fingering, fretting, pick grip, bellows, hole selection, embouchure, muting, pedal and related physical techniques; evaluate human observation, video/computer vision, MIDI/sensors or future hybrid methods.  
**Acceptance:** each method is approved for the construct it actually measures; privacy/cost/accessibility implications are assessed; no microphone-only proxy is presented as proof.  
**Dependency:** modality-specific feasibility and privacy approval; no new camera/sensor data collection without separate approval.

### QCD-18 — Expression and dynamics (P2)
**Gap:** GAP-M35G-010.  
**Deliverables:** teaching sequences and rubrics for phrasing, articulation, dynamics, stylistic interpretation and musical communication, with human-observed/future-hybrid methods where needed.  
**Acceptance:** clear construct definitions and expert review; no pitch/onset-only scoring of expressive intent; reliability evidence before mastery use.  
**Dependency:** QCD-17 and specialist review.

### QCD-19 — Creative musicianship pathway (P2)
**Gap:** GAP-M35G-011.  
**Deliverables:** bounded variation, improvisation, musical adaptation and arrangement tasks with transparent constraints and learner-authored outcomes.  
**Acceptance:** rubric rewards musical decisions rather than exact fixed-note matching; methods are validated; constructs with no credible current assessment remain deferred.  
**Dependency:** QCD-11, QCD-17 and separate scope approval for creative curriculum.

### QCD-20 — Ensemble musicianship (P2)
**Gap:** GAP-M35G-012.  
**Deliverables:** multi-part listening, backing-track responsiveness, role-awareness and ensemble interaction curriculum; distinguish solo pulse-lock from genuine ensemble behaviour.  
**Acceptance:** evidence captures the intended interaction; solo microphone timing is not treated as proof of ensemble responsiveness; human/hybrid review is defined.  
**Dependency:** QCD-17 and potential multi-user/audio architecture review.

### QCD-21 — Independent musicianship/metacognition (P2)
**Gap:** GAP-M35G-013.  
**Deliverables:** practice planning, reflective self-evaluation, musical problem-solving and independent repertoire-preparation workflows.  
**Acceptance:** self-report is labelled as reflection, not objective mastery; validated tasks/portfolio evidence are distinct from Coach advice; privacy and retention are reviewed.  
**Dependency:** learner journey and assessment evidence model; do not turn an unvalidated checkbox into mastery.

### QCD-22 — Instrument setup and orientation (P2)
**Gap:** GAP-M35G-017.  
**Deliverables:** instrument-specific setup/tuning/posture/orientation lessons for all six profiles, plus bounded non-audio geography checks where suitable.  
**Acceptance:** instrument-specific expert review; setup and physical posture are not claimed from microphone audio; no generic ukulele-only onboarding presented as six-instrument support.  
**Dependency:** QCD-17; coordinate with each instrument-idiomatic curriculum.

### QCD-23 — Competency-to-standard mapping (P1)
**Finding:** DEC-02 and the 12 Grade 1/Grade 6 standards without demonstrated-by-grade competency mapping.  
**Deliverables:** explicit mapping proposal for each affected standard to one or more approved competency IDs, or a documented no-map rationale; evidence/level alignment; independent review and Product Owner decision.  
**Acceptance:** all 12 standards have a transparent mapping disposition; no competency is promoted to Ready; no new pass criteria, progression gates or capstone requirements are inferred.  
**Dependency:** 105 approved competency mappings and source provenance. Product Owner approval is required before any mapping becomes a mandatory progression rule.

## 7. Proposed execution sequence

| Stage | Work packages | Exit condition |
|---|---|---|
| Stage 0 — provenance and baseline | QCD-00 | Evidence sources and checksums reproducible |
| Stage 1 — validity blockers | QCD-01 to QCD-05 | P0 defects corrected/contained; physical validation evidence and limits explicit |
| Stage 2 — traceability and core coverage | QCD-06 to QCD-10, QCD-23 | Lessons/tasks trace to competencies; core non-audio/aural/sequence coverage has valid tasks |
| Stage 3 — instrument authenticity and progression integrity | QCD-11 to QCD-16 | Instrument content, exam pools, ranges and schemas reconciled with approved profiles and dependencies |
| Stage 4 — advanced modalities and musicianship | QCD-17 to QCD-22 | Physical, expressive, creative, ensemble and independent musicianship pathways designed and validated |

Stages may be split into small developer milestones. A P0 work package is not automatically the next coding task if it depends on physical testing, legal approval, unavailable hardware or a separate Product Owner decision.

## 8. Required work-package lifecycle and status model

Each QCD item must be tracked through:
1. `PLANNED` — gap confirmed and scope outlined.
2. `DESIGN_IN_PROGRESS` — curriculum/assessment/technical design under review.
3. `AWAITING_PRODUCT_OWNER` — decision required.
4. `READY_FOR_DEVELOPER_HANDOFF` — scope, baseline, acceptance criteria and dependencies approved.
5. `IN_DEVELOPMENT` — developer working against an approved handoff.
6. `RETURNED_FOR_QA` — ZIP/branch return received; not accepted yet.
7. `TECHNICALLY_ACCEPTED_WITH_LIMITS` or `ACCEPTED` — QA evidence recorded.
8. `VALIDATION_PENDING` / `VALIDATED` — construct/reliability/subject-matter validation state.
9. `AWAITING_READY_APPROVAL` — separate Product Owner maturity/eligibility decision.
10. `READY_APPROVED` — only by explicit Product Owner decision; still separate from activation.
11. `ACTIVATION_APPROVED` — only by separate explicit approval for progression/gate use.

Do not skip states or equate a developer ZIP return with acceptance.

## 9. Standard developer handoff requirements

Every milestone handoff must include:
- exact GitHub `main` baseline commit and source paths;
- relevant audit finding IDs and approved competency IDs;
- explicit scope and exclusions;
- curriculum lesson/practice deliverables;
- assessment construct, modality, rubric and evidence requirements;
- data/schema/API changes, if any, with migration/rollback plan;
- unit, integration, regression and content validation tests;
- acceptance criteria and independent QA checklist;
- Product Owner/specialist approvals required;
- changed-file inventory, SHA-256 manifest, test logs and return ZIP structure;
- known limitations and next-state recommendation.

The developer does not have GitHub access. Return the complete milestone ZIP to the user for review and manual repository publication unless the Product Owner explicitly authorises another workflow.

## 10. Programme controls and non-goals

- No batch approval authorises runtime changes.
- No capstone is assigned by this backlog.
- No song rights are granted; M6.8/M6.9 remain separate.
- No paid API, AI service, video capture, sensor hardware or third-party content provider is assumed.
- No numeric assessment threshold is invented.
- No physical/expressive/ensemble construct is scored using an invalid audio proxy.
- No work package can silently change approved instrument configurations or profile policy.
- Maintain the six-instrument long-term product vision and approved competency framework, but sequence instrument-specific implementation by the approved waves: Ukulele/Guitar, Piano/Bass, Harmonium/Harmonica. Do not treat all six as simultaneous delivery priorities.

## 11. Source references

- [Assessment Audit & Decision Record](ASSESSMENT_AUDIT_AND_DECISION_RECORD.md)
- [M3.5 directory index](README.md)
- [FW-07 Product Owner Decision Pack](FW_07_PRODUCT_OWNER_DECISION_PACK.md)
- [FW-07 batch decision register](FW_07_DEC05_BATCH_DECISION_REGISTER.csv)
- [Row-level competency decision overlay](FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv)
- Canonical R5.1 crosswalk, evidence trace, gap register and modality exception register under `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`.


---

## 12. Revision 1.1 — Product Owner wave sequencing update (17 December 2026)

Supersedes the earlier all-six equal-priority execution assumption. All QCD packages remain in the long-term portfolio, but instrument-specific implementation is staged: Wave 1 Ukulele/Guitar, Wave 2 Piano/Bass, Wave 3 Harmonium/Harmonica. Shared foundations are built once; common competency teaching is implemented for the active wave first; cross-instrument assessment validation is repeated per wave. Later-wave work remains planned and traceable, not deleted. See `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`.
