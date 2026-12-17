# Developer Kit — W1.0 Wave 1 Baseline and Readiness Audit

**Kit ID:** QCS-W1.0-DEVKIT-001  
**Revision:** 1.0  
**Date:** 17 December 2026  
**Status:** APPROVED — READ-ONLY AUDIT  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Branch:** `main`  
**Baseline HEAD at kit publication:** `cc1d057b8451faa86b34f598dc349f1f2f983e57`  
**Architect/Product Owner rule:** Fetch current `main` immediately before starting. If HEAD differs, record the new SHA and reconcile the delta; do not silently use an old baseline.  
**Plan:** [Wave 1 Delivery Plan](WAVE_1_DELIVERY_PLAN.md)  
**Approval:** [Product Owner Approval](../PRODUCT_OWNER_APPROVAL_2026-12-17_WAVE_1.md)

---

## 1. Assignment

Perform a source-grounded, read-only baseline and readiness audit of Wave 1 instruments: **Ukulele and Guitar**. Determine what already exists, what works with evidence, what needs remediation, what is missing, and what is blocked by evidence or approval. Recommend the smallest coherent implementation milestones after the audit.

This is an audit, not an implementation milestone. Do not modify repository files.

## 2. Source-of-truth and required reading

GitHub `main` is the source of truth. Read these files before inspecting implementation:

1. `README.md`
2. `DEVELOPMENT_PLAN.md` Revision 3.5
3. `ROADMAP.md` Revision 4.5
4. `PROJECT_MANIFEST.md` Revision 4.5
5. `SESSION_HANDOFF.md` Revision 5.4
6. `OPEN_GATES_AND_DECISIONS.md` Revision 2.5
7. `docs/PRODUCT_OWNER_DECISION_2026-12-17_INSTRUMENT_ROLLOUT_AND_SUBSCRIPTION_TIERS.md`
8. `docs/COMMERCIAL_MODEL_AND_INSTRUMENT_ENTITLEMENTS.md`
9. `docs/m3.5/README.md`
10. `docs/m3.5/ASSESSMENT_AUDIT_AND_DECISION_RECORD.md`
11. `docs/m3.5/COMPETENCY_DEVELOPMENT_BACKLOG.md` Revision 1.1
12. `docs/m3.5/FW_07_PRODUCT_OWNER_DECISION_PACK.md`
13. `docs/m3.5/FW_07_DEC05_BATCH_DECISION_REGISTER.csv`
14. `docs/m3.5/FW_07_DEC05_COMPETENCY_DECISION_OVERLAY.csv`
15. All seven `docs/m3.5/FW_07_DEC05_BATCH_*` review files and canonical R5.1 evidence files under `developer/returns/M3.5/M3.5K-PROFILES/R5.1/`.

Also read this kit and the Wave 1 plan.

## 3. Initial repository locations to inspect

These are starting points, not an exhaustive file list. Search the whole repository and report actual paths.

### Instrument definitions
- `src/instruments/ukulele.js`
- `src/instruments/guitar.js`
- `src/instruments/index.js`
- `src/instruments/registry.js`

For comparison/compatibility only, inspect other instrument definitions and shared registry contracts. Do not implement or modify later-wave instruments.

### Shared assessment and audio
- `src/core/assessment-contracts.js`
- `src/core/assessment-engine.js`
- `src/core/assessment-audio.js`
- `src/core/mic-readiness-calibration.js` (if present)
- `src/core/entitlements.js`, plan catalogue and billing-boundary files (read-only)
- relevant pitch/range, task-routing, evidence, progression and readiness modules discovered by search.

### Application and Coach
- `src/app/bootstrap.js`
- `src/coach/`
- `src/stage/`
- all relevant Learn, Songs, Stage, Tuner, onboarding, instrument selection and settings modules discovered in the repository.

### Tests and evidence
- `tests/` (all relevant instrument, assessment, routing, progression, UX, persistence and entitlement tests)
- `M6_6_EVIDENCE/`, `developer/returns/` and relevant accepted milestone evidence.
- package scripts/configuration, CI workflows and test runner configuration.

