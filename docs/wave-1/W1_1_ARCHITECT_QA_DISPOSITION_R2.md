# W1.1 Architect QA Disposition — R2

**Document ID:** QCS-W1.1-QA-002  
**Revision:** 1.0  
**Date:** 17 December 2026  
**Disposition:** **ACCEPT WITH CONDITIONS — W1.1 R2 DEVELOPER RETURN**  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Developer starting baseline:** `9cec88f2606255e4a088f9879da31cf736708710`  
**Kit-publication reference:** `b79b26a629f36e0a21f5fff0f0ec9411ac49048d`  
**Return ZIP:** `QCoach_W1_1_Shared_Foundations_Provenance_Return_R2.zip`  
**Return ZIP SHA-256:** `af8e67bd9edaf3b721c529c0972f0ff1a4a9c415e058ffe7e3341d48208d6bb1`

## 1. Decision

The Architect accepts the W1.1 R2 return with conditions. R2 has addressed the targeted corrections raised against R1:

- WP-A: all eight metadata/traceability validator hardening requirements are implemented and have dedicated negative tests.
- WP-B: the malformed root-entry relocation helper has the requested safeguards and explicit operational modes; supplied evidence records exact blob preservation, atomic local branch update, fresh clean-clone success and negative safeguard behaviour.
- WP-C: the W1.1 developer-kit publication reference is corrected to the verified 40-character commit SHA.

The R1 work claimed as unchanged was compared against the R1 ZIP and found byte-for-byte identical for the source inventory, traceability CSVs, exception register, QCD-23 proposals, shared pack metadata and traceability JSON manifests.

## 2. Archive and integrity checks

Architect-executed checks:
- ZIP opened successfully; CRC test passed.
- 41 ZIP entries found, including all 15 numbered deliverables (00–14), evidence, changed files, diffs, raw logs and checksum manifest.
- All 40 entries listed in `SHA256SUMS.txt` were independently recomputed and matched. The checksum file itself is correctly excluded from its own manifest.
- All required deliverables were present.
- Return ZIP SHA-256 independently calculated as recorded above.
- R1/R2 byte comparisons passed for all claimed unchanged deliverables listed in Section 1.

## 3. WP-A — validator hardening

The returned validator and tests were inspected. The implementation enforces:
1. Required valid `traceDoc.schemaVersion`.
2. Traceability instrument must match both syllabus and metadata instrument.
3. Required 40-character lowercase hexadecimal `metadata.provenance.baselineCommit`.
4. Duplicate competency IDs in the FW-07 overlay are explicitly rejected.
5. Traceability link competency name must match the overlay.
6. Link active-curriculum eligibility must match the overlay.
7. Governance competency total and unique overlay count must remain exactly 105.
8. Every overlay row must retain `capstone_contribution=UNASSIGNED`.

The R2 test log records 16/16 W1.1 tests passing, including negative cases for all eight rules. The 105 approved competency IDs and their approved attributes remain unchanged in the supplied evidence.

## 4. WP-B — malformed root-entry hygiene

The helper was inspected. It:
- Requires exactly the expected malformed path bytes.
- Verifies mode, blob SHA, exact 728-byte length and SHA-256.
- Refuses an occupied destination.
- Uses a unique temporary Git index.
- Preserves the original blob exactly.
- Separates `prepare-tree`, `create-commit` and `update-branch`.
- Restricts branch updates to local `refs/heads/*` and uses compare-and-swap `git update-ref`; it does not push or update remote refs.

The embedded evidence records the original clone failure (exit 128, filename too long), the local isolated repository relocation, a successful fresh clone (exit 0), a clean working tree, the unchanged blob SHA and negative safeguard tests. The malformed path is 728 bytes overall, with a 359-byte first path segment; the original blob SHA is `ec2aa94fbd9660d73fdc2b7dd7fa06a37a923670` and its SHA-256 is `73684b138788c90492ce8e5a58e4edebf4cc51fa873e114c44505298d0fac810`.

