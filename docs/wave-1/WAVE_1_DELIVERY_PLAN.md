# QCoach Studio — Wave 1 Delivery Plan

**Document ID:** QCS-W1-PLAN-001  
**Revision:** 1.7  
**Date:** 29 December 2026  
**Status:** Product Owner approved planning baseline; W1.2 R11 accepted with qualification as interim implementation; Wave 1 remains NOT_READY  
**Approval record:** [QCS-PO-2026-12-17-W1-01](../PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md)  
**Controlling programme plan:** [DEVELOPMENT_PLAN.md](../../DEVELOPMENT_PLAN.md), Revision 3.14

## 1. Objective

Deliver the first complete, end-to-end QCoach instrument experience for Ukulele and Guitar. A learner must be able to select an instrument, follow a coherent learning pathway, practise, receive meaningful and bounded feedback, demonstrate skills through valid assessment, retain progress, use the relevant product destinations and access only released/entitled capabilities.

Wave 1 is the first release wave, not a declaration that the six-instrument programme is complete.

## 2. Approved sequence

| Order | Workstream | Purpose |
|---|---|---|
| W1.0 | Baseline and Readiness Audit | Read-only source reconciliation and gap classification |
| W1.1 | Shared Foundations and Provenance | Reusable six-instrument-compatible foundations; source traceability |
| W1.2 | Assessment Validity and Audio Reliability | Wave 1 task routing, T0 evidence and instrument-specific validity |
| W1.3 | Curriculum and Learning Pathways | Complete Ukulele/Guitar teaching, practice and assessment pathways |
| W1.4 | Product Experience Integration | Integrate Learn, Songs, Stage, Tuner, Coach and learner state |
| W1.5 | UAT and Release Candidate | Independent QA, device testing, UAT and defect closure |
| W1.6 | Commercial Readiness and Release Decision | Verify entitlement readiness and obtain separate release approval |

Dependencies may permit workstream overlap after W1.0. The architect must document dependency and critical path. Do not start Wave 2 instrument-specific delivery before Wave 1 acceptance.

## 3. Scope

### 3.1 Included
- Ukulele and Guitar only for instrument-specific learner-facing delivery.
- Shared platform foundations designed for all six instruments, built once.
- Common competency pathway elements where appropriate, with Wave 1 demonstrations implemented first.
- Curriculum, lessons, practice, challenge, exam-pool and assessment-task mapping.
- Construct-aligned evidence capture, task routing, validation and clear confidence limitations.
- Learn, Songs, Stage and Tuner integration; Tuner support is relevant to Ukulele and Guitar.
- Coach integration that respects deterministic assessment and mastery boundaries.
- Guest-local and signed-in account-scoped behaviour, progress and entitlement readiness.
- Song arrangement verification and rights clearance as separate evidence requirements.
- Analytics, automated tests, device testing, UAT, support and release-readiness evidence.

### 3.2 Excluded
- Piano, Bass, Harmonium and Harmonica instrument-specific curriculum, assessment, content or UX delivery.
- Changes to the approved 105 competency mappings, maturity/eligibility states, modality register or source-gap statuses without explicit approval.
- Ready promotion, assessment activation, mastery/progression gate activation or capstone assignment without separate approval.
- Calibrated acoustic claims, production microphone calibration profiles or new thresholds without approved physical evidence and approvals.
- Rights clearance by inference; use of unverified/uncleared songs as mastery or capstone requirements.
- Live checkout, payment collection, provider integration, billing activation or production entitlement activation.
- Production Supabase migrations, grants, scheduler activation, data-collection expansion or app-store/public release without separate approvals.

## 4. QCD portfolio slice

