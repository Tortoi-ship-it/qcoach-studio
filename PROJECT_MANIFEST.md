# QCoach Studio — Project Manifest & Current Repository Snapshot

**Manifest revision:** 4.15  
**Prepared:** 29 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**R11 source publication baseline:** `9e8a0511ae1175d935c5191f84fa5641603b2d91` (later documentation-only commits follow; fetch current `main` for the live HEAD).  
**Latest M6 milestone represented:** M6.6 — Analytics Consolidation & M6 Readiness; separate FW-01 CAL-01 R1.1 software integration is also published  
**M6 programme readiness:** **NOT_READY**  
**Actual CAL-01 integration commit SHA:** `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`.

## 1. Authority and source hierarchy

1. Product Owner explicit decisions and approvals.
2. `DEVELOPMENT_PLAN.md` for forward scope/sequence, subject to Product Owner authority.
3. Milestone-specific accepted reports, decision records and evidence for what was actually delivered.
4. This manifest for the repository snapshot.
5. `ROADMAP.md` for concise sequence/status.
6. `SESSION_HANDOFF.md` for immediate transition instructions.

Historical records are not rewritten to imply stronger acceptance. Distinguish technical acceptance, Owner UAT, specialist approvals, GitHub publication, production activation and release.

## 2. M6.6 publication contents

The `M6_6_EVIDENCE/` directory contains the reviewed M6.6 return evidence: executive reconciliation, baseline/change manifest, 40-row analytics catalogue, lineage/dashboard reconciliation, outcome/evidence matrix, privacy/security/cost/operations review, open-gate register, AC-08 decision paper, proposed decisions, test/evidence matrix, rollback notes and raw logs/checksum record.

The 40-metric classification is 12 supported, 19 supported with limitations, 7 unsupported, 1 not verified and 1 not implemented. Do not promote unsupported metrics to claims or present local previews as trusted server-side reporting.

## 3. Product Owner decisions recorded for M6.6

- **DEC-M65-AC08:** Option 3 approved in principle: dedicated server-owned `public.account_onboarding_status` and a narrowly scoped `SECURITY DEFINER` RPC writer, subject to detailed security/privacy design. No automatic legacy backfill; legacy accounts fail closed until re-completion. Re-onboarding uses `reset_current` while preserving completion history. Required steps: explicit instrument confirmation, 18+ declaration and applicable policy acceptance. Server determines active onboarding/policy versions. The RPC must not be described as proof of a UI walkthrough, legal consent or age verification unless separate authoritative records exist. No schema migration or production implementation is authorised by this decision.
- **DEC-M66-01:** M6 programme status remains **NOT_READY** until outstanding gates close.
- **DEC-M66-02:** Narrow account-deletion inventory/wording correction approved, subject to Privacy review.
- **DEC-M66-03:** Correct three stale README-dependent historical tests by checking preserved historical acceptance records; preserve tests and regenerate checksum manifests.
- **DEC-M66-04:** Retention TTLs remain open for Counsel/Privacy and Security/Ops. No TTL defaults approved.

Account-linked user IDs are pseudonymous personal data, not anonymous or zero-PII. Google sign-in or email possession is not age verification; an 18+ declaration is not identity/age verification.

## 4. Readiness and operational limits

M6 remains NOT_READY. M6.4 gates include Owner UAT; audit-log retention/DSAR treatment; disclosure-ledger retention/reset governance; IAM privilege separation; trusted server-side reporting consumer; live migrations/RPC grants; `pg_cron` registration; and production reporting activation.

M6.1 live retention scheduler verification, M6.2/M6.3 Owner UAT, M6.3 cloud-ingestion qualification and M6.4 Owner UAT remain open where recorded. PostgreSQL/pgTAP and Chromium were not independently rerun in the M6.6 return review.

No production Supabase changes, grants, scheduler activation, reporting activation, account-deletion executor activation, billing, paid services or app-store releases are authorised by this publication.

## 5. Baseline and publication procedure

