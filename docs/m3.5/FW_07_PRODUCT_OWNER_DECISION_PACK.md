# FW-07 — M3.5K Product Owner Curriculum Decision Pack

**Status:** Active Product Owner decision exercise  
**Owner:** Product Owner  
**Architect:** QCoach Studio Architect  
**Source baseline:** `main` at `8abb7ba7eff8c995e3aa9b971813b6bdd994a86b` (verified before pack creation)  
**Primary evidence:** `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`  
**Scope:** Curriculum policy and profile decisions arising from the M3.5K R1 consolidation. This pack does not authorise runtime implementation, competency gate activation, Ready promotion, or song-rights clearance.

## How decisions will be recorded

Each decision is presented separately in chat with:
1. The source finding and the issue to resolve.
2. Options, implications and the Architect's recommendation.
3. The Product Owner's selected option and any conditions.

After each Product Owner response, this file will be updated on `main`. Decisions are atomic: approval of one topic does not imply approval of another. Where an option asks for approval of architect recommendations, the referenced source rows remain the controlling detail; no source values are silently overwritten.

## Governing constraints

- Keep essentiality (essential/supporting/optional) independent from maturity (Ready/Provisional/Future).
- No inferred Ready promotion, mandatory progression, mastery, or capstone eligibility.
- Teaching activity, practice volume, gamification and song completion are not mastery evidence.
- Preserve instrument-specific authenticity and known non-claims of microphone-only assessment.
- Unresolved evidence validity, reliability, calibration and rights constraints remain explicit.
- Any decision that materially changes competency definitions, progression, assessment validity or capstone policy must be recorded here and reflected in the development plan before implementation is authorised.

## Decision register

| ID | Topic | Status |
|---|---|---|
| FW-07-DEC-01 | Essentiality versus maturity for 19 essential-candidate/Future exceptions | **APPROVED — Option A** |
| FW-07-DEC-02 | 12 level standards without demonstrated competency mapping | **APPROVED — Option A** |
| FW-07-DEC-03 | Grade 6/7 role- and tradition-labelled level names | **APPROVED — Option A** |
| FW-07-DEC-04 | 16 modality exceptions | **APPROVED — Option A** |
| FW-07-DEC-05 | Product Owner ratification of 105 competency role/level mappings | **APPROVED — Option B** |
| FW-07-DEC-06 | Evidence sufficiency and validation principles | **APPROVED — Option A** |

---

## FW-07-DEC-01 — Essentiality versus maturity

**Status: APPROVED — Option A**

**Product Owner confirmation:** Explicitly confirmed in the conversation on 17 December 2026.

**Finding:** 19 competencies are flagged as `essential_candidate` and `B_future`. Essentiality answers whether a competency is important to progression; maturity answers whether it is sufficiently teachable, measurable and validated for implementation.

**Approved decision:**
- Retain `essential_candidate` for all 19.
- Retain `Future` maturity independently.
- Do not activate mandatory progression from this classification.
- Reassess maturity only when validation evidence is available.
- Require separate explicit Product Owner approval before any Ready promotion or mandatory progression activation.

**Implication:** Curriculum importance is preserved without treating unvalidated competencies as operational gates.

---

## FW-07-DEC-02 — Twelve level standards without demonstrated competency mapping

**Finding:** The M3.5K traceability audit identified 12 level standards—Grade 1 and Grade 6 across six instruments—with no demonstrated-by-grade competency mapping. The 48-row level matrix also records no per-level competency IDs in its runtime competency dimensions; these remain draft standards, not proven mastery gates.

**Decision required:** What should be done with these 12 standards until the competency mapping and evidence chain are complete?

**Option A — Retain as draft standards; do not infer mappings (Architect recommendation).**
- Keep all 12 standards visible as curriculum intent.
- Mark the competency mapping as unresolved / not demonstrated.
- Do not use them as progression gates, assessment pass criteria or capstone requirements until mapped and validated.
- Commission explicit competency-to-standard mapping as a later work item.

**Implications:** Preserves curriculum intent and avoids fabricated traceability. It delays operational use of these 12 standards but protects assessment validity.

**Option B — Approve architect-proposed mappings provisionally.**
- Architect proposes mappings from the existing 105 competency register.
- Product Owner ratifies each mapping (or a clearly enumerated batch).
- Mapping approval still does not confer Ready status or activate gates.

**Implications:** Faster route to a coherent standards map, but increases risk of over-interpreting broad standards or accepting weak proxy mappings. Requires row-level review.

**Option C — Defer or remove these 12 standards from the active framework.**
- Preserve source history but mark the 12 standards deferred pending redesign.
- No mapping exercise until a later curriculum revision.

