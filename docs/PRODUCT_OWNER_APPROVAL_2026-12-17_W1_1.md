# Product Owner Approval — W1.1 Shared Foundations & Provenance

**Record ID:** QCS-PO-2026-12-17-W1.1-01  
**Decision date:** 17 December 2026  
**Decision:** APPROVED  
**Milestone:** W1.1 — Shared Foundations & Provenance  
**Wave:** Wave 1 — Ukulele + Guitar  
**Repository:** `Tortoi-ship-it/qcoach-studio`, branch `main`

## 1. Decision

The Product Owner approves the W1.1 milestone and its bounded developer handoff as defined in `docs/wave-1/W1_1_DEVELOPER_KIT.md`.

W1.1 may modify application/repository files only within the approved scope and subject to the sequence, restrictions, acceptance criteria and return requirements in that kit.

## 2. Approved scope

1. Reproduce the reported malformed root-entry / clean-clone failure from a fresh clone, capture exact path/error evidence, and implement a non-destructive repository-hygiene correction only after the evidence and preservation checks pass.
2. Complete QCD-00 source provenance and checksum reconciliation for the Wave 1 source corpus.
3. Normalise shared syllabus/manifest metadata and validation contracts while preserving six-instrument compatibility and existing content semantics.
4. Add explicit Wave 1 competency traceability for Ukulele and Guitar drills/learning items against the approved FW-07 mapping overlay, with validators and tests.
5. Prepare QCD-23 Grade 1/Grade 6 standards mapping proposals as review artefacts only; do not activate them.

## 3. Explicit boundaries

This approval does not authorise:
- Ready promotion, assessment activation, scoring/rubric changes, mastery gates, progression changes, capstone assignment or competency maturity/eligibility changes.
- Changes to approved role/level/candidate-modality mappings or silent alteration of any of the 105 competency IDs.
- Production microphone calibration, numeric T0 thresholds, audio/device data collection or physical pilot execution.
- Song rights clearance, arrangement verification claims, catalogue substitution or use of unverified songs as validated assessment content.
- Production database/Supabase migrations, live entitlements, billing, checkout, payment provider integration, production deployments or public release.
- Wave 2/3 instrument-specific implementation.
- Unrelated refactoring, dependency upgrades, formatting sweeps or broad redesign.

## 4. Execution sequence

W1.1 is sequentially gated:
- **Checkpoint 1:** clean-clone reproduction and repository-hygiene correction.
- **Checkpoint 2:** QCD-00 provenance inventory and checksum reconciliation.
- **Checkpoint 3:** shared metadata/schema normalisation and six-instrument compatibility validation.
- **Checkpoint 4:** Ukulele/Guitar competency traceability and validators.
- **Checkpoint 5:** QCD-23 mapping proposal pack and final regression/evidence return.

Do not begin a later checkpoint if the preceding checkpoint has a blocking failure. Any material scope expansion must return to the Product Owner.

## 5. Governing records

- W1.1 developer kit: `docs/wave-1/W1_1_DEVELOPER_KIT.md`
- Wave 1 plan: `docs/wave-1/WAVE_1_DELIVERY_PLAN.md`
- W1.0 architect disposition: `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`
- FW-07 approved mappings: `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv`
- Competency backlog: `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md`

## 6. Acceptance authority

The developer return is subject to independent architect QA. W1.1 completion does not mean Wave 1 is release-ready and does not pass G1–G10. The Architect must report exact changed files, tests, evidence, remaining gates and a disposition. The Product Owner retains final authority over scope and release.

**Approved by:** Product Owner, through explicit approval in the QCoach Studio architect conversation on 17 December 2026.