The Architect reviewed the supplied raw logs and helper source but did not independently rerun the helper against a fresh clone of the repository.

## 5. WP-C — kit reference correction and repository reconciliation

The corrected kit-publication reference `b79b26a629f36e0a21f5fff0f0ec9411ac49048d` was independently verified as a real GitHub commit. The developer starting baseline `9cec88f2606255e4a088f9879da31cf736708710` was also verified.

GitHub comparison confirms the kit-reference-to-starting-baseline interval contains 13 commits, 0 behind, and documentation-only changes: 9 documentation/approval/kit files, 381 additions and 10 deletions, with no application source, schema, pack or test changes.

The same truncated kit SHA was also present in `PROJECT_MANIFEST.md` and `SESSION_HANDOFF.md`; those references are corrected in this Architect publication to the full verified SHA.

## 6. Developer-reported tests and provenance

The supplied R2 raw logs report:
- Foundation validator: pass, 0 errors; four expected legacy-mode warnings for Wave 2/3 syllabi.
- W1.1 targeted suite: 16/16 pass.
- Full Node suite: 329/329 pass across 75 test files.
- Pack validation: six syllabi, six packs, 216 songs, zero errors.
- Syntax/secret scan: zero errors and zero secrets.
- Artwork integrity: 221/221 checked, zero modifications.
- Python helper compilation: pass.
- WP-B local helper, fresh clone and negative safeguard checks: pass.

**Provenance qualification:** these are developer-executed checks. The Architect inspected the raw logs, checksums and source/diff payload but did not independently rerun the full Node suite or execute a complete clean checkout in the Architect environment. Browser/Chromium E2E, Supabase/pgTAP and physical T0/CAL-01 tests were not run and remain outside W1.1 scope.

## 7. Accepted W1.1 outputs and unresolved items

Accepted within W1.1 scope:
- WP1 evidence-backed, non-destructive relocation plan and helper.
- WP2 provenance inventory: 268 unique paths with valid SHA-256, Git blob SHA and byte-size fields.
- WP3 shared metadata normalisation with six-instrument compatibility; Wave 2/3 remain legacy-compatible and not activated.
- WP4 traceability accounting for 60 Ukulele items (51 mapped, 9 unmapped; 145 links) and 62 Guitar items (53 mapped, 9 unmapped; 147 links).
- WP5 twelve Grade 1/Grade 6 mapping proposals, all `PROPOSED_NOT_APPROVED` and `NOT_ACTIVE_REVIEW_ONLY`.

Outstanding:
- The 12 QCD-23 proposals require a separate Product Owner decision.
- W1.2 requires a separate milestone proposal and Product Owner approval.
- Wave 1 remains NOT_READY; none of G1–G10 is passed by this disposition.
- This acceptance does not imply rights clearance, arrangement verification, Ready promotion, assessment activation, mastery/progression gates, capstone assignment, physical T0/CAL-01 completion, production changes, billing or release approval.

## 8. Conditions and publication boundary

1. Preserve developer test provenance exactly as described; do not claim the Architect independently reran the full suite.
2. Keep the 12 QCD-23 proposals review-only until the Product Owner decides.
3. Do not start W1.2 or Wave 2/3 instrument-specific work without separate approval.
4. The R2 ZIP is the accepted developer return. The source/pack/test implementation files are not included in this documentation-only QA publication. Their publication to GitHub `main` requires explicit Product Owner authorisation for the Architect to commit the implementation payload.
5. Keep all existing W1.1 restrictions in force. No production, billing, rights, assessment or progression authority is created.

## 9. Final status

**W1.1 R2 developer return: ACCEPT WITH CONDITIONS.**  
**Wave 1 release readiness: NOT_READY.**  
**Next controlled checkpoint: Product Owner decision on whether the Architect is authorised to publish the accepted W1.1 source/pack/test changes to GitHub `main`; separately, decide the QCD-23 proposals and W1.2 scope.**
