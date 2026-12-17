# QCoach Studio — Musical Content Production & Developer Integration Governance

**Document ID:** QCS-GOV-CONTENT-001  
**Revision:** 1.0  
**Date:** 17 December 2026  
**Status:** Architect operating policy; applies to future content-producing milestones unless superseded by explicit Product Owner direction  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`

## 1. Purpose

QCoach is a music-learning product. Musical and instructional content is a product deliverable, not incidental sample data. Where a milestone requires new or revised musical content, the Architect is responsible for researching, designing, specifying and validating the musical substance before asking a developer to integrate it.

The developer is responsible for implementation and integration of the supplied, approved content into the application. The developer must not be expected to invent songs, arrangements, exercises, musical examples, pedagogy, notation, fingering, chord choices, rhythms, melodies or instrument-specific adaptations to fill gaps in an Architect handoff.

This governance applies to lesson content, practice exercises, drills, challenges, songs, arrangements, examples, assessment stimuli, notation, audio/MIDI assets, explanatory text and Coach teaching material.

## 2. Division of responsibility

### 2.1 Architect — accountable for musical substance and content specification

For every milestone that needs musical or instructional content, the Architect must:

1. Research the relevant musical subject, instrument technique, repertoire context, learner level and pedagogical objective using appropriate reliable sources and specialist references.
2. Resolve musical decisions before developer handoff, or clearly mark a decision as unresolved and stop the affected work pending Product Owner/specialist input.
3. Produce the actual content or a production-ready content pack, not merely a list of topics or vague instructions.
4. Specify instrument-specific versions and adaptations. A common learning objective must not be mistaken for identical musical execution across instruments.
5. Define learning objective, prerequisite, difficulty, teaching sequence, practice sequence, expected learner action, success evidence and feedback intent.
6. Supply exact musical data where relevant: notes, pitches, durations, meter, tempo/range, rhythm, chord symbols/voicings, tuning, fingering, strings/keys/positions, melody, lyrics where legally permitted, notation conventions, audio/MIDI requirements and performance instructions.
7. Specify content metadata, stable IDs, schema fields, instrument applicability, level, competency traceability, provenance, version and status.
8. Assess musical correctness, playability, pedagogical suitability, accessibility and consistency with approved competency/modality constraints.
9. Research and document copyright, public-domain and licensing status separately from musical correctness and arrangement verification. Never infer rights clearance from catalogue presence, a search result, age of a composition alone or developer availability.
10. Provide acceptance examples and validation tests so the developer can verify faithful integration.
11. Package source material and machine-readable content with clear repository paths and integration instructions.
12. Identify any content that requires a musician, specialist, counsel or Product Owner review; do not represent unreviewed content as approved.

### 2.2 Developer — accountable for technical integration

The developer must:

1. Read the exact content pack and integration specification referenced in the milestone handoff.
2. Implement the supplied content faithfully using the approved schemas and application architecture.
3. Preserve musical values, sequence, labels, stable IDs, instrument-specific distinctions and provenance.
4. Build rendering, playback, navigation, persistence and assessment interfaces only to the extent authorised by the milestone.
5. Report schema gaps, implementation constraints, playback/rendering defects or contradictions to the Architect before making content decisions.
6. Add automated tests and integration evidence that demonstrate the content is represented and behaves as specified.
7. Avoid rewriting, simplifying, substituting or generating musical substance without explicit Architect approval.
8. Return all changed content and code with diffs, tests, checksums and a clear content-to-runtime trace.

The developer may propose a technical representation or identify an implementation issue, but may not unilaterally change musical intent or rights status.

### 2.3 Product Owner

The Product Owner retains authority over product scope, prioritisation, commercial choices, release, risk acceptance and decisions reserved for explicit approval. The Architect must escalate material product, legal, rights, tradition or pedagogical decisions that exceed delegated authority.

## 3. Required content pack for each applicable milestone

The Architect's developer handoff must identify and supply, as applicable:

- **Content brief:** purpose, learner persona/level, instrument(s), learning objective and prerequisites.
- **Teaching design:** explanation, demonstration sequence, practice progression, common errors, Coach guidance and feedback language.
- **Musical source data:** exact notes, rhythms, chords, melody, meter, tempo, tuning, fingering/voicing, lyrics where permitted, notation and performance details.
- **Instrument adaptations:** separate playable/idiomatic instructions for each instrument; identify shared elements versus instrument-specific execution.
- **Assessment/evidence design:** observable learner action, construct, permitted evidence modality, expected result, confidence limitations and rubric references where authorised.
- **Machine-readable assets:** JSON/CSV or the repository's canonical format, stable IDs, schema version and examples.
- **Media assets:** notation, diagrams, audio, MIDI or other files only where needed and authorised; include source files and technical specifications.
- **Rights/provenance record:** composition/arrangement/lyric/recording ownership distinctions, source URLs or references, licence/public-domain evidence, territory/term caveats and clearance status.
- **Traceability:** links to approved competency IDs and learning items, with rationale; no forced mappings.
- **Integration contract:** exact destination paths, import/registry mechanism, rendering/playback behaviour, runtime dependencies and migration/backward-compatibility implications.
- **Validation suite:** musical correctness checks, schema validation, playback/rendering checks, instrument coverage and regression tests.
- **Review status:** Architect-reviewed, specialist-reviewed, Product Owner-approved, rights-cleared and runtime-integrated are separate states.

Not every content pack needs every asset type. The Architect must explicitly mark fields as not applicable rather than leave ambiguity.

## 4. Research and evidence standards

Research must be proportionate to the musical claim and content risk. Prefer authoritative instrument/technique references, reputable music education sources, recognised notation standards, primary repertoire sources and rights-holder/licensing records. Community material may inform practical playability but must not be the sole basis for high-confidence factual or rights claims.

The content pack must distinguish:
- Source fact or documented convention.
- Architect's musical/pedagogical design decision.
- Instrument-specific adaptation.
- Unverified assumption or open question.
- Rights conclusion and the evidence supporting it.

Citations/references must be attached to the relevant content record or source register. Do not fabricate citations, licences, public-domain status or expert review.

## 5. Musical and technical quality gates

Before a content pack is issued to a developer, the Architect should verify, as applicable:

1. Correct pitches, intervals, rhythm, meter, tempo and chord construction.
2. Instrument range, tuning, physical playability, fingering/voicing and idiomatic technique.
3. Consistency between notation, chord labels, audio/MIDI and written instructions.
4. Difficulty and prerequisite alignment with the intended learner level.
5. Clear teaching progression and observable practice outcomes.
6. Correct competency traceability without changing approved competency authority.
7. Assessment construct and modality validity; do not claim audio can establish constructs it cannot reliably observe.
8. Accessibility and clear learner-facing language.
9. Rights and arrangement status stated conservatively and separately.
10. Machine-readable schema validity and deterministic rendering/playback expectations.

If musical correctness or rights cannot be established, mark the content as provisional/blocked and do not use it as a mandatory mastery, exam or capstone item.

## 6. Content status vocabulary

Use explicit statuses, as applicable:

- `DRAFT`
- `RESEARCHED`
- `ARCHITECT_REVIEWED`
- `SPECIALIST_REVIEW_PENDING`
- `SPECIALIST_REVIEWED`
- `PRODUCT_OWNER_APPROVAL_PENDING`
- `PRODUCT_OWNER_APPROVED`
- `RIGHTS_REVIEW_PENDING`
- `RIGHTS_CLEARED`
- `ARRANGEMENT_VERIFICATION_PENDING`
- `ARRANGEMENT_VERIFIED`
- `INTEGRATION_READY`
- `RUNTIME_INTEGRATED`
- `RETIRED`

Do not collapse these statuses. In particular, musical review does not imply rights clearance; rights clearance does not imply arrangement verification; runtime integration does not imply pedagogical or assessment acceptance.

## 7. Developer handoff requirements

Every milestone prompt that includes content work must:

- Link the exact content pack and source register in GitHub.
- Identify the pack version and checksum/baseline.
- State which files are authoritative and which are examples or historical.
- Specify exact destination paths and integration entry points.
- Describe expected UI, notation, playback and learner interaction.
- State which musical fields must remain byte/value-identical.
- Include positive and negative test cases and expected outputs.
- Define how missing assets, invalid data and unsupported instruments should fail safely.
- Require a content-to-runtime traceability report.
- Prohibit invented or substituted musical content.
- Require a list of content changes proposed by the developer for Architect approval before implementation.

For a replacement developer chat, the prompt must be self-contained: assume zero chat memory and direct the developer to reread the current repository and all named content artefacts.

## 8. GitHub documentation and publication governance

GitHub `main` is the canonical source of truth for approved content specifications, machine-readable content packs, source/provenance registers, milestone prompts/kits, developer returns, QA dispositions and acceptance records.

The Architect is responsible for:
1. Creating and maintaining this governance document and linking it from the development plan, manifest, session handoff and README.
2. Publishing approved content packs and their provenance/rights status at exact repository paths.
3. Publishing each developer kit and ready-to-copy developer prompt alongside the milestone documentation.
4. Verifying every publication: branch, commit SHA, file paths, content retrieval and consistency of governing-document references.
5. Updating the development plan, roadmap, project manifest, session handoff, README and open-gate register where the change affects them.
6. Providing the Product Owner with the commit SHA and direct links, plus the developer prompt to use in the next developer chat.
7. Preserving historical versions and decisions; use supersession/revision records rather than silently rewriting history.

The developer has no GitHub write authority unless separately and explicitly authorised. The developer normally returns a complete ZIP. The Architect reviews it, then publishes accepted material and QA evidence to GitHub. Do not publish unreviewed developer content as accepted.

## 9. Scope and approval boundaries

This policy defines responsibility and workflow; it does not itself approve new content, rights clearance, assessment activation, competency Ready promotion, progression/mastery gates, capstone assignment, data collection, production migrations, billing or public release.

Each milestone still requires its own approved scope, acceptance criteria and relevant specialist/Product Owner gates. Wave 1 prioritises Ukulele and Guitar. Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica remain sequential and subject to prior-wave acceptance. Shared content infrastructure may be designed for all six instruments, but instrument-specific musical content must respect the approved rollout and competency decisions.

## 10. W1.1 applicability

W1.1 is a shared foundations/provenance and metadata/traceability milestone. It is not a musical-content production milestone. The developer must not expand W1.1 into creating songs, arrangements, lesson content, exercises, notation, recordings or musical assets.

This governance is to be applied when a later approved milestone actually includes musical/instructional content production or integration. The Architect must create and publish the required content pack before issuing that milestone's developer handoff.

---

**Controlling rule:** The Architect owns the musical research, design, content specification and content QA. The developer owns faithful technical integration and implementation QA. The Product Owner owns reserved product and approval decisions.
