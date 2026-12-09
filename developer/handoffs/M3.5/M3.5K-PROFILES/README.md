# M3.5K-PROFILES — Recover and Formalise the Six Instrument Profiles

**Status:** Developer task brief — ready for work  
**Date:** 9 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Baseline branch:** `working/m3-5k-instrument-profiles-2026-12-09`  
**Baseline commit:** `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3`  
**Return version:** R1  
**Work type:** Source recovery, curriculum documentation, traceability; no runtime implementation.

## 1. Objective

Recover any existing authoritative six-instrument profile specifications from repository history and available project artefacts. If no authoritative specification set is found, produce a controlled, evidence-based draft profile set for:

1. Ukulele
2. Guitar
3. Piano
4. Bass
5. Harmonica
6. Harmonium

Do not recreate the six syllabus curricula from scratch. The repository already contains six dated syllabus configurations and six instrument modules. Profiles must describe the instrument identity, musical/technical model, scope and curriculum boundaries that make those existing curricula distinct and coherent.

The deliverable is a six-profile specification pack with explicit source traceability and an uncertainty/decision register, returned for independent Architect review and Product Owner approval.

## 2. Mandatory source files — read all

All paths below are pinned to baseline commit `e7ddd48f9e4486e353786dc99b78e80cc98ac9f3`, unless a historical ref is explicitly stated.

### A. Governing decisions and architecture — authoritative

- `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md` — approved M3.5J outcomes and Architect delegation boundaries.
- `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv` — 26 approved Product Owner decisions.
- `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md` — M3.5K scope, profile requirements and exclusions.
- `docs/m3.5/M3_5K_INSTRUMENT_PROFILE_SOURCE_AUDIT.md` — prior audit of profile-source availability; verify its findings against the pinned files.
- `docs/governance/DEVELOPER_GITHUB_WORKFLOW.md` — mandatory handoff/return protocol.
- `docs/governance/ACCEPTED_ARTIFACT_ARCHIVAL_POLICY.md` — branch-first preservation and publication rules.
- `GITHUB_PUBLICATION_GOVERNANCE.md` — publication authority and restrictions.

### B. Existing curriculum configurations — primary evidence, not automatically PO-approved profile documents

- `packs/syllabus.json` — Ukulele (generic filename; inspect content to verify).
- `packs/syllabus_guitar.json`
- `packs/syllabus_piano.json`
- `packs/syllabus_bass.json`
- `packs/syllabus_harmonica.json`
- `packs/syllabus_harmonium.json`

### C. Existing instrument source modules — primary technical/runtime evidence

- `src/instruments/registry.js`
- `src/instruments/ukulele.js`
- `src/instruments/guitar.js`
- `src/instruments/piano.js`
- `src/instruments/bass.js`
- `src/instruments/harmonica.js`
- `src/instruments/harmonium.js`

### D. M3.5 curriculum evidence — contextual; preserve source statuses

- `docs/m3.5/M3_5K_READ_ONLY_HANDOFF.md`
- M3.5E v2 source package (where present in project artefacts): `INSTRUMENT_COMPETENCY_DISPOSITION_REGISTER.csv`, `INSTRUMENT_PROFICIENCY_STANDARDS.csv`, `TAXONOMY_COUNT_RECONCILIATION.md`, `TEACHABILITY_MEASURABILITY_GATE.md`, `EVIDENCE_AND_RELIABILITY_REVIEW_PROTOCOL.md`.
- M3.5G return: `M3_5G_TEACHING_ASSESSMENT_TRACE.csv`, `M3_5G_ACTIVITY_ID_CATALOGUE.csv`, `M3_5G_ASSESSMENT_TASK_CATALOGUE.csv`, `M3_5G_COMPETENCY_GAP_REGISTER.csv`.
- M3.5I-R1 return: `M3_5I_R1_105_COMPETENCY_CLASSIFICATION_TRACE_MAP.csv`, `M3_5I_R1_16_MODALITY_EXCEPTION_REGISTER.csv`, `M3_5I_R1_ESSENTIAL_B_FUTURE_EXCEPTION_REGISTER.csv`, `M3_5I_R1_CANONICAL_17_GAP_TRACKER.csv`.