This manifest is reconciled against GitHub `main` at `cab0bfe8331cb3841ed1d07ca2b358541089db14`, with the CAL-01 application integration separately anchored at `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`. Always fetch current `main` before making changes; do not treat this historical snapshot SHA as the live branch head.

After upload/commit:
1. Record the actual new `main` commit SHA and UTC timestamp here.
2. Verify README, manifest, roadmap and session handoff on GitHub.
3. Verify all files in `UPLOAD_FILE_INVENTORY.txt` are present at their specified paths.
4. Run the documented regression checks in the M6.6 test/evidence matrix; do not infer a passing result from prior logs.
5. Update this manifest in a follow-up commit if the actual SHA is to be recorded. Do not amend or rewrite history.


## M3.5 curriculum and Product Owner decisions — 9 December 2026

M3.5J decisions DEC-M3.5J-01 through DEC-M3.5J-26 are recorded in `docs/m3.5/M3_5J_PRODUCT_OWNER_DECISION_REGISTER.csv`; interpretation and boundaries are in `docs/m3.5/M3_5J_ARCHITECT_DISPOSITION.md`. The working inventory is 105 explicitly enumerated IDs: 41 common and 64 instrument-specific. Preserve all IDs pending explicit Product Owner approval of any merge/removal.

DEC-M3.5J-25 requires a minimum validated foundation followed by controlled iteration. No competency is promoted to Ready/active or mandatory by this commit. The next recommended task at that historical point was M3.5K read-only consolidation; that audit and FW-07 DEC-05 ratification are now complete. Current audit evidence, decisions and QCD development planning are indexed in `docs/m3.5/README.md`. This commit preserves application source at parent `ceb706bff70436636abb90575ce77bc4df7d8dda`; accepted M3.3C.1-R1 source changes are not verified on main. Documentation only; no app source changes.

## 6. FW-01 CAL-01 R1.1 integration snapshot — 17 December 2026

**Integration commit:** `1201175df480fef8e6e0cd8a43aeb084cdaa55c9` (parent `6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`).

Changed app/test paths: `index.html`, `sw.js`, `src/core/mic-readiness-calibration.js`, `tests/fw01_cal01_mic_readiness.test.js`, `tests/m2_ux_migration_and_entitlements.test.js`.

Archived evidence: `developer/returns/FW01/CAL01/R1.1/CAL01_R1_1_Return.zip` and `developer/returns/FW01/CAL01/R1.1/ACCEPTANCE.md`.

Acceptance is limited to software integration. Physical Product Owner UAT is not run. Developer reported 313/313 full Node tests; independent review verified supplied logs and focused checks but could not rerun the full suite from the overlay-only return. No lab-grade calibration, physical T0 completion, Harmonica support, DSP/YIN/threshold change, syllabus/range change or competency Ready promotion is implied.

## 7. Repository documentation status — 17 December 2026

The CAL-01 upload also introduced temporary pack-control files. The follow-up documentation commit removes those temporary files and retains `CHECKSUMS_SHA256.txt` as the canonical checksum inventory. README, development plan, roadmap, session handoff and open-gate register are reconciled. M6 programme readiness remains **NOT_READY**.
## 8. Physical T0 Product Owner approval — 10 December 2026

The v0.2 approval record confirms DEC-T0-PHYS-01 through DEC-T0-PHYS-04 all approved as Option B: limited feasibility pilot first; thresholds remain unapproved; non-calibrated exploratory testing is authorised; production microphone calibration profile creation remains blocked. The pilot is authorised but not yet executed. The approval record is included in the architect handoff reference files.

## 9. Current repository reconciliation — 17 December 2026

The repository was re-verified at `cab0bfe8331cb3841ed1d07ca2b358541089db14` before this documentation refresh. The CAL-01 application integration remains at `1201175df480fef8e6e0cd8a43aeb084cdaa55c9`; subsequent commits in the nine-commit comparison were documentation/checksum reconciliation only. No new application-source change is part of this manifest revision.


## 10. M3.5 assessment audit, decisions and competency backlog — 17 December 2026

