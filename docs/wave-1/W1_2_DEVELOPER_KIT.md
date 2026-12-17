# QCoach Studio — W1.2 Developer Preparation Kit

**Document ID:** QCS-W1.2-DEVKIT-001  
**Revision:** 0.9 — preparation draft  
**Date:** 17 December 2026  
**Status:** PREPARED FOR PRODUCT OWNER REVIEW — NOT AUTHORISED TO START  
**Repository:** https://github.com/Tortoi-ship-it/qcoach-studio  
**Branch:** main  
**Controlling plan:** docs/wave-1/WAVE_1_DELIVERY_PLAN.md  
**Predecessor:** W1.1 Shared Foundations & Provenance — R2 accepted with conditions; complete implementation publication and final baseline verification remain an entry gate.

## 1. Purpose and entry gate

W1.2 is intended to establish assessment validity and audio-reliability foundations for Wave 1 Ukulele and Guitar. It must correct the two known runtime/curriculum alignment defects identified by W1.1 R2 and produce evidence that Wave 1 assessment tasks route to valid, instrument-appropriate evidence pathways.

**This kit is a preparation draft, not a start authorisation.** Before any implementation:
1. Architect/Owner must confirm that all accepted W1.1 R2 implementation files are present on current main.
2. Confirm the final W1.1 implementation commit and exact tree.
3. Confirm clean clone succeeds and historical malformed entry is absent while its original Git blob SHA remains preserved at the approved archive path.
4. Confirm the W1.1 validator, traceability JSON, shared metadata, scripts and tests are present and match the accepted R2 return.
5. Record the verified commit in this kit and replace Revision 0.9 with an approved executable revision.
6. Obtain explicit Product Owner approval of W1.2 scope before the developer begins.

If any precondition fails, STOP and return a concise blocker report. Do not reconstruct or invent W1.1 files.

## 2. Current known W1.2 problem statements

W1.1 R2 records the following as deferred:
- Sight-reading runtime routing defects involving `drill-sr-treble` and `drill-sr-rhythm-keys`.
- Guitar Unit 1 capstone-pool alignment issue: `mile-1` F-Major mismatch.
- Assessment validity and audio-reliability work remains a Wave 1 dependency.

These are investigation leads, not permission to change curriculum authority, competency definitions, scoring thresholds or progression policy. Verify each defect against current source before editing.

## 3. Proposed bounded work packages

### WP1 — Assessment task-routing audit and correction
- Trace each affected drill/task ID from catalogue/registry through Learn/Stage launch, task selection, assessment contract, evidence collector and result persistence.
- Determine whether the two sight-reading IDs route to the intended task type, instrument, clef/rhythm construct, modality and assessment contract.
- Fix only demonstrated routing defects; no unrelated refactoring.
- Add regression tests for correct route selection and invalid/missing route rejection.
- Confirm no exam-pool selector can substitute an unverified song or arrangement into a progression/milestone assessment.

### WP2 — Guitar Unit 1 capstone-pool alignment
- Inspect the authoritative Guitar syllabus, milestone definition, capstone pool, chord/tonality requirements and all selectors/consumers.
- Reproduce the reported `mile-1` F-Major mismatch.
- Produce a source-grounded discrepancy report and a proposed resolution.
- Do not assign a capstone competency contribution or make a song a required capstone.
- Do not claim any arrangement is verified or rights-cleared.
- Implementation is permitted only if the correction is a deterministic data/selector consistency fix within existing approved curriculum authority. If the intended musical requirement is ambiguous, STOP for Architect musical-content research and Product Owner decision.

### WP3 — Assessment construct and modality audit
- Inventory every Wave 1 Ukulele/Guitar task and its declared construct, modality, evidence source, contract, confidence/quality limits and fallback.
- Reconcile with the 105 approved FW-07 competencies and W1.1 traceability overlay.
- Preserve all unmapped/exception rows and explicit gaps; do not infer mappings.
- Identify microphone-only scoring where the construct requires physical technique, expressive intent, ensemble behaviour, ornamentation or tradition interpretation unsupported by the approved modality register.
- Recommend safe alternatives (self-report, teacher review, structured evidence, or non-scored practice) without activating them as mastery gates.

### WP4 — Audio pipeline reliability and confidence handling
- Audit capture lifecycle, permissions, device/browser support, sample-rate handling, clipping/noise/silence detection, pitch/frequency estimation, confidence calculation, latency, interruption/retry and error-state UX.
- Verify instrument-specific frequency ranges against authoritative instrument profiles and assessment contracts. Report discrepancies before changing ranges.
- Automatic assessment remains default. Request calibration only when confidence is insufficient and only through an already approved calibration pathway.
- Do not repeatedly request calibration; document a single retry and a reasoned time/drift-based future approach if applicable.
- Do not create numeric acceptance thresholds unless already approved by the Product Owner and supported by the relevant evidence.
- Do not claim calibrated accuracy from synthetic/unit tests alone.