### Curriculum/content/song inventory
Locate and inventory all syllabus, level, lesson, drill, challenge, exam pool, song catalogue, arrangement and competency metadata files. Do not assume their directory or filename. Identify source-of-truth and generated/derived files separately.

## 4. Audit dimensions

For **each of Ukulele and Guitar separately**, report:

1. Instrument profile completeness and source consistency: tuning, string/course configuration, pitch/range bounds, playable notes/chords and instrument assumptions.
2. Curriculum coverage by level and approved competency ID: introduced, practised-from and demonstrated-by level; identify gaps and duplicate/unmapped records.
3. Lesson quality and sequencing: prerequisites, learning objective, explanation/demo, guided practice, independent practice and completion criteria.
4. Drill/challenge coverage: target metadata, playable sequence, difficulty, expected answer, feedback and modality.
5. Exam/milestone pools: pool size, uniqueness, coverage, repeat exposure, prerequisites and arrangement dependency.
6. Assessment contracts and routing: construct, modality, target, rubric, scoring, confidence, evidence and failure behaviour. Verify non-audio sight-reading cannot be routed to an audio chord rubric.
7. Audio pipeline and reliability: mic readiness, calibration state, confidence handling, device/browser limitations, pitch bands and T0 dependency. Distinguish software integration from physical validation.
8. Progression/readiness: deterministic rules, qualifying evidence, mastery claims, capstone/mandatory gates and prohibited activation.
9. Learner UX: Learn, Songs, Stage, Tuner, onboarding/instrument selection, mobile and desktop behaviour; Stage owns play/tempo/strumming controls.
10. Coach: instrument-aware context, qualitative feedback, deterministic boundaries and no reading of visible stats aloud.
11. State and identity: guest-local behaviour, signed-in account isolation, persistence, achievements, assessment history and instrument selection.
12. Commercial readiness: current plan catalogue, entitlement resolution, instrument-ID semantics, released-instrument availability and explicit absence/presence of live billing. No billing changes.
13. Songs and rights: catalogue membership, arrangement verification state, rights evidence, source provenance and whether any song is used as a progression/mastery/capstone dependency.
14. Analytics and operations: event coverage, consent, data minimisation, support/operational dependencies and M6 gate interactions.
15. Quality: automated test coverage, regression status, known defects, CI and manual device coverage.

## 5. Required status taxonomy

Assign one status to every material capability and gap:

- `COMPLETE_AND_EVIDENCED`
- `IMPLEMENTED_NEEDS_REMEDIATION`
- `PARTIAL`
- `NOT_IMPLEMENTED`
- `BLOCKED_EVIDENCE_OR_APPROVAL`
- `NOT_REQUIRED_WAVE_1`

Each classification must include:
- instrument(s) affected;
- exact repository path(s);
- evidence (test name/report/contract/data record and observed result);
- gap/impact and severity (P0/P1/P2 or informational);
- dependency and required decision/approval;
- proposed next action;
- whether it blocks W1 release.

Do not classify based on filenames or documentation statements alone. Inspect implementation and tests. Distinguish code presence from correct runtime behaviour and from empirical/physical validity.

## 6. Hard constraints — do not cross

- **No file edits, commits, PRs, branches, migrations, schema changes, data changes or source modifications.**
- Do not change any instrument profile, syllabus, competency mapping, assessment contract, rubric, task target, pitch range, scoring threshold, progression rule or entitlement.
- Do not promote any competency to Ready or activate assessment/mastery/progression/capstone gates.
- Do not change any song's arrangement or rights status. Do not claim rights clearance without evidence.
- Do not execute physical tests or collect audio/device/user data. Report the already-approved exploratory T0 pilot as an outstanding authorised activity unless supplied evidence proves it was completed.
- Do not infer calibrated acoustic claims from software tests.
- Do not change production Supabase, billing, checkout, provider integrations, analytics collection, live entitlements or deployment.
- Do not implement Piano, Bass, Harmonium or Harmonica. Their existing definitions may be read only to understand shared contracts.
- Do not invent missing source material or reconcile conflicting records by silently choosing one. List conflicts for architect/Product Owner disposition.

