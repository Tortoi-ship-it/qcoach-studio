# QCoach Studio — GitHub-First Developer Handoff and Return Workflow

**Status:** Proposed operating standard; pending Product Owner approval  
**Effective proposal date:** 9 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`

## 1. Core rule

GitHub is the durable project record for developer instructions, required source references, developer returns, QA evidence, and accepted milestone artefacts. A chat message or ZIP attachment is a transport mechanism, not the authoritative instruction or archive.

Every developer task must have a canonical GitHub handoff brief before work starts. Every developer return must be preserved in GitHub before the Architect treats the work as available for future milestones.

## 2. Repository folder convention

Use these repository-root folders:

- `developer/handoffs/<milestone>/<work-item>/` — immutable task brief and task-specific supporting material.
- `developer/returns/<milestone>/<work-item>/<return-version>/` — developer-produced return, reports, manifests, and changed files where practical.
- `docs/<domain>/` — canonical accepted architecture, governance, product decisions, and policies.
- `docs/milestones/<milestone>/` — milestone-level Architect reports, QA, acceptance, and closure records.

Use milestone IDs exactly as governed by the roadmap (for example `M3.5`). Use stable work-item IDs (for example `M3.5L` or `M3.5L-01`). Return versions use `R1`, `R2`, etc. Do not invent or silently rename an approved milestone ID.

## 3. Required developer handoff brief

Each task folder must contain `README.md` as its canonical instruction. It must include:

1. Task ID, title, status, authoring date, and target return version.
2. Exact baseline commit SHA and branch.
3. Exact source-of-truth paths the developer must read, each with a short explanation.
4. Exact scope, exclusions, constraints, and architecture decisions.
5. Required implementation or documentation changes.
6. Acceptance criteria and test commands/results expected.
7. Required deliverables and return folder.
8. Explicit permissions: whether code changes, schema changes, migrations, deployment, production activation, or GitHub writes are allowed.
9. Known blockers, unresolved Product Owner decisions, and evidence limitations.
10. A requirement to report every changed, added, deleted, and untouched file.

The handoff must be self-contained enough that a new developer can start from the named GitHub commit and listed files without relying on prior chat history.

## 4. Source reference rules

- Prefer exact repository paths and immutable commit SHAs, not vague phrases such as "refer to the latest docs".
- Identify each source as authoritative, contextual, draft, superseded, or read-only.
- Do not ask the developer to infer missing approvals or resolve Product Owner decisions.
- If a required file is absent, the developer must report it as a blocker; they must not invent a substitute.
- Do not duplicate canonical architecture documents into handoff folders unless a task-specific snapshot is required. Link to the canonical path and pin the baseline commit.
- If source files change during the task, stop and request Architect reconciliation rather than silently switching baselines.

## 5. Developer return convention

The expected return location is:

`developer/returns/<milestone>/<work-item>/<return-version>/`

The return must include, as applicable:

- `README.md` — summary, baseline commit, implementation summary, limitations, and run instructions.
- `CHANGED_FILES.csv` — path, change type (added/modified/deleted), reason, and relevant acceptance criterion.
- `TEST_REPORT.md` — exact commands, environment, pass/fail, skipped tests, and reasons.
- `DECISIONS_AND_BLOCKERS.md` — unresolved questions, assumptions avoided, and required approvals.
- `SHA256SUMS.txt` — checksums for delivered files/archive.
- Source changes in their normal repository paths, or an exact ZIP/source patch if the developer cannot write to GitHub.

Do not put a ZIP inside the return folder as the only record when its contents can be stored as normal repository files. If a ZIP is needed for binary assets or exact reproducibility, preserve it alongside extracted review artefacts and a manifest.

## 6. GitHub access and commit procedure

Preferred route when the developer has authorised repository access:
1. Developer works on a task-specific branch named `developer/<milestone>/<work-item>`.
2. Developer commits the complete return and source changes to that branch.
3. Developer supplies branch name, commit SHA, changed-file manifest, tests, and return folder path.
4. Architect fetches and independently reviews the branch; developer commits are not automatically accepted or merged.
5. Architect records QA and recommendation. Product Owner approval is obtained where required.
6. Only then is the branch promoted/merged according to the GitHub publication policy.

Fallback when the developer cannot write to GitHub:
1. Developer returns a complete ZIP or patch with all required manifests and reports.
2. Architect inspects and validates it.
3. Architect archives the exact return under the prescribed `developer/returns/...` path and source files in their canonical paths on an Architect working branch.
4. Architect reports the resulting branch and commit SHA.
5. No promotion to `main` without the required explicit Product Owner approval.

A developer must never be told that a return is on GitHub until its exact branch, commit, and paths have been verified.

## 7. Architect responsibilities

Before issuing a developer task, the Architect must:
- recover relevant decisions and source artefacts from GitHub and available project history;
- establish the exact baseline commit;
- create the canonical handoff README and archive it in GitHub;
- list all required source paths and explain their authority;
- ensure the developer can access every referenced file;
- define acceptance criteria and test evidence;
- state the precise return folder and naming convention.

On return, the Architect must:
- fetch the developer's exact branch/commit or inspect the supplied ZIP;
- verify baseline, changed-file inventory, checksums and tests;
- perform independent QA;
- archive all necessary return artefacts in GitHub;
- update roadmap, manifest, and session handoff as appropriate;
- clearly separate developer completion, Architect QA, Product Owner acceptance, and main-branch publication.

## 8. Naming examples

- Handoff: `developer/handoffs/M3.5/M3.5L/README.md`
- Developer branch: `developer/M3.5/M3.5L`
- Return: `developer/returns/M3.5/M3.5L/R1/README.md`
- QA: `docs/milestones/M3.5/M3.5L_ARCHITECT_QA.md`
- Acceptance/closure: `docs/milestones/M3.5/M3.5L_ACCEPTANCE.md`

These are conventions, not authorisation to start a named milestone. The roadmap and Product Owner decisions govern task sequencing.

## 9. Relationship to publication governance

This workflow supplements `GITHUB_PUBLICATION_GOVERNANCE.md` and `docs/governance/ACCEPTED_ARTIFACT_ARCHIVAL_POLICY.md`. It does not authorise a commit to `main`, deployment, production migration, billing activation, or any other separately gated operational action.

## 10. Approval status

This workflow is proposed for Product Owner approval. The working-branch-first preservation direction was explicitly requested by the Product Owner on 9 December 2026. The detailed folder convention and developer-branch procedure remain subject to approval and repository access constraints.