If any contextual package is not accessible from the repository or the provided project artefacts, record it as unavailable. Do not invent its rows or substitute this brief for source inspection.

## 3. Historical recovery search — do this first

Search repository paths, branches, tags, commit history and available M3.5 handoff/return artefacts for any earlier six-instrument profile documents, profile IDs, approval records or profile matrices. Search terms should include instrument profile, profile specification, instrument identity, UKU, GTR, PNO, BAS, HMC, HMD, harmonium, harmonica, bass, piano, guitar and ukulele.

For each candidate, record exact path/ref/commit, file checksum where practical, author/status/provenance and whether Product Owner approval is evidenced. Distinguish:
- approved canonical profile;
- accepted but superseded profile;
- working draft;
- syllabus/runtime config;
- assistant-generated proposal or summary.

Do not relabel a syllabus JSON or source module as an approved profile document. If an authoritative approved six-profile set is found, preserve it and report gaps; do not overwrite it with a new interpretation.

## 4. Known Product Owner constraints and approved decisions

The following are established project decisions; preserve them:

- Six instruments are equally supported: Ukulele, Guitar, Piano, Bass, Harmonica and Harmonium.
- Each instrument has an independent curriculum, progress record and capstone; instrument-specific proficiency does not transfer automatically.
- Common musicianship definitions may be shared only where competency and evidence genuinely match.
- Eight core instrument-proficiency levels remain distinct from musical-role pathways and genres/traditions.
- Existing learner-facing level labels are: **Novice, Apprentice, Rhythm Player, Groove Specialist, Band Player, Worship Leader, Worship Arranger, Maestro**. Do not replace these with Trinity grades or other external grade labels. External frameworks are benchmarks, not copied syllabi.
- One preferred interpretation is used within each defined curriculum context; do not impose one tradition across all instruments.
- Practical playing is the primary context for integrated theory, aural skills, listening and notation.
- Preserve instrument/tradition authenticity.
- Specific profile constraints already recorded:
  - **Harmonium:** Indian orientation.
  - **Harmonica:** initial instrument is 10-hole C diatonic.
  - **Bass:** standard four-string bass.
  - **Guitar:** unified guitar profile (do not split acoustic/electric profiles without approval).
- Existing curriculum/source files show distinct instrument models and must be inspected rather than inferred from generic instrument descriptions.
- AI Coach may personalise teaching sequence, pace and explanation, but cannot change standards, award mastery or override deterministic assessment.
- Practice time, repetitions and lesson completion are not mastery evidence.
- Do not promote any competency to Ready, active mandatory progression or capstone prerequisite by inference. Only Ready competencies may be considered for mandatory progression and then only with explicit Product Owner approval.
- Preserve the 41 common and 64 instrument-specific competency IDs. No silent merge, deletion, renumbering or reclassification.
- Keep essential/supporting/optional distinct from Ready/Provisional/Future maturity.

## 5. Required profile content

Create one profile document per instrument and a consolidated comparison/index. Each profile must cover the following fields. For each field, label it **Approved**, **Source-observed**, **Proposed**, **Unresolved**, or **Not applicable** and cite exact source paths/IDs.

1. Stable profile ID and display name. Use existing established IDs if found; do not invent a replacement namespace if authoritative IDs exist.
2. Instrument family and playing mechanism.
3. Configuration assumptions (strings/holes/keys, tuning/key, range) exactly as evidenced by current source. Separate current runtime implementation from broader instrument variants.
4. Initial learner-facing instrument choice and supported scope.
5. Core technique vocabulary and technique boundaries.
6. Pitch, chord, scale and melodic model.
7. Rhythm/timing model and instrument-specific rhythmic distinctions.
8. Notation/representation model (staff, tab, sargam, blow/draw, etc.).
9. Role in ensemble/accompaniment and solo contexts as supported by the curriculum.
10. Curriculum progression identity across the eight existing levels; use current labels and summarise the evidenced skill progression without inventing new level outcomes.
11. Assessment modality and what the current implementation can/cannot validly assess. Explicitly distinguish source/runtime capability from desired future assessment.
12. Repertoire/tradition scope evidenced in packs and syllabus; mark proposed expansions as proposed.
13. Required instrument-specific capstone/performance context, only where supported; otherwise unresolved.
14. Dependencies, gaps, risks, and decisions requiring Product Owner approval.
15. Crosswalk to existing instrument-specific competency IDs and relevant common musicianship IDs. Preserve every ID and its current status.

