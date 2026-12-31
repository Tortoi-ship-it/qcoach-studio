# M6.6 GitHub upload instructions

1. Confirm GitHub `main` still points to `a9fdd2960f69346187395291f961fddf75348783`. If it has advanced, stop and reconcile rather than overwrite.
2. Upload every file listed in `UPLOAD_FILE_INVENTORY.txt` to the exact same path in the repository, overwriting existing files where present and adding the `M6_6_EVIDENCE/` files.
3. Do not delete unrelated repository files.
4. Commit with message: `Publish M6.6 analytics consolidation and readiness evidence`.
5. After commit, record the actual commit SHA and verify that README, PROJECT_MANIFEST, ROADMAP, SESSION_HANDOFF and OPEN_GATES_AND_DECISIONS are visible on `main`.
6. Run `node --test tests/*.test.js` in Codespaces against the committed tree. Expected result from the pack assembly run: 266 tests, 266 pass. If the result differs, do not report successful regression.
7. PostgreSQL/pgTAP and Chromium suites, specialist approvals, Owner UAT and production gates remain separate.

The pack does not contain the full repository. It contains only intended changed/additional files plus the two regenerated complete-tree checksum manifests and upload instructions. Preserve all other files.


## R8 Publication Coordination Note — 31 December 2026

The architect has committed the R8 documentation/status reconciliation separately to `main`. Use the companion remaining-implementation ZIP for the remaining files; do not overwrite the updated documentation paths from the original developer return. Verify the companion ZIP's own manifest. Repository publication does not authorise hosted Supabase migrations or deployments. Wave 1 remains NOT_READY.