## 7. Test execution rules

- Start by inspect package scripts, test runner, Node/runtime requirements and documented test commands.
- Prefer existing read-only/unit test commands. Record exact command, runtime/version, start/end status and raw output/log path.
- Do not install packages, update lockfiles, run migrations, write generated artifacts into repository, or run destructive/production tests.
- If a test may mutate persistent/remote state, do not run it; classify as not executed and explain.
- If environment prevents execution, report NOT_RUN with reason. Never claim tests passed if not executed.
- Separate developer-reported prior results from tests actually run during this audit.

## 8. Deliverables

Return a ZIP named:
`QCoach_W1_0_Baseline_Readiness_Audit_Return_R1.zip`

The ZIP must contain:

1. `00_EXECUTIVE_READINESS_REPORT.md` — executive summary, Wave 1 readiness, critical blockers and recommendation.
2. `01_BASELINE_AND_REPOSITORY_INVENTORY.md` — exact main HEAD, files/paths inspected, relevant source map.
3. `02_UKULELE_AUDIT.md` — complete instrument audit.
4. `03_GUITAR_AUDIT.md` — complete instrument audit.
5. `04_CROSS_INSTRUMENT_SHARED_FOUNDATIONS.md` — common architecture and reuse, six-instrument compatibility risks.
6. `05_ASSESSMENT_AND_EVIDENCE_AUDIT.md` — task/construct/modality/rubric/evidence/T0 analysis.
7. `06_CONTENT_SONG_AND_RIGHTS_AUDIT.md` — curriculum/content/song inventory and rights/arrangement states.
8. `07_UX_COACH_AND_STATE_AUDIT.md` — screens, Coach, guest/signed-in state and persistence.
9. `08_COMMERCIAL_ENTITLEMENT_READINESS.md` — plan catalogue/entitlement architecture read-only assessment; no pricing assumptions.
10. `09_TEST_EXECUTION_REPORT.md` — exact commands, environment, outcomes, raw logs or references.
11. `10_WAVE1_GAP_REGISTER.csv` — one row per gap, status, severity, source path, evidence, dependency, proposed action, release-blocking flag.
12. `11_DEPENDENCY_AND_CRITICAL_PATH.md` — dependency graph and recommended milestone ordering.
13. `12_PROPOSED_W1_IMPLEMENTATION_MILESTONES.md` — bounded follow-on milestones and developer handoff recommendations.
14. `13_OPEN_DECISIONS_AND_APPROVALS.md` — exact decisions needed; distinguish architect recommendations from Product Owner decisions.
15. `SHA256SUMS.txt` — checksums for every return file.

Include raw test logs where useful. Do not include secrets, credentials, personal data or production exports.

## 9. Acceptance criteria for the audit return

The architect will reject or return the package for correction if:
- the baseline HEAD is missing or differs without reconciliation;
- either instrument is not separately audited;
- status claims lack exact source paths and evidence;
- tests are described as passed without an execution log;
- code presence is confused with validated musical/assessment correctness;
- any restricted maturity, modality, T0, rights or progression boundary is ignored;
- Wave 2/3 implementation is included;
- source files are modified;
- the gap register does not map to concrete follow-up milestones;
- checksums are missing or invalid.

A satisfactory W1.0 return is a read-only evidence package. It does not itself authorise W1.1 implementation. The architect will review it, produce a disposition and seek Product Owner approval for any new implementation scope that requires it.

## 10. Return and handoff protocol

- Developer has no GitHub write authority. Do not push, commit or open a PR.
- Return the ZIP and a concise summary in the conversation.
- Include baseline SHA, changed-file declaration (`NONE — READ-ONLY`), tests run/not run, known limitations and SHA-256 of the ZIP.
- The architect independently validates ZIP integrity, file inventory, checksums, evidence quality and conclusions before accepting.
- The architect archives the accepted return, QA report and disposition on GitHub `main` after review.
