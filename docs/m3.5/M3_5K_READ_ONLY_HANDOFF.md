# M3.5K — Curriculum Framework Consolidation and Publication Readiness
**Work type:** Read-only consolidation/readiness review. **Repository:** Tortoi-ship-it/qcoach-studio. **Target:** main.
**Source parent baseline:** ceb706bff70436636abb90575ce77bc4df7d8dda. **Application source changes:** prohibited. **Developer GitHub writes:** prohibited.

## Purpose
Consolidate approved M3.5 competency architecture, Product Owner decisions, evidence trace and level standards into a consistent, traceable framework package. Discovery/documentation/readiness only.

## Inputs
1. docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv
2. docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md
3. M3.5A–I discovery and accepted return records supplied by Product Owner/Architect.
4. M3.5G 105-row teaching/assessment trace and 17-gap register.
5. M3.5I-R1 105-row classification/level map and corrected exceptions.
6. M3.5E v2 48 standards and teachability/measurability gate.
7. Six instrument profiles and 41 explicitly enumerated common competency IDs.
8. Actual source contracts, especially src/core/assessment-contracts.js, and current syllabus structures.
If an input package is unavailable for inspection, record it as unavailable. Do not invent its contents or substitute stale summaries for source rows.

## Required work
- Reconcile 105 unique IDs: 41 common + 64 instrument-specific. No silent merges, deletions, renumbering or count corrections.
- Reconcile all 48 instrument × canonical level standards.
- Join every competency to actual M3.5G teaching/assessment trace fields; preserve source IDs, statuses and construct-validity evidence.
- Apply M3.5I-R1 classifications and exception dispositions; preserve 16 modality exceptions and 19 essentiality/maturity exceptions.
- Keep essential/supporting/optional distinct from Ready/Provisional/Future maturity.
- Do not promote any competency to Ready/active or mandatory by inference.
- Preserve introduced/practised/demonstrated progression, historical achievement semantics and competency-specific evidence rules.
- Preserve deterministic mastery authority; Coach remains advisory. Practice activity is not mastery evidence.
- Preserve instrument authenticity, Harmonium Indian orientation, initial 10-hole C diatonic Harmonica and standard four-string Bass.
- Keep song rights/arrangements out of scope; M6.7/M6.8/M6.9 govern those gates.
- Reconcile accepted M3.3C.1-R1 against actual main source. It is not verified as published. Do not apply code changes.

## Deliverables
1. Canonical competency register (105 IDs). 2. Canonical 48-row level standards. 3. Common musicianship taxonomy. 4. Six instrument profiles. 5. Competency-to-teaching/assessment trace. 6. Essential/supporting/optional classification. 7. Ready/Provisional/Future maturity register without inferred promotions. 8. Evidence and capstone-readiness policy. 9. Consolidated gaps/decisions. 10. Traceability report and SHA-256 manifest. 11. Architect review report.

## Acceptance criteria
- Exactly 105 unique IDs and 48 instrument × level standards rows.
- All 105 rows join to actual M3.5G fields or are explicitly marked unavailable; no placeholder joins.
- Preserve all M3.5I-R1 exceptions.
- Essentiality is not conflated with maturity or gate eligibility.
- No competency becomes active/Ready or mandatory without explicit Product Owner approval.
- No code, schema, migration, deployment, rights, billing or production change.
- All generated files have verified SHA-256 entries; disclose unavailable evidence.

## Exclusions
No competency gates, capstone unlock logic, curriculum runtime, adaptive Coach sequencing, rubric changes, audio calibration, new song/arrangement content, rights clearance, migrations or production activation.

Return the package and QA report to the Architect. Material policy/competency changes return to Product Owner. No GitHub commit or deployment is authorised for the developer.