**Implications:** Simplifies the current framework, but leaves gaps in the six-instrument level architecture and may create discontinuity between adjacent grades.

**Architect recommendation:** Option A. The evidence supports the existence of standards, but not a defensible competency mapping. Do not infer a relationship merely to fill the matrix.

**Product Owner decision: APPROVED — Option A.** Retain all 12 as draft standards, mark competency mapping unresolved/not demonstrated, prohibit their use as progression gates, assessment pass criteria or capstone requirements until mapped and validated, and commission explicit competency-to-standard mapping as follow-on work.

---

## FW-07-DEC-03 — Grade 6 and Grade 7 level naming

**Finding:** Across all six instruments, Grade 6 is named **Worship Leader** and Grade 7 **Worship Arranger**. The associated standards include group leadership, transitions, arrangement, and—in Harmonium—Indian musical contexts. These names embed a particular role/tradition into the core level labels, even though QCoach has six instrument profiles and may serve learners with different musical contexts.

**Option A — Retain the current names as canonical level names.**
- Keep Worship Leader and Worship Arranger as Grade 6/7 names.
- Accept the worship-oriented framing as the core progression identity.

**Implications:** Minimal disruption to existing content, but makes a specific musical context appear universal and may constrain future positioning.

**Option B — Use neutral canonical level names; retain role/tradition as contextual pathways (Architect recommendation).**
- Rename the core levels to neutral proficiency labels (for example, Advanced Performance and Arrangement).
- Retain worship leadership, devotional accompaniment, Indian tradition and other context-specific applications as examples, electives or pathway descriptors.
- Do not remove the underlying musical capabilities from the standards.

**Implications:** Broadens product applicability while preserving existing learning outcomes. Requires careful terminology updates across standards, UI, content and documentation.

**Option C — Split the upper levels into a core track and separate role/tradition tracks.**
- Keep a neutral core progression and define separate optional pathways such as Worship Leadership, Arrangement and Indian/Devotional Context.

**Implications:** Most extensible and expressive, but adds curriculum architecture and content complexity. It should not be adopted unless there is a clear product case and resourcing.

**Architect recommendation:** Option B as the proportionate correction. It removes the assumption that one tradition defines advanced musicianship without creating a complex multi-track architecture prematurely.

**Product Owner decision: APPROVED — Option A.** Retain the canonical Grade 6 name **Worship Leader** and Grade 7 name **Worship Arranger** across all six instrument profiles. Accept the worship-oriented framing as the core progression identity; do not rename these levels or split them into separate pathways under this decision.

---

## FW-07-DEC-04 — Sixteen modality exceptions

**Finding:** The modality exception register contains 16 competencies for which the original audio-bounded proposal is not a credible or complete assessment method. Corrected candidates include human-observed/future-hybrid methods or deferred/no credible current method. Examples include expressive phrasing, articulation, improvisation, ensemble role awareness, physical technique, harmonica bending/position-based playing, and Harmonium ornamentation/tradition interpretation.

**Options:**

**Option A — Approve the corrected modality direction for all 16, without activating assessment (Architect recommendation).**
- Accept the corrected candidate modality as the design direction in the exception register.
- Keep each competency unassessed / Future unless a valid teaching and assessment method is subsequently designed and validated.
- Do not claim microphone-only assessment can prove physical technique, expressive intent or ensemble behaviour.

**Implications:** Establishes an honest assessment architecture and prevents invalid audio claims. Some competencies will require human observation, hybrid evidence, or future product capabilities.

**Option B — Keep all 16 modality decisions unresolved.**
- Make no change to the candidate modality direction.
- Revisit after a separate modality research exercise.

**Implications:** Lowest immediate commitment, but preserves ambiguity and risks later teams reusing unsuitable audio-only assumptions.

**Option C — Decide individually, competency by competency.**
- Review all 16 rows one at a time and approve, amend or defer each.

**Implications:** Highest precision and control, but requires a longer decision exercise. Appropriate if the Product Owner is not comfortable approving the corrected direction as a set.

**Architect recommendation:** Option A, subject to the explicit non-activation guardrail. It approves a defensible direction, not a functioning assessment or mastery claim.

**Product Owner decision: APPROVED — Option A.** Approve the corrected candidate modality direction for all 16 exceptions as a design direction only. Keep each competency unassessed / Future until a valid teaching and assessment method is designed and validated. Do not activate assessment or claim microphone-only evidence proves physical technique, expressive intent or ensemble behaviour.

---

## FW-07-DEC-05 — Ratification of 105 competency role and level mappings