Use `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1 as the controlling gap portfolio. Wave 1 slices: QCD-00, QCD-01, QCD-02, QCD-06, QCD-07, QCD-08, QCD-09, QCD-10, QCD-11, QCD-12, QCD-13, QCD-16, QCD-17, QCD-18, QCD-19, QCD-20, QCD-21, QCD-22 and QCD-23. Each package requires a bounded handoff, source paths, dependencies, acceptance criteria and evidence. A first-wave slice does not close the package for later instruments.

Deferred to later waves: QCD-03 and QCD-15 (Bass); QCD-04, QCD-05 and QCD-14 (Harmonica). Preserve the full backlog and all later-wave work.

## 5. Acceptance gates

| Gate | Required evidence |
|---|---|
| G1 Curriculum | Complete, traceable Ukulele and Guitar pathways; no invented competency authority |
| G2 Content | Lessons/practice/arrangements reviewed; rights and arrangement status explicit |
| G3 Assessment | Construct-aligned tasks, correct modality/routing, evidence and instrument-specific validation |
| G4 Progression | Existing deterministic rules respected; no unauthorised Ready/mastery/capstone/gate changes |
| G5 Learner Experience | Learn, Songs, Stage and Tuner journeys complete and tested for both instruments |
| G6 Coach | Instrument-aware qualitative support; no override of deterministic assessment |
| G7 Platform | Guest and signed-in isolation, persistence, profiles and entitlement checks |
| G8 Quality | Regression, device coverage, accessibility/usability checks, defect disposition and independent QA |
| G9 Governance | Applicable legal, privacy, security, rights, operational and support approvals evidenced |
| G10 Product Owner | Product Owner UAT and explicit release approval |

A wave cannot pass because screens or content records exist. Every applicable gate needs evidence and a recorded disposition.

## 6. Critical constraints

- The M3.5 audit snapshot is 69 Provisional, 36 Future, zero Ready; preserve until source-grounded reconciliation.
- 16 modality exceptions remain unassessed/Future; 12 standards lack demonstrated-by-grade competency mapping; 221 songs remain arrangement_unverified.
- Twelve rubric families remain provisional pending empirical calibration/reliability evidence.
- Physical T0 decisions DEC-T0-PHYS-01..04 approve a limited non-calibrated exploratory pilot only; proposed numeric thresholds remain unapproved; production calibration profile creation remains blocked.
- Do not use microphone-only scoring for physical technique, expressive intent, ensemble behaviour, ornamentation or musical-tradition interpretation where the modality register does not support it.
- Rights, arrangement verification and mastery validity are distinct. No song is cleared by presence in the catalogue.
- M6 readiness remains NOT_READY; Wave 1 does not waive M6 gates.
- Commercial tier direction is Free, Plus Single, Plus Duo and Plus All Instruments. Prices, switching, proration and All Instruments sale timing remain open. No live billing/checkout is authorised.

## 7. W1.0 output and transition

W1.0 is read-only. Its report must include:
1. Exact `main` HEAD and baseline identification.
2. Repository inventory and exact paths inspected.
3. Ukulele/Guitar profile, syllabus, competency, lesson, drill, challenge and exam-pool status.
4. Assessment contracts, task routing, audio/mic pipeline, pitch ranges and evidence limitations.
5. Learn/Songs/Stage/Tuner and Coach integration status.
6. Progression, readiness, achievements, persistence and guest/signed-in isolation status.
7. Song catalogue, arrangement and rights status.
8. Existing test inventory, tests executed, results and untested areas.
9. Complete gap register with severity, dependencies, evidence, proposed owner/work package and recommendation.
10. Proposed bounded W1.1+ developer milestones and critical path.

Classify every relevant item as: COMPLETE_AND_EVIDENCED; IMPLEMENTED_NEEDS_REMEDIATION; PARTIAL; NOT_IMPLEMENTED; BLOCKED_EVIDENCE_OR_APPROVAL; NOT_REQUIRED_WAVE_1. Cite repository paths and test/report evidence for every classification. Do not infer completeness.

## 8. W1.1 approval and execution

W1.1 Shared Foundations & Provenance is approved under record [QCS-PO-2026-12-17-W1.1-01](../PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md). The controlling developer handoff is [W1.1 Developer Kit](W1_1_DEVELOPER_KIT.md). Its gated sequence is: (1) clean-clone reproduction and non-destructive repository hygiene; (2) QCD-00 provenance/checksum inventory; (3) shared metadata/schema normalisation; (4) Ukulele/Guitar competency traceability and validators; (5) review-only QCD-23 mapping proposals. No later checkpoint may proceed through a blocking failure. W1.1 does not pass G1–G10 or authorise W1.2, Wave 2/3, production operations, assessment/progression activation, rights clearance or billing.

## 9. Release governance

Developer implementation returns require checksum/inventory validation, independent architect review, regression evidence and a recorded acceptance disposition. Product Owner approval is required for scope changes, new data collection, production operations, external paid services, rights decisions, progression authority and public release. Each material decision and accepted milestone must be archived on GitHub `main`.


## 10. W1.1 R2 Architect QA disposition — 17 December 2026

W1.1 R2 is **ACCEPTED WITH CONDITIONS** under [Architect QA Disposition R2](W1_1_ARCHITECT_QA_DISPOSITION_R2.md). The targeted WP-A validator, WP-B repository hygiene and WP-C kit-reference corrections are accepted. Developer-reported 329/329 Node tests are documented as developer-executed; Architect did not independently rerun the full suite or clean clone. The Product Owner authorised publication on 17 December 2026. WP1 malformed-entry relocation is published at `main` and the original Git blob SHA is preserved at the approved archive path. The remaining R2 source/pack/test payload remains unpublished because the available GitHub write connector cannot ingest the materialised ZIP/local-file bytes; full W1.1 implementation publication is therefore incomplete. QCD-23 proposals remain review-only pending Product Owner decision. W1.2 preparation kit Revision 0.9 is published at [W1.2 Developer Kit](W1_2_DEVELOPER_KIT.md), but implementation remains unauthorised. Wave 1 remains NOT_READY and G1–G10 are not passed.


## 11. W1.1 R2 implementation publication verified — 17 December 2026

All ten original W1.1 R2 changed files have been uploaded to GitHub `main` and verified at their specified paths. Each Git blob SHA exactly matches the original accepted R2 payload. Latest publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`. W1.2 Developer Kit Revision 0.9 is published as preparation material only; W1.2 implementation is not started and requires explicit Product Owner approval. Fresh remote clone and independent Architect full-suite rerun remain outstanding. W1.1 ACCEPT WITH CONDITIONS does not pass G1–G10 or make Wave 1 release-ready. Wave 1 remains NOT_READY.


