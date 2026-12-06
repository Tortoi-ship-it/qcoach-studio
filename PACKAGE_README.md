# QCoach Studio — Repository Status and Synchronisation Notes

**Status date:** 6 December 2026  
**Repository:** `Tortoi-ship-it/qcoach-studio`  
**Observed `main` HEAD:** `a608240f591d30ddcdf37d64d76b1cc078debaec`

## Accepted implementation reference

- Accepted source level: M6.3.1.1.
- Accepted source archive: `QCoach_M6_3_1_1_Return_Package_2026-12-06.zip`.
- Accepted source archive SHA-256: `c8f23f31efceb14c5bf7281d82b20178a32e7135076eb0d35e55e3a2f6316116`.
- Controlling development plan: `DEVELOPMENT_PLAN.md` Revision 2.0.
- Concise roadmap: `ROADMAP.md` Revision 2.0.

## Current repository observations

The current `main` tree includes M6.1, M6.2 and M6.3 implementation and regression-test paths, along with the Revision 2.0 plan and roadmap. The complete tree has not been independently verified byte-for-byte against the accepted M6.3.1.1 archive. Do not state that full source reconciliation is complete until a per-path comparison and checksum reconciliation have been performed.

## Handling rules

1. Re-check the current `main` HEAD before any source update.
2. Compare the exact accepted archive tree with the GitHub tree, including additions, modifications, deletions and manifests.
3. Preserve repository paths and all accepted functionality. Never use a last-milestone-only patch if earlier accepted M6.1/M6.2 changes are missing.
4. Use a reviewable branch and pull request. Do not merge without explicit Product Owner approval.
5. Verify manifests and run the repository's applicable tests before proposing merge.

## Governance

M6.3.1.1 is technically accepted; Owner UAT remains deferred. M6.1 operational scheduler registration and verification remain outstanding. No live Supabase operation, GitHub merge, deployment, publication, paid service, billing activation or production data operation is authorised by this note.