**Finding:** The crosswalk contains architect recommendations for role (essential/supporting/optional), introduced level, practised-from level, demonstrated-by level, and candidate modality. The four Product Owner decision fields—role, level mapping, assessment modality and capstone contribution—remain pending for all 105 competency IDs.

**Options:**

**Option A — Ratify all 105 architect recommendations as a single package.**
- Accept the current recommended classifications and level mappings across all six profiles.
- Retain the existing exceptions and maturity restrictions.

**Implications:** Fastest path to a stable curriculum map, but a single blanket approval may conceal material instrument-specific exceptions or weakly evidenced placements.

**Option B — Ratify in controlled batches (Architect recommendation).**
- Review common competencies first, then each instrument profile.
- Within each batch, expose the proposed role, introduced/practised/demonstrated levels, modality and capstone contribution.
- Explicitly flag any deviation from the source evidence or any competency still Future/unassessable.

**Implications:** More decision effort, but materially better auditability and allows targeted amendments without reopening the entire 105-row register.

**Option C — Return the 105-row mapping for a full architect rework before Product Owner review.**
- Do not ratify the current recommendations.
- Require a revised mapping with stronger rationale and evidence for every row.

**Implications:** Could improve quality if the current recommendations are not trusted, but delays curriculum closure and may duplicate existing analysis.

**Architect recommendation:** Option B. A batch-by-batch approval is the safest governance approach for 105 competencies across six distinct instruments.

**Product Owner decision: APPROVED — Option B.** Ratify the 105 competency role and level mappings in controlled batches: common competencies first, followed by each instrument profile. Each batch must expose role, introduced/practised/demonstrated levels, modality and capstone contribution, and flag deviations, Future status and unresolved evidence. This approval selects the batch-review process only; it does not ratify any individual mapping or activate gates.

---

## FW-07-DEC-06 — Evidence sufficiency and validation principles

**Finding:** The source records provisional heuristic audio rubrics, no completed T0 physical-device calibration or empirical reliability evidence, incomplete competency links, and several constructs with no valid assessment method. Therefore, a numeric pass threshold alone cannot establish valid mastery.

**Options:**

**Option A — Approve conservative evidence principles now; defer numeric thresholds until validation (Architect recommendation).**
- Evidence must be competency-specific and aligned to the construct.
- Audio evidence may be used only where the instrument/task modality is supported and the relevant measurement has passed validation.
- Physical technique, expressive intent and ensemble behaviour must not be inferred from microphone audio alone.
- Inconclusive/low-confidence evidence is neither a pass nor a fail; request a better attempt or a suitable alternative method.
- Mastery requires repeatable, valid evidence; practice completion, streaks, songs completed and Coach opinion are not mastery.
- Set numeric tolerances, attempt counts and reliability thresholds only after T0 calibration and validation data.

**Implications:** Establishes strong validity safeguards without inventing unsupported thresholds. It leaves some mastery gates blocked until empirical work is complete.

**Option B — Approve provisional numeric thresholds now, subject to later calibration.**
- Adopt existing heuristic thresholds as temporary operational values.

**Implications:** Enables faster implementation but risks false passes/fails, device-dependent outcomes and later rework. Not recommended while T0/reliability evidence is absent.

**Option C — Defer the entire evidence policy until T0 validation is complete.**
- Make no new evidence policy decisions at this stage.

**Implications:** Avoids premature rules but leaves architects and developers without a complete shared policy baseline.

**Architect recommendation:** Option A. Approve the validity principles now; do not freeze numerical criteria before empirical calibration and reliability work.

**Product Owner decision: APPROVED — Option A.** Approve conservative evidence principles: evidence must be competency-specific and construct-aligned; audio is usable only where modality is supported and measurement validated; physical technique, expressive intent and ensemble behaviour cannot be inferred from microphone audio alone; inconclusive/low-confidence evidence is neither pass nor fail; mastery requires repeatable valid evidence; practice completion, streaks, song completion and Coach opinion are not mastery. Defer numeric tolerances, attempt counts and reliability thresholds until T0 calibration and validation data exist.

---

## Decision boundaries and downstream effects

1. These decisions govern curriculum architecture and the interpretation of the M3.5K framework.
2. They do not by themselves authorise implementation of assessment logic, mastery gates, capstone unlocks or progression changes.
3. Any implementation work must cite the approved decision IDs and separately pass the relevant technical, QA and product acceptance gates.
4. Song catalogue rights and arrangement verification remain governed by the separate legal/copyright and song-verification workstreams.
5. If a decision is amended later, preserve the previous decision and record a superseding entry rather than silently rewriting history.

## Source files

- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_COMPETENCY_CROSSWALK.csv`
- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/48_CELL_LEVEL_PROFILE_MATRIX.csv`
- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_GAP_REGISTER.csv`
- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/PROFILE_MODALITY_EXCEPTION_REGISTER.csv`
- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/SOURCE_TRACEABILITY.csv`
- `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`



---

## FW-07 DEC-05 — Batch ratification log

### Batch 1 — Common competencies (41)

**Status: APPROVED — OPTION A — PRODUCT OWNER, 2026-12-17.**

The Product Owner approved all 41 common competency recommendations exactly as presented in `FW_07_DEC05_BATCH_01_COMMON_COMPETENCIES.md`, including role, introduced/practised-from/demonstrated-by levels and candidate modality. Capstone contribution remains unassigned for all 41.

**Scope and constraints:** This approval applies only to the 41 common competencies in Batch 1. It does not ratify the remaining 64 instrument-specific mappings. Existing maturity, eligibility, Future and evidence restrictions remain in force; no Ready promotion is made. No runtime implementation, assessment activation, mastery gate, progression change or capstone assignment is authorised. Candidate modality recommendations remain subject to their stated validation and modality constraints. Future batches require separate explicit Product Owner decisions.


### Batch 2 — Ukulele-specific competencies (UKU-01 to UKU-09)

- **Decision ID:** FW-07-DEC-05-B02
- **Product Owner decision:** Option A — approve all nine recommendations as presented.
- **Decision date:** 2026-12-17
- **Approved scope:** all nine ukulele-specific competency recommendations in `FW_07_DEC05_BATCH_02_UKULELE_COMPETENCIES.md`: role, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Capstone contribution:** unassigned for all nine.
- **Restrictions:** existing maturity, active-curriculum eligibility, Future status, evidence, construct-validity, reliability and modality constraints remain unchanged. No Ready promotion; no runtime implementation, assessment activation, mastery gate, progression change or capstone assignment. Candidate audio modalities remain conditional on task-specific validation, T0 and reliability validation. UKU-09 remains human-observed/future-hybrid.
- **Scope boundary:** approval applies only to UKU-01 through UKU-09. The remaining 55 instrument-specific competencies remain pending separate Product Owner decisions. No additional approvals are inferred.


### Batch 3 — Guitar-specific competencies (GTR-01 to GTR-11)

- **Decision ID:** FW-07-DEC-05-B03
- **Product Owner decision:** Option A — approve all eleven recommendations as presented.
- **Decision date:** 2026-12-17
- **Approved scope:** all eleven guitar-specific competency recommendations in `FW_07_DEC05_BATCH_03_GUITAR_COMPETENCIES.md`: role, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Configuration:** unified acoustic/electric guitar curriculum; no split pathway approved.
- **Capstone contribution:** unassigned for all eleven.
- **Restrictions:** all maturity, active-curriculum eligibility, Future status, evidence, construct-validity, reliability and modality constraints remain unchanged. GTR-01, GTR-02, GTR-09, GTR-10 and GTR-11 remain Future. GTR-03's structured non-audio chord-vocabulary task gap remains; existing audio performance tasks are not evidence of chord-vocabulary knowledge. GTR-06 proxy-only evidence remains insufficient; GTR-07 upper-scale evidence remains unassessable; GTR-08 remains a teaching/assessment pathway gap. GTR-10 and GTR-11 remain human-observed/future-hybrid. No Ready promotion; no runtime implementation, assessment activation, mastery gate, progression change or capstone assignment.
- **Scope boundary:** approval applies only to GTR-01 through GTR-11. The remaining 44 instrument-specific competencies remain pending separate Product Owner decisions. No additional approvals are inferred.


### Batch 4 — Piano-specific competencies (PNO-01 to PNO-11)

- **Decision ID:** FW-07-DEC-05-B04
- **Product Owner decision:** Option A — approve all eleven recommendations as presented.
- **Decision date:** 2026-12-17
- **Approved scope:** all eleven Piano-specific competency recommendations in `FW_07_DEC05_BATCH_04_PIANO_COMPETENCIES.md`: role, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Configuration:** acoustic and digital keyboard share one Piano curriculum; no split pathway approved.
- **Capstone contribution:** unassigned for all eleven.
- **Restrictions:** all maturity, active-curriculum eligibility, Future status, evidence, construct-validity, reliability and modality constraints remain unchanged. PNO-02, PNO-03, PNO-10 and PNO-11 remain Future. PNO-01 remains proxy-only for keyboard geography; PNO-02/03 remain human-observed/future-hybrid; PNO-04/08 remain limited by missing upper-level sequence metadata; PNO-05 retains provisional/unvalidated reliability; PNO-06 remains proxy-only with unsupported construct validity; PNO-07 remains partial; PNO-09 remains unassessable with no assessment task; PNO-10 remains supporting/optional and human-observed/future-hybrid; PNO-11 remains human-observed/future-hybrid and Future. Audio-bounded candidates remain subject to T0, construct-validity and reliability validation. No Ready promotion; no runtime implementation, assessment activation, mastery gate, progression change or capstone assignment.
- **Scope boundary:** approval applies only to PNO-01 through PNO-11. The remaining 33 instrument-specific competencies remain pending separate Product Owner decisions. No additional approvals are inferred.


## FW-07 DEC-05 — Batch 5 ratification log (2026-12-17)

- **Decision:** FW-07-DEC-05-B05 — Option A approved by Product Owner on 2026-12-17.
- **Scope:** All 11 Bass-specific competencies BAS-01 through BAS-11; approve the recommendations exactly as presented for role classification, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Capstone contribution:** Unassigned for all eleven competencies.
- **Restrictions preserved:** Existing Future and pending-validation maturity/eligibility states, evidence coverage limitations, construct-validity and reliability conditions, modality restrictions, and all cited gap-register findings remain unchanged. DEC-PROF-09 (Bass Unit 7 double-stops formative and non-gated pending validated polyphonic assessment) remains in force.
- **Not authorised:** Ready promotion, runtime implementation, assessment activation, mastery gates, deterministic progression changes or capstone assignment.
- **Remaining instrument-specific competencies:** 22 (Harmonica and Harmonium batches remain pending separate Product Owner decisions).
- **No inference:** No approvals beyond BAS-01–BAS-11 are granted by this decision.
- **Record:** `docs/m3.5/FW_07_DEC05_BATCH_05_BASS_COMPETENCIES.md`.


## FW-07 DEC-05 — Batch 6 ratification log (2026-12-17)

- **Decision:** FW-07-DEC-05-B06 — Option A approved by Product Owner on 2026-12-17.
- **Scope:** All 11 Harmonica-specific competencies HMC-01 through HMC-11; approve the recommendations exactly as presented for role classification, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Configuration:** 10-hole C diatonic harmonica; no other configuration or position-playing pathway approved.
- **Capstone contribution:** Unassigned for all eleven competencies.
- **Restrictions preserved:** Existing Future and pending-validation maturity/eligibility states, evidence coverage limitations, construct-validity and reliability conditions, modality exceptions, instrument-authenticity constraints and cited gap-register findings remain unchanged. In particular, GAP-M35G-006 remains open; HMC-01/HMC-04/HMC-09 modality corrections and HMC-10 deferred method remain unchanged.
- **Not authorised:** Ready promotion, runtime implementation, assessment activation, mastery gates, deterministic progression changes or capstone assignment.
- **Remaining instrument-specific competencies:** 11 (Harmonium batch remains pending a separate Product Owner decision).
- **No inference:** No approvals beyond HMC-01–HMC-11 are granted by this decision.
- **Record:** `docs/m3.5/FW_07_DEC05_BATCH_06_HARMONICA_COMPETENCIES.md`.


## FW-07 DEC-05 — Batch 7 ratification log (2026-12-17)

- **Decision:** FW-07-DEC-05-B07 — Option A approved by Product Owner on 2026-12-17.
- **Scope:** All 11 Harmonium-specific competencies HMD-01 through HMD-11; approve the recommendations exactly as presented for role classification, introduced/practised-from/demonstrated-by levels and candidate assessment modality.
- **Configuration:** Indian music orientation remains the primary Harmonium profile direction. No additional raga syllabus, repertoire, tradition taxonomy or instrument configuration is approved by this decision.
- **Capstone contribution:** Unassigned for all eleven competencies.
- **Restrictions preserved:** Existing Future and pending-validation maturity/eligibility states, evidence coverage limitations, construct-validity and reliability conditions, corrected modality exceptions for HMD-07 and HMD-11, instrument-authenticity constraints and cited gap-register findings remain unchanged. Audio-bounded candidates remain conditional on T0, construct-validity and reliability validation.
- **Not authorised:** Ready promotion, runtime implementation, assessment activation, mastery gates, deterministic progression changes or capstone assignment.
- **Remaining instrument-specific competencies:** 0; all six instrument batches have now been ratified under DEC-05. This does not mean all competencies are Ready or implementation-ready.
- **No inference:** No approvals beyond HMD-01–HMD-11 are granted by this decision.
- **Record:** `docs/m3.5/FW_07_DEC05_BATCH_07_HARMONIUM_COMPETENCIES.md`.