The FW-07 DEC-05 controlled ratification is complete: all 105 competency mappings (41 common + 64 instrument-specific) are approved across seven batches. Approval scope is role, introduced/practised-from/demonstrated-by levels and candidate modality only. Capstone contribution remains unassigned for all 105; no Ready promotion, assessment activation, mastery/progression gate or runtime implementation is authorised.

Authoritative navigation and records:
- `docs/m3.5/README.md` — directory index and future architect/developer reading order.
- `docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md` — audit evidence, findings, decisions, modality restrictions and source hierarchy.
- `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` — 24 proposed QCD work packages mapping all 23 R5.1 gap-register rows plus DEC-02's 12 unmapped standards.
- `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md` and `FW_07_DEC05_BATCH_DECISION_REGISTER.csv` — governing decisions and batch ledger.
- `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv` — row-level approved role/level/modality for all 105 IDs, with capstone unassigned and implementation_authorised=NO.
- Seven individual `FW_07_DEC05_BATCH_*` review files — exact approved competency mapping detail.
- `developer/returns/M3.5/M3.5K-PROFILES/R5.1/` — canonical crosswalk, evidence trace, gap register and modality exception register.

The QCD backlog is a planning baseline only. Each package needs its own approved handoff, acceptance criteria and validation evidence. The 16 modality exceptions, Future/pending-validation maturity and eligibility, construct-validity/reliability constraints, 12 unmapped standards, 221 arrangement_unverified songs and separate rights gates remain in force.

### Revision 4.4 — 17 December 2026

Adds M3.5 audit/decision navigation and the controlled competency development portfolio. Documentation/planning only; no application source, assessment contract, schema, runtime, rights or production state changed.


## 11. Product Owner strategy change — instrument waves and commercial packaging (17 December 2026)

The controlling Product Owner decision is `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`.