## 12. W1.2 implementation approval — 17 December 2026

The Product Owner has authorised W1.2 implementation under `W1_2_DEVELOPER_KIT.md` Revision 1.0. Approval record: `PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. The accepted W1.1 R2 payload is published and hash-verified on `main` (payload commit `04b510ca643ca58ba523cbcfec24098c73defa07`; all ten original changed files matched). Developer must independently fetch current `main`, verify a clean clone and exact R2 hashes, and run the W1.1 validator/targeted tests before editing. Stop on any entry-gate failure. Scope is WP1–WP5 only; all kit exclusions remain binding. Developer return is ZIP only, with no commit/push/PR. W1.2 authorisation does not pass Wave 1 G1–G10 or establish release readiness. Wave 1 remains NOT_READY.


---

## 12. W1.2 R11 disposition and server-backed mastery direction — 29 December 2026

R11 is accepted with qualification as the interim fail-closed client implementation, not final W1.2 closure. Return SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`. Developer-reported full repository regression is 84/84 test files PASS; W1.1 16/16, W1.2 unit 43/43 and R11 browser 4/4. These are developer-reported results, not an independent Architect rerun. The cumulative R11 source overlay is published to GitHub `main` at commit `9e8a0511ae1175d935c5191f84fa5641603b2d91`; see Section 13 and the R11 Source Publication Inventory.

The Product Owner approved DEC-R11-01: server-backed attestation is the target architecture for durable evidence. Additional clarification:
- Learner must already be signed in when the assessment is completed for it to contribute to durable mastery.
- Guest attempts are not retroactively attached after login.
- Submit directly when online; no offline queue or background sync.
- If submission fails, the attempt may be lost and must not count toward durable mastery. Show a clear not-saved message; local formative feedback may still be shown.
- Authentication is necessary, not sufficient. Existing task/rubric, scoring, confidence, mode, assistance, two-demonstration, separate-session and seven-day retention rules remain unchanged.
- Server receipt of a client-calculated score is not proof of musical correctness.

Next work is W1.2-SBA architecture/security design only. No implementation, schema migration, RLS/grant change, Edge Function deployment, production Supabase operation, audio upload/retention, new data collection or release is authorised. Wave 1 remains NOT_READY; G1–G10 remain separate acceptance gates.


## 13. R11 source publication and commercial launch direction — 29 December 2026

The cumulative R7–R11 source/test overlay is published on GitHub `main` at `9e8a0511ae1175d935c5191f84fa5641603b2d91`. The 38-path commit contains 36 source/test files, the original R11 return ZIP and a SHA-256 manifest. Package CRC and 36-file manifest checks passed locally; all source paths and the manifest are present on GitHub. No GitHub Actions runs/status checks were returned. Developer-reported tests remain distinct from independent Architect execution.

The next business objective is a commercially usable Ukulele + Guitar V1. Complete W1.2-SBA design, W1.3 curriculum/pathways, W1.4 product integration, W1.5 UAT/release candidate and W1.6 commercial readiness, coordinating M3, M6.7–M6.9, T0 and M7.0 dependencies. After Wave 1 is live and stable, proceed to Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica. This plan does not itself approve implementation, production operations or launch.
