# QCoach Studio — Accepted Artefact Archival Policy

**Status:** Proposed operating amendment, pending Product Owner approval  
**Date:** 9 December 2026  
**Applies to:** Architect, reviewer and developer work across all QCoach milestones.

## 1. Default preservation rule

Every material project artefact that is accepted, approved, or designated as the current working baseline must be preserved in the QCoach GitHub repository. This includes architecture decisions, Product Owner decision registers, milestone reports, QA reports, acceptance records, source/provenance reports, developer handoff specifications, roadmap/manifest/session-handoff updates, and accepted data registers.

A chat transcript or a downloadable ZIP alone is not the system of record.

## 2. Working-branch-first workflow

Unless the Product Owner explicitly instructs a direct commit to `main`, the Architect should:

1. Create or reuse a clearly named working branch from the verified current `main` head.
2. Commit the accepted artefacts to that branch with a descriptive commit message.
3. Verify the commit, tree paths, and representative file contents.
4. Report the branch name, commit SHA, file list, and verification result.
5. Keep the branch available for review.
6. After explicit Product Owner approval, merge via a pull request or fast-forward the branch to `main`, subject to repository rules and a fresh head check.

No merge to `main` is implied by acceptance of a document or by creation of a working branch.

## 3. Drafts and unaccepted work

Drafts may be preserved on a working branch when useful for continuity, but must be labelled clearly as DRAFT / NOT APPROVED / NOT IMPLEMENTATION-AUTHORISED. They must not be presented as accepted source of truth.

## 4. Required commit contents

For each milestone or material work package, preserve where applicable:

- the accepted report and architecture decisions;
- Product Owner decisions and unresolved-decision register;
- QA/validation report and evidence limitations;
- source provenance, input manifest and checksums;
- updated roadmap, project manifest and session handoff;
- developer handoff and exact baseline reference.

Use repository-native text/CSV/JSON formats where practical. Store ZIPs only when the package itself is needed to preserve exact source bytes or reproducibility; include a manifest and checksum.

## 5. Verification and traceability

Before writing, verify repository and branch heads and compare the proposed changes against the intended baseline. After writing, verify the branch head, changed paths, and file contents. Never claim a file is archived unless GitHub confirms it.

Record source filename, source date/version, SHA-256 when available, and whether the artefact is accepted, draft, superseded, or blocked.

## 6. Main-branch authority

The existing `GITHUB_PUBLICATION_GOVERNANCE.md` remains authoritative for direct `main` commits. An explicit Product Owner instruction to commit a specified package/version to `main` authorises that scoped operation. This archival policy adds a working-branch preservation default; it does not weaken or replace the existing main-branch safeguards.

## 7. Current status

This policy is proposed for Product Owner approval. Until approved, the Architect will follow the Product Owner's explicit instruction in this conversation to preserve accepted project artefacts on working branches and seek confirmation before promoting them to `main`.