### WP5 — Evidence, test coverage and readiness report
- Unit tests for every corrected route, contract mismatch, invalid evidence path and confidence/error state.
- Regression test for exam/milestone selection not drawing unverified or unsuitable catalogue arrangements.
- Browser/device test matrix for supported Android and desktop browser configurations where available; clearly separate simulated tests from physical-device evidence.
- Document untested browser/device combinations and known limitations.
- Produce a per-task assessment validity matrix, defect register, evidence index and recommendation for the next gate.

## 4. Hard exclusions and controls

No authority is granted by this preparation kit to:
- Promote any competency to Ready or change the 105 approved competency IDs, roles, levels, modalities, eligibility or maturity.
- Activate assessments, mastery, progression, readiness or capstone gates.
- Assign any capstone competency contribution; all remain UNASSIGNED unless separately approved.
- Invent or substitute musical content, notation, fingering, chords, rhythm, melodies, exercises, songs, arrangements or pedagogy. The Architect owns musical research and supplies production-ready musical content packs where needed.
- Claim song rights clearance or arrangement verification.
- Add or change numeric audio/scoring/calibration thresholds without explicit approval.
- Collect audio/device telemetry or personal data beyond already approved contracts.
- Execute physical T0/CAL-01 pilot or collect device/audio data under this kit. Any such work requires a separate explicit activation instruction, protocol and evidence controls.
- Change production Supabase schema, grants, RLS, scheduler, billing, checkout, live entitlements, production deployment or public release.
- Implement Piano, Bass, Harmonium or Harmonica instrument-specific functionality.
- Upgrade dependencies, alter lockfiles, perform broad refactors or generate unrelated artwork/content.

## 5. Architect-owned musical-content responsibility

If investigation establishes that a correction depends on musical interpretation, the developer must not decide it. The developer returns:
- exact source paths and conflicting data;
- affected stable IDs and runtime consumers;
- the musical question requiring resolution;
- minimal reproduction and test evidence.

The Architect researches and specifies the correct musical/pedagogical answer, including provenance and rights/arrangement status where relevant, then issues a versioned content/integration pack. Developer integrates that exact pack. Refer to `docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md`.

## 6. Required developer return

Return a ZIP only; do not commit, push, create a PR or alter GitHub:
1. Executive report and exact starting commit.
2. Preflight W1.1 baseline verification with paths and hashes.
3. Task-routing graph and affected stable-ID inventory.
4. Before/after defect reproduction and root-cause analysis.
5. Source diffs and complete changed-file inventory.
6. Assessment construct/modality matrix for Wave 1 tasks.
7. Audio reliability audit and device/browser matrix.
8. Tests added, commands, raw logs and exit codes.
9. Security/privacy/data-change declaration.
10. Rollback notes and unresolved issues.
11. SHA-256 manifest for every payload file.
12. Clear split between developer-executed tests and any Architect-executed verification.

## 7. Stop conditions

Stop immediately and report if:
- W1.1 implementation baseline is incomplete or differs from accepted R2.
- The affected IDs cannot be traced end-to-end.
- A fix requires changing an approved competency mapping, modality, capstone assignment, scoring threshold or progression rule.
- Musical intent is ambiguous or requires new musical content.
- A route could select an unverified/uncleared arrangement for assessment or progression.
- A proposed audio reliability claim lacks empirical evidence.
- A change requires new data collection, production permissions/schema, paid services or external APIs.

## 8. Acceptance criteria (proposed; pending PO approval)

- W1.1 entry gate independently verified and exact SHA recorded.
- Both sight-reading IDs have explicit, tested, correct end-to-end routes or are safely disabled from scored/progression contexts pending correction.
- Guitar Unit 1 mismatch reproduced, resolved only within existing authority, and regression-tested; otherwise returned as a documented decision request.
- Wave 1 task-to-construct-to-modality-to-evidence traceability is complete or explicitly exception-labelled.
- No unsupported microphone-only construct scoring is introduced.
- Automatic assessment remains default; no unapproved calibration or scoring thresholds.
- No competency maturity, mastery, readiness, progression or capstone authority changed.
- Developer return is reproducible, checksum-complete and suitable for independent Architect QA.

## 9. Publication and authority

This document is Revision 0.9 preparation material. It does not authorise developer implementation. A later approved revision must identify the exact verified W1.1 main commit, approval record, scope and acceptance criteria. Developer must fetch current main at start and stop if it differs from the recorded baseline without Architect reconciliation.
