# Developer Kit — W1.1 Shared Foundations & Provenance

**Kit ID:** QCS-W1.1-DEVKIT-001  
**Revision:** 1.0  
**Date:** 17 December 2026  
**Status:** APPROVED — BOUNDED IMPLEMENTATION  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**HEAD at kit publication:** `b79b26a629f36e0a21f5fff0f0ec9411ac49048d`  
**Product Owner approval:** [QCS-PO-2026-12-17-W1.1-01](../PRODUCT_OWNER_APPROVAL_2026-12-17_W1_1.md)  
**Wave plan:** [Wave 1 Delivery Plan](WAVE_1_DELIVERY_PLAN.md)  
**Prior audit:** [W1.0 Architect QA Disposition](W1_0_ARCHITECT_QA_DISPOSITION_R1.md)

---

## 1. Assignment

Implement the bounded W1.1 Shared Foundations & Provenance milestone for Wave 1 Ukulele and Guitar.

W1.1 converts the W1.0 audit findings into controlled repository hygiene, provenance, shared metadata validation and competency traceability foundations. It is not a curriculum rewrite or assessment activation milestone.

**The developer must fetch the latest `main` immediately before work.** The HEAD above is the kit-publication reference, not permission to ignore later commits. Record actual starting SHA and reconcile every delta. If application code or controlling documents changed after the kit publication, report the difference and pause if it affects scope or assumptions.

## 2. Controlling source hierarchy

Read in this order:

1. `README.md`
2. `DEVELOPMENT_PLAN.md`
3. `ROADMAP.md`
4. `PROJECT_MANIFEST.md`
5. `SESSION_HANDOFF.md`
6. `OPEN_GATES_AND_DECISIONS.md`
7. `docs/PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md`
8. `docs/wave-1/WAVE_1_DELIVERY_PLAN.md`
9. `docs/wave-1/W1_0_DEVELOPER_KIT.md`
10. `docs/wave-1/W1_0_ARCHITECT_QA_DISPOSITION_R1.md`
11. `docs/m3.5/README.md`
12. `docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md`
13. `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1
14. `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md`
15. `docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv`
16. `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv`
17. All seven `FW_07_DEC05_BATCH_*` review files and canonical R5.1 evidence under `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`.

Product Owner decisions override developer interpretation. Do not infer permission from code presence, old comments, historical plans or test fixtures.

## 3. W1.1 scope and gated execution

### Checkpoint 1 — clean-clone reproduction and repository hygiene

**Purpose:** independently reproduce the W1.0 reported malformed root-entry/clean-clone problem before attempting any correction.

1. Use a fresh temporary working directory and a normal Git clone of the exact starting `main` SHA. Do not reuse a working tree that may hide the issue.
2. Capture the exact Git command, exit code, complete error output, repository URL/ref and environment (OS, Git version).
3. Inspect the root tree entry and record its exact displayed name, byte length, escaped representation and raw bytes in a safe evidence format. Do not paste untrusted control characters into a terminal or shell command.
4. Determine whether the failure is caused by the filename itself, a path encoding issue, a platform limitation or another condition. Reproduce on a second supported environment if available; otherwise clearly state that cross-platform reproduction was not performed.
5. Before any rename/correction, preserve the original blob/tree identity, content, size and SHA-256. Identify the intended safe path only from content and repository context; do not guess.
6. Apply the smallest non-destructive correction: preserve file content exactly, retain an audit record of old path/new path/blob SHA, and ensure no content is lost. Do not delete the file.
7. Verify fresh clone, checkout, clean working tree, file content equality and repository integrity after correction.

**Stop condition:** if the exact path cannot be safely identified, the blob cannot be preserved, the issue cannot be reproduced, or the fix requires destructive history rewriting, stop and return evidence. Do not force-push, rewrite history, delete the entry or silently skip it.

### Checkpoint 2 — QCD-00 source provenance and checksums

Create a machine-readable provenance inventory for the Wave 1 source corpus. Include at minimum:

- Source path and source class (canonical source, derived artefact, generated artefact, historical evidence, runtime content).
- SHA-256 and byte size for every inventoried file.
- Canonical/derived relationship and source-of-truth designation.
- Instrument applicability: common, Ukulele, Guitar, or shared six-instrument contract.
- Version/revision where available.
- Status and known caveats.
- Whether the file is in active runtime use, test-only, documentation-only or historical.
- Any duplicate, orphan, conflicting or stale copies, with explicit disposition recommendation.

Cover the instrument profiles, syllabus/packs, competency maps, lessons, drills, challenges, exam pools, assessment contracts, task-routing metadata, song/arrangement metadata and tests. Do not claim the inventory is exhaustive unless the search method and repository paths support that claim.

Do not overwrite historical evidence or collapse source variants. Preserve original source blobs and explain canonical selection.

### Checkpoint 3 — shared metadata/schema normalisation

Inspect current structures before proposing or changing them. Relevant starting points include:

- `src/instruments/ukulele.js`
- `src/instruments/guitar.js`
- `src/instruments/index.js`
- `src/instruments/registry.js`
- `src/core/assessment-contracts.js`
- `src/core/assessment-engine.js`
- `src/core/assessment-audio.js`
- `packs/syllabus.json`
- Guitar syllabus/pack files discovered by repository search
- Instrument profile, competency, lesson, drill, challenge and exam-pool data files
- Existing schema/manifest validators and tests.

Requirements:

1. Define or normalise the smallest shared metadata contract needed to identify instrument, content type, stable item ID, schema/version and provenance.
2. Keep instrument-specific profile semantics separate; do not force Ukulele and Guitar into a false common musical model.
3. Preserve compatibility for all six instrument IDs: `ukulele`, `guitar`, `piano`, `bass`, `harmonium`, `harmonica`.
4. Do not silently rename IDs, change ranges, tuning, notation, instrument-specific technique semantics or syllabus content.
5. If adding an `instrument` field to a shared syllabus/manifest, specify whether it is a single instrument, shared/common, or multi-instrument scope. Do not use ambiguous defaults.
6. Validators must fail clearly on malformed or missing required metadata and must not mutate source data.
7. Provide backward-compatibility analysis and explicit handling for legacy files. Do not run migrations against production or alter remote data.
8. Avoid broad schema redesign. If current architecture cannot safely support a normalisation, document the blocker and propose a bounded follow-up.

### Checkpoint 4 — Wave 1 competency traceability

Implement traceability for applicable Ukulele and Guitar learning items (drills and other item types where a valid relationship exists) to the approved FW-07 competency IDs.

Requirements:

- Use `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv` and the seven batch decisions as the authority for IDs and approved role/level/candidate modality.
- Keep common competencies distinct from instrument-specific competencies.
- A content item may map to multiple competencies only when justified by its actual learning objective and evidence method.
- Do not assign competencies merely to make coverage counts look complete.
- Include mapping rationale/evidence and confidence/exception status in the traceability artefact or its companion register.
- Preserve every approved ID exactly. Do not invent, merge, remove or renumber IDs.
- Do not change maturity, eligibility, essentiality, modality status or capstone contribution.
- Keep `mandatory_gate=no` (or the existing equivalent) for all mappings introduced by this milestone.
- Do not promote any competency to Ready; current count remains zero Ready.
- No mapping may activate an assessment, scoring rule, rubric, mastery decision, readiness gate or progression transition.
- For untraceable content, record `UNMAPPED` with a reason and proposed resolution; do not force a match.
- Report coverage by instrument, content type, competency ID and source maturity. Distinguish mapped content from validated assessment evidence.

The W1.0 audit reported no explicit `competency_id` links in 60 Ukulele and 62 Guitar drills. Recount against the actual current baseline and explain any difference before making changes.

### Checkpoint 5 — QCD-23 Grade 1/Grade 6 mapping proposal

Prepare a review-only proposal for the 12 standards previously identified as lacking demonstrated-by-grade competency mapping.

- Link each standard to candidate existing competency IDs only where supported.
- Identify gaps requiring a new competency proposal separately; do not create or activate new IDs.
- Provide rationale, evidence requirements, modality validity concerns and unresolved questions.
- Retain the Grade 6 Worship Leader and Grade 7 Worship Arranger role names as approved; do not rewrite their meaning.
- Mark every proposal as `PROPOSED_NOT_APPROVED`.
- No new progression requirement, capstone prerequisite or mastery gate may be introduced.

## 4. Required deliverables

Return one ZIP named:

`QCoach_W1_1_Shared_Foundations_Provenance_Return_R1.zip`

It must contain:

1. `00_EXECUTIVE_IMPLEMENTATION_REPORT.md`
2. `01_BASELINE_AND_CHANGE_MANIFEST.md`
3. `02_CLEAN_CLONE_REPRODUCTION_AND_FIX.md`
4. `03_QCD00_SOURCE_PROVENANCE_INVENTORY.csv`
5. `04_SHARED_METADATA_SCHEMA.md`
6. `05_SCHEMA_VALIDATION_REPORT.md`
7. `06_UKULELE_COMPETENCY_TRACEABILITY.csv`
8. `07_GUITAR_COMPETENCY_TRACEABILITY.csv`
9. `08_UNMAPPED_AND_EXCEPTION_REGISTER.csv`
10. `09_QCD23_GRADE_STANDARD_MAPPING_PROPOSALS.csv`
11. `10_TEST_EXECUTION_REPORT.md`
12. `11_BACKWARD_COMPATIBILITY_AND_SIX_INSTRUMENT_REPORT.md`
13. `12_SECURITY_PRIVACY_AND_DATA_CHANGE_DECLARATION.md`
14. `13_ROLLBACK_AND_MIGRATION_NOTES.md`
15. `14_OPEN_ISSUES_AND_RECOMMENDED_NEXT_MILESTONES.md`
16. `SHA256SUMS.txt`

Also include any source/test files changed, preserving their repository-relative paths under a `changed_files/` directory, and a patch/diff file for every change. Include raw test logs.

## 5. Acceptance criteria

W1.1 is ready for Architect review only if:

- The actual baseline SHA is recorded and reconciled with the kit reference.
- Clean-clone failure is reproduced with exact evidence or explicitly returned as not reproduced with a defensible explanation; no speculative filename correction is made.
- Any hygiene correction is non-destructive, content-preserving and verifiable.
- Provenance inventory has paths, hashes, byte sizes, source relationships and status for all claimed coverage.
- Shared metadata contract is documented and validated without changing instrument-specific musical semantics.
- Six-instrument compatibility is tested, including all six instrument IDs; Wave 2/3 content is not implemented.
- Ukulele/Guitar traceability covers every in-scope drill/item or explicitly records each unmapped exception.
- All mapping IDs exist in the approved overlay; no unapproved ID is introduced.
- All maturity/eligibility/modality/capstone fields are preserved; zero Ready and no mandatory gates.
- QCD-23 proposals remain explicitly unapproved.
- Regression tests pass, and new validators have positive and negative test cases.
- Test commands, environment, exit codes and raw logs are included.
- Changed-file inventory, diffs, checksums and rollback notes are complete.
- No prohibited production or data operation occurred.

Architect may return the package for correction even if tests pass when musical validity, traceability rationale or provenance evidence is insufficient.

## 6. Mandatory restrictions

Do not:
- Change assessment scoring, thresholds, confidence rules, rubrics or audio processing.
- Activate competency assessment, mastery, readiness or progression logic.
- Promote any competency to Ready or change its maturity/eligibility/modality.
- Assign capstone contribution.
- Add or alter progression gates, lesson completion requirements or exam draw behaviour.
- Substitute songs, clear rights, certify arrangements or imply that catalogue presence is rights clearance.
- Collect microphone/audio/device telemetry or execute physical T0/CAL-01 tests.
- Run Supabase migrations, alter production data, permissions, RLS, RPCs, cron or live entitlements.
- Implement checkout, payments, subscriptions or production entitlement activation.
- Deploy to production, publish a release or change public service state.
- Start Wave 2/3 instrument-specific content or UX work.
- Make unrelated refactors, dependency upgrades, lockfile changes or generated-file churn.
- Commit, push, open a PR or modify GitHub directly. Developer has no GitHub write authority.

If a required change crosses any restriction, stop and report the blocker with a proposal for separate approval.

## 7. Test and execution discipline

- Inspect package scripts and runtime before running tests.
- Do not install packages or change lockfiles.
- Run targeted tests for each checkpoint, then the full non-mutating Node suite if feasible.
- Test validators with valid, invalid, missing, duplicate and unsupported metadata.
- Test all six instrument registry IDs and confirm no accidental activation of later-wave content.
- Test content/traceability counts against source inventories.
- Record tests not run and why; never infer a pass.
- Separate developer-executed evidence from prior milestone logs and any later Architect reruns.
- No physical device, microphone, external service or production test is permitted in this milestone.

## 8. Developer return declaration

The return summary must state:

- Exact baseline SHA and any later commits reconciled.
- Exact changed-file list and declaration that changes are within W1.1 scope.
- Clean-clone reproduction outcome and old/new path evidence, if applicable.
- Tests run/not run with raw logs and exit codes.
- Any unresolved mapping, provenance or compatibility limitations.
- Confirmation that no production, rights, audio-data, progression or billing operation occurred.
- SHA-256 of the final ZIP.

## 9. Handoff and acceptance

Developer returns the ZIP in the conversation. Do not upload it to GitHub. The Architect will validate archive integrity, hashes, diffs, source changes, tests and acceptance criteria; prepare an independent QA disposition; then archive the accepted return and QA evidence on GitHub `main`.

W1.1 acceptance does not pass Wave 1 G1–G10, establish release readiness or authorise W1.2. W1.2 requires a separate milestone plan and approval checkpoint.