- Instrument-specific end-to-end development is sequential: Wave 1 Ukulele + Guitar; Wave 2 Piano + Bass; Wave 3 Harmonium + Harmonica.
- The long-term product vision remains six instruments. All 105 approved competency mappings and their maturity/evidence restrictions remain unchanged. Shared platform architecture should support all six; instrument-specific implementation is staged.
- The paid offer direction is Free + Plus Single (one selected instrument) + Plus Duo (two selected instruments) + Plus All Instruments (all six). This supersedes the former single paid all-instrument plan concept.
- Commercial model and entitlement design: `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md`.
- QCD-00..QCD-23 delivery must be decomposed by wave where instrument-specific; shared foundations are built once. See `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1.
- Prices, final plan names, billing intervals, instrument-switching/proration rules and All Instruments activation timing remain open. No live billing or production entitlement activation is authorised.

### Revision 4.5 — 17 December 2026

Records the approved phased delivery and tiered subscription strategy. No application code, assessment contract, production schema, payment integration or live entitlement state is changed by this documentation update.


## 12. Wave 1 Product Owner approval and W1.0 publication — 17 December 2026

Product Owner approval record: `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md` (QCS-PO-2026-12-17-W1-01).

Published controlling Wave 1 artefacts:
- `docs/wave-1/WAVE_1_DELIVERY_PLAN.md` — approved sequence, scope, exclusions, ten acceptance gates and critical constraints.
- `docs/wave-1/W1_0_DEVELOPER_KIT.md` — first assignment; read-only source audit; return ZIP requirements.

At approval, verified `main` HEAD was `cc1d057b8451faa86b34f598dc349f1f2f983e57`. The complete Wave 1 approval/plan/kit and governing-document publication was verified on `main` at batch commit `81fee195498c91da2cb47bf31007b71fc00493e6`; this manifest reconciliation is a follow-on documentation commit. W1.0 developer must fetch current `main` before starting and record the exact baseline SHA.

No application source, schema, content, rights status, production state or entitlement state is changed by this planning publication. W1.0 is read-only. M6 readiness remains NOT_READY. Wave 2/3 remain deferred until prior wave acceptance.


## 13. W1.0 baseline/readiness audit return and Architect disposition — 17 December 2026

- Developer return: `QCoach_W1_0_Baseline_Readiness_Audit_Return_R1.zip`.
- Return ZIP SHA-256: `62bd5f323e18b8de77bcc4e06d0678c9dca2fb4ef0aef7f8a2999816cd7f779e`.
- Audited baseline: `d9347029eb1f99b0c9bfeb1816fa387fa01bab48`.
- Architect disposition: `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md` — ACCEPT WITH CONDITIONS as W1.0 audit deliverable only.
- ZIP CRC passed; all 14 required audit deliverables were present; all 16 manifest-listed payload hashes matched. Developer raw logs report 313/313 Node tests, static syntax/secret scan pass and 221/221 artwork check. Architect did not independently rerun the full test suite in a checked-out repository.
- GitHub comparison verified ten documentation-only commits between the kit baseline and audited baseline; no source/schema/pack/test delta.
- Wave 1 remains NOT_READY. W1.1 is not authorised by this disposition; separate Product Owner approval is required. Preserve the QA conditions, including clean-clone reproduction before root-entry correction and conservative arrangement-status wording.
- No application source, schema, pack, assessment, progression, rights, database or production state changed during this audit review.


### Revision 4.7 publication verification — 17 December 2026

W1.0 return disposition and governing-document reconciliation were published and verified on `main`. The QA record is `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`. The complete documentation publication batch was verified at commit `7a38d31fbe3934bab927e0f36b80a83bf019c801`; this manifest follow-up records that batch. Updated governing documents: DEVELOPMENT_PLAN Revision 3.7, ROADMAP Revision 4.7, PROJECT_MANIFEST Revision 4.7, SESSION_HANDOFF Revision 5.6, OPEN_GATES_AND_DECISIONS Revision 2.7 and README. No application source/runtime/schema/pack/test files were changed by this publication.


## 14. W1.1 Product Owner approval and developer kit — 17 December 2026

- Product Owner approval: `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md` (QCS-PO-2026-12-17-W1.1-01).
- Developer handoff: `docs/wave-1/W1_1_DEVELOPER_KIT.md` (QCS-W1.1-DEVKIT-001, Revision 1.0).
- Kit-publication baseline reference: `b79b26a629f36e0a21f5fff0f0ec9411ac49048d`; developer must fetch and reconcile the actual latest `main` before starting.
- Scope: clean-clone/repository hygiene, QCD-00 provenance/checksum inventory, shared metadata/schema normalisation, Ukulele/Guitar competency traceability and validators, and review-only QCD-23 proposals.
- Execution is checkpoint-gated. No assessment/progression activation, Ready promotion, capstone assignment, physical T0, rights clearance, production operations, billing, W1.2 or Wave 2/3 instrument-specific implementation is authorised.
- W1.1 does not pass Wave 1 G1–G10. Wave 1 remains NOT_READY pending evidence and acceptance.


### Revision 4.8 publication verification — 17 December 2026

W1.1 approval, developer kit, Wave 1 plan revision and governing-document updates were fetched and verified on GitHub `main`. Publication batch HEAD at verification: `25cd44e93ac42035bf0ecfe27b3a99c40fa973c1`. W1.1 approval: `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md`; kit: `docs/wave-1/W1_1_DEVELOPER_KIT.md`; Wave 1 plan Revision 1.1. Governing documents: DEVELOPMENT_PLAN Revision 3.8, ROADMAP Revision 4.8, PROJECT_MANIFEST Revision 4.8, SESSION_HANDOFF Revision 5.7 and OPEN_GATES_AND_DECISIONS Revision 2.8. No source implementation has been made by this documentation publication.


## 15. Musical content production and developer integration governance — 17 December 2026

Controlling policy: docs/CONTENT_PRODUCTION_AND_DEVELOPER_INTEGRATION_GOVERNANCE.md (QCS-GOV-CONTENT-001, Revision 1.0). For content-producing milestones, the Architect owns research, musical/pedagogical design, production-ready content packs, source/provenance and rights-status documentation, content QA and developer integration specifications. The developer owns faithful technical integration and implementation QA; developers must not invent or substitute musical content. Every applicable developer prompt must link exact content pack versions/paths, integration contracts, instrument adaptations, acceptance tests and status distinctions. The Architect must provide a self-contained prompt for each new developer chat and verify GitHub publication.

W1.1 is not a musical-content production milestone; no song, arrangement, lesson, exercise, notation or recording production is added to its scope. This governance applies to later approved milestones that explicitly require content work. No rights clearance, assessment activation, progression change or release approval is inferred.

### Revision 4.9 — 17 December 2026

Indexes the Architect-owned musical content production and developer integration governance. Documentation only; no application source, runtime content, rights status or production state changed.


## 16. W1.1 R2 Architect QA — 17 December 2026

Architect QA record: `docs/wave-1/W1_1_ARCHITECT_QA_DISPOSITION_R2.md`. Developer return ZIP SHA-256: `af8e67bd9edaf3b721c529c0972f0ff1a4a9c415e058ffe7e3341d48208d6bb1`. Disposition: **ACCEPT WITH CONDITIONS**. ZIP integrity, mandatory deliverables, 40 listed checksums, R1/R2 unchanged-file comparisons and the WP-A/WP-B/WP-C correction payload were reviewed. Developer reports 329/329 Node tests passing; Architect did not independently rerun the full suite or perform a fresh clean clone.

The accepted return includes WP1 repository hygiene evidence, 268-entry provenance inventory, six-instrument-compatible metadata contracts, Wave 1 Ukulele/Guitar traceability and 12 review-only QCD-23 proposals. QCD-23 remains pending Product Owner decision. Wave 1 remains NOT_READY; W1.2 is not authorised. The Product Owner authorised implementation publication on 17 December 2026. The malformed root entry has been relocated and its original Git blob SHA preserved exactly. The remaining R2 source/pack/test payload is still unpublished because the available GitHub write interface cannot ingest the materialised ZIP files as binary/local-file inputs; do not infer source implementation publication from the relocation commits. Latest verified relocation commit: `a96ab5bf4a0cb56424be7fe27936f51e3379acbc`. W1.2 preparation kit Revision 0.9 is published at `docs/wave-1/W1_2_DEVELOPER_KIT.md` (commit `9924e067dede55fec189a8a644794162a8b5b79e`) and is not a start authorisation. No rights clearance, assessment/progression activation, production operation, billing or release authority is implied.

### Revision 4.10 — 17 December 2026

Records W1.1 R2 Architect QA disposition and corrects the kit-publication SHA references to the verified 40-character value. Documentation-only publication; no W1.1 source/pack/test implementation files are committed by this update.


## 17. W1.1 R2 implementation publication verified — 17 December 2026

Owner-side upload has completed. GitHub `main` now contains all ten original files from the accepted W1.1 R2 `changed_files` payload at their exact intended paths. All ten Git blob SHA values were fetched from GitHub and matched the expected Git blob SHA-1 values calculated from the original R2 files. This includes the historical archive CSV, W1.1 developer kit, three pack/manifest files, two instrument traceability JSON files, validation script, hardened metadata validator and test file. Publication commit: `04b510ca643ca58ba523cbcfec24098c73defa07`.

W1.2 kit `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 0.9 is present on `main` (preparation only). W1.2 implementation has not been started or committed and remains subject to explicit Product Owner approval. Architect has not yet performed a fresh clone of the updated remote or independently rerun the complete Node suite; developer-reported test results remain attributed to the developer. W1.1 disposition remains ACCEPT WITH CONDITIONS. Wave 1 remains NOT_READY; G1–G10 are not passed. QCD-23's 12 proposals remain review-only pending Product Owner decision. All legal, privacy, rights, assessment, progression, production, billing and release restrictions remain unchanged.