The consolidated matrix must compare all six profiles across these fields and expose meaningful differences; it must not flatten them into one generic guitar-like curriculum.

## 6. Important source-specific observations to verify, not blindly copy

The source modules and syllabus files appear to distinguish:
- Ukulele: four-string chord/strum and fingerpicking model.
- Guitar: six-string open/barre chord, strumming and fingerstyle model.
- Piano: two-hand keyboard, sustain/pedal, inversions, grand-staff model.
- Bass: standard E1-A1-D2-G2 four-string, root/fifth/octave pocket and bass-clef model.
- Harmonica: 10-hole C diatonic blow/draw and hole-tab model.
- Harmonium: Indian-oriented free-reed keyboard, movable-Sa Sargam and Western notation modes, bellows sustain/comping model.

These are source-observed starting points only. Confirm against the pinned modules and syllabus content. Do not treat these summaries as substitutes for the source files.

## 7. Deliverables

Place all R1 outputs under:

`developer/returns/M3.5/M3.5K-PROFILES/R1/`

Required:
- `README.md` — summary, provenance, baseline, findings and limitations.
- `PROFILE_RECOVERY_REGISTER.csv` — every candidate found/rejected and why.
- `PROFILE_UKULELE.md`
- `PROFILE_GUITAR.md`
- `PROFILE_PIANO.md`
- `PROFILE_BASS.md`
- `PROFILE_HARMONICA.md`
- `PROFILE_HARMONIUM.md`
- `SIX_INSTRUMENT_PROFILE_COMPARISON.csv`
- `PROFILE_COMPETENCY_CROSSWALK.csv`
- `PROFILE_DECISIONS_AND_GAPS.md`
- `SOURCE_TRACEABILITY.csv`
- `TEST_REPORT.md`
- `CHANGED_FILES.csv`
- `SHA256SUMS.txt`

If authoritative profiles are recovered, include exact recovered files unchanged and add a separate recovery report; do not rewrite their contents.

## 8. Acceptance criteria

- Historical recovery search is evidenced and reproducible.
- All six profiles are present or explicitly marked missing with reason.
- Every material statement is traceable to an exact source path and, where practical, JSON key, module constant or competency ID.
- Approved decisions are separated from source observations, proposals and unresolved questions.
- No unsupported tuning/range/configuration assumptions are presented as universal instrument facts.
- No new competencies, mastery rules, assessment thresholds, level labels, gates or capstone requirements are invented.
- No changes to existing syllabus JSON, instrument modules, application code, schemas, database or migrations.
- All 105 competency IDs and their statuses are preserved; crosswalk does not silently alter them.
- All missing sources and unresolvable decisions are clearly listed.
- Checksums and changed-file inventory are complete and consistent.

## 9. Permissions and exclusions

**Allowed:** read repository and history; create profile documentation and CSV registers in the specified return folder; commit documentation-only return to the task branch if GitHub write access is authorised.

**Not allowed:** edit runtime code or existing syllabus JSON; change competency IDs or definitions; promote competencies to Ready/mandatory; change proficiency standards or evidence thresholds; define new capstone gates; add song/arrangement content; clear copyright; change schema/database; run migrations; deploy; activate production features; commit to `main`; merge or promote the branch.

If the developer cannot write to GitHub, return a complete ZIP/patch with the exact folder structure and all manifests. Do not claim the return is on GitHub.

## 10. Return instructions

Preferred developer branch: `developer/M3.5/M3.5K-PROFILES`.

Return path: `developer/returns/M3.5/M3.5K-PROFILES/R1/`.

Report:
- exact baseline commit used;
- any historical profile source paths/commits recovered;
- developer branch and commit SHA (if committed);
- every changed/added/deleted file;
- tests/validation commands and results;
- unresolved Product Owner decisions;
- ZIP SHA-256 if returning an archive.

The Architect will independently review the return. Developer completion is not Product Owner acceptance and does not authorise merge to main.
