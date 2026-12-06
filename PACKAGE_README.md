# QCoach M6.3.1.1 Full Repository Synchronisation Pack

## Purpose
This package contains the complete repository snapshot at the latest technically accepted source level, plus the controlling Development Plan Revision 2.0. It is intended to synchronise GitHub `main` to the accepted baseline using a reviewable branch and pull request.

## Exact source and GitHub base
- Accepted source archive: `QCoach_M6_3_1_1_Return_Package_2026-12-06.zip`
- Accepted source archive SHA-256: `c8f23f31efceb14c5bf7281d82b20178a32e7135076eb0d35e55e3a2f6316116`
- GitHub repository: `Tortoi-ship-it/qcoach-studio`
- `main` head re-checked on 6 Dec 2026: `fbbf5c22e1f1c49f4a724a7f3c5f219839feae7b`
- The package's `repository/` directory is the complete target repository root. Copy its contents to the GitHub repository root; do not upload the enclosing `repository` directory as a nested folder.

## Included
- Complete application source snapshot from accepted M6.3.1.1 return (including M6.1, M6.2, M6.3 accepted source).
- Updated `DEVELOPMENT_PLAN.md` Revision 2.0 and `ROADMAP.md` Revision 2.0.
- Updated `PROJECT_MANIFEST.md`, `SESSION_HANDOFF.md`, and README plan pointer.
- Plan changelog and complete `SHA256SUMS.txt` for repository files.

## Important distinction
This is a **complete source synchronisation snapshot**, not a minimal changed-files-only patch. The GitHub main tree was confirmed at the recorded head, but a full per-path Git blob comparison was not available in this build environment; therefore this package does not claim an independently verified minimal delta count. Review the GitHub PR diff before merging. This is the safe full replacement set because the current main is an older M5.9-era tree and a last-milestone-only patch would omit accepted M6.1/M6.2/M6.3 source.

## Required handling
1. Create a branch from the current `main` head; if `main` has moved, refresh the branch and re-review.
2. Replace/synchronise repository-root contents with `repository/` contents. Include deletions of obsolete files where required by the complete snapshot.
3. Verify `sha256sum -c SHA256SUMS.txt` from inside the repository directory after copying.
4. Run: `python3 scripts/validate_and_build_packs.py --check`, `python3 scripts/check_syntax_and_secrets.py`, `node --test tests/*.test.js`, and `sha256sum -c SHA256SUMS.txt`.
5. Open a PR to `main`; review the entire diff for secrets, unintended deletions, generated data, and source changes.
6. Do not merge or deploy without explicit Product Owner approval.

## Governance / limitations
- M6.3.1.1 is technically accepted; this does not mean UAT passed. Owner UAT remains deferred.
- M6.1 operational scheduler registration and verification remains outstanding; this package does not perform it.
- No live Supabase changes, GitHub merge, deployment, publication, paid services, or billing activation are authorised.
- M6.3 first-practice metric is qualified as first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline practice elsewhere cannot be disproven.
- Subscription funnel remains unsupported until approved subscription-intent and paid-activation events exist.
- Copyright/legal roadmap items are plans, not completed legal review or song catalogue clearance.


## Product Owner main-branch instruction

The default synchronisation route is a reviewable branch and pull request. However, under `repository/GITHUB_PUBLICATION_GOVERNANCE.md`, an explicit Product Owner instruction to commit this specified package directly to `main` is sufficient authorisation for that commit and its normal automatic GitHub Pages deployment. ChatGPT must not ask for a second confirmation of the same instruction. Branch protection and the safeguards in the governance document remain mandatory.