## 18. W1.2 Product Owner approval — 17 December 2026

W1.2 is authorised to start within the exact scope and restrictions in `docs/wave-1/W1_2_DEVELOPER_KIT.md` Revision 1.0. Approval record: `docs/wave-1/PRODUCT_OWNER_APPROVAL_W1_2_2026-12-17.md`. The verified W1.1 R2 payload publication commit is `04b510ca643ca58ba523cbcfec24098c73defa07`; all ten original changed files were fetched from GitHub and matched their expected Git blob SHA values. The developer must fetch current `main`, perform a clean-clone/preflight check and pass the W1.1 entry gate before implementation. Return ZIP only; no developer commits, pushes or PRs. W1.2 does not authorise Ready promotion, assessment/progression/capstone activation, musical-content invention, rights clearance, new audio thresholds/data collection, physical T0/CAL-01, production changes, billing, deployment, public release or Wave 2/3 implementation. Wave 1 remains NOT_READY; W1.2 authorisation is not release acceptance.


## 8. Current repository and W1.2 state — 29 December 2026

**Snapshot anchor:** GitHub `main` at `628f29d80072f9c752ed2320b060f25c3f383c77` before this documentation reconciliation. Fetch current `main` for the live HEAD. The R11 source overlay has not yet been published to `main`.

