# Product Owner Upload Guide — W1.2-SBA R7 Consolidated Publication

**Package:** `QCoach_W1_2_SBA_R7_Consolidated_GitHub_Publication_2026-12-30.zip`  
**Target repository:** `Tortoi-ship-it/qcoach-studio`  
**Target branch:** `main`  
**Expected pre-upload baseline:** `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`

## What this package is

This ZIP contains the complete R7 changed-files return plus the documentation reconciliation completed after Architect acceptance. It preserves repository-relative paths. It is intended to be extracted at the root of a fresh checkout of the repository.

It is not a full repository snapshot. Do not replace the repository with the ZIP contents alone.

## Before uploading

1. Open the repository and fetch/pull the latest `main`.
2. Confirm the current commit is `bbc352f5131ce6109dfa3fc2ed442e5d5851e83f`.
3. If the current commit is different, stop. Reconcile the intervening commits before copying files. Do not overwrite newer changes.
4. Save a local backup or create a working branch before applying the package.
5. Extract this ZIP into the repository root, preserving all folders and file paths.

## Apply and verify

- Copy/merge the extracted package contents into the repository root.
- Review the changed-file list in `R7_CHANGED_FILES.md`.
- Confirm the new migration exists at:
  `supabase/migrations/20261230120600_w1_2_sba_r7_catalog_rls_closure.sql`
- Confirm the previous migration is present at:
  `supabase/migrations/20261230120500_w1_2_sba_r5_reauth_and_notification_hardening.sql`
- Confirm the six project-control documents have their R7 status updates:
  - `DEVELOPMENT_PLAN.md`
  - `ROADMAP.md`
  - `PROJECT_MANIFEST.md`
  - `README.md`
  - `SESSION_HANDOFF.md`
  - `OPEN_GATES_AND_DECISIONS.md`
- Confirm the current implementation status documents:
  - `implementation/W1_2_SBA_IMPLEMENTATION_REPORT.md`
  - `implementation/W1_2_SBA_UNRESOLVED_GATES.md`
  - `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md`
- Check `MANIFEST_SHA256.txt` before upload. The manifest covers the contents of this ZIP other than the manifest itself.
- Review the Git diff. Do not accept accidental deletion of unrelated repository files.

## Commit

Commit the complete file set to `main` using the Product Owner-controlled GitHub process. Suggested commit message:

`Publish QCoach W1.2-SBA R7 and reconcile project documentation`

Do not deploy Edge Functions, apply hosted Supabase migrations, provision secrets, or run staging/production operations as part of this commit.

## After commit

1. Record the resulting commit SHA.
2. Verify the migration files MIG-01 through MIG-07 are present in the repository.
3. Verify the project-control documents show R7 as architect-accepted for publication and Wave 1 as NOT_READY.
4. Keep hosted operations blocked until runtime evidence, external provider integrations and specialist approvals close and a separate Product Owner authorisation is given.

## Exact project-control document paths updated in this package

- `DEVELOPMENT_PLAN.md`
- `ROADMAP.md`
- `PROJECT_MANIFEST.md`
- `README.md`
- `SESSION_HANDOFF.md`
- `OPEN_GATES_AND_DECISIONS.md`
- `implementation/W1_2_SBA_IMPLEMENTATION_REPORT.md`
- `implementation/W1_2_SBA_UNRESOLVED_GATES.md`
- `implementation/W1_2_SBA_ARCHITECT_ACCEPTANCE_R7.md` (new)
- `R7_IMPLEMENTATION_REPORT.md` (Architect disposition appended)
- `R7_CHANGED_FILES.md`
- `MANIFEST_SHA256.txt`