### 8.1 R11 interim implementation

- R11 return archive SHA-256: `32f7f1ba13e2cd587c50b1e68276bec94c67f4cb164504f61e48d199326155bf`.
- Disposition: accepted with qualification as interim fail-closed client implementation; not final W1.2 closure.
- Developer-reported test result: 84/84 repository test files PASS; W1.1 16/16; W1.2 unit 43/43; R11 browser 4/4. These logs are developer evidence, not independent Architect execution.
- R11 persisted records remain historical/unverified after reload; no self-authentication or silent promotion.
- Client-side assessment remains `client_reported`, not server-verified.

### 8.2 DEC-R11-01 and authentication boundary

The Product Owner approved server-backed attestation (Option B) as the target durable evidence architecture. Only assessments completed while the learner is already authenticated may contribute to durable mastery. Guest attempts are not transferred retroactively after login.

Submission is direct and online only. No offline queue or background synchronisation is required. If server submission fails or connectivity is unavailable, the attempt may be lost and does not count toward durable mastery; the learner must be told that it was not saved. Local formative feedback may still be provided.

Authentication is necessary but not sufficient. Existing assessment qualification, rubric, confidence, independent-mode, assistance, two-demonstration, separate-session and seven-day retention rules remain unchanged. Server receipt of a client-calculated score is not server verification of musical correctness.

### 8.3 Next workstream and restrictions

Next: W1.2-SBA architecture discovery/security design only. No schema, Edge Function, RLS/grant, production Supabase, audio upload/retention, data-collection, billing or deployment change is authorised. Wave 1 remains NOT_READY. See `docs/wave-1/README.md` for the current controlling W1.2 records.


## 9. R11 source publication verified and next commercial phase — 29 December 2026

- Verified GitHub `main` publication commit: `9e8a0511ae1175d935c5191f84fa5641603b2d91`.
- R11 cumulative overlay is published; prior “pending upload” status is superseded.
- Commit contains 36 source/test paths, original R11 return archive and 36-entry SHA-256 manifest (38 paths total).
- The 38-entry local upload ZIP passed CRC validation; all 36 source/test files matched the manifest. All source/test paths and manifest were fetched from GitHub and confirmed present.
- GitHub Actions returned no workflow runs and no status checks. Do not claim GitHub CI passed.
- Developer-reported tests remain 84/84 repository test files, W1.1 16/16, W1.2 unit 43/43 and R11 browser 4/4. No independent full-suite rerun is claimed.
- R11 remains accepted with qualification as interim fail-closed client implementation; W1.2 is not finally closed.
- Next objective: commercial launch of Wave 1 Ukulele + Guitar V1, then Wave 2 Piano/Bass and Wave 3 Harmonium/Harmonica. See `docs/ARCHITECT_TRANSITION_HANDOFF_COMMERCIAL_LAUNCH_2026-12-29.md`.
- M6 and Wave 1 remain NOT_READY until their distinct gates are evidenced and approved.