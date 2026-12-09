# QCoach Studio — M3.3C.1-R1 Corrected GitHub Upload

## What this package contains
This archive is laid out as a repository-root overlay. The files `index.html`, `src/`,
`packs/`, `tests/`, and `docs/` are already at their intended repository paths.
There is no `COMMIT_PAYLOAD/` wrapper.

## Upload procedure
1. Download and extract this ZIP on your computer.
2. Open the extracted folder. You should see `index.html` and the folders `src`,
   `packs`, `tests`, and `docs` directly inside it.
3. Open the GitHub repository `Tortoi-ship-it/qcoach-studio`, branch `main`.
4. Choose **Add file → Upload files**.
5. Upload the *contents* of the extracted folder into the repository root. Do not
   upload the enclosing extracted folder as a new subfolder.
6. GitHub should show paths such as:
   - `index.html`
   - `src/core/assessment-contracts.js`
   - `packs/syllabus.json`
   - `tests/m3_3c_1_pool_equivalence.test.js`
   - `docs/M3_MASTERY_RETENTION_STATE_REPORT.md`
   - `docs/releases/M3_3C_1_R1/ACCEPTANCE_TRACEABILITY.md`
7. Review the changed-file list before committing. The source files must be shown at
   those paths, not under `COMMIT_PAYLOAD/`.
8. Use commit message: `Integrate M3.3C.1-R1 adaptive pool resolver safety correction`.

## Important scope notes
- This package overlays 24 cumulative source files (M3.3A + M3.3B + M3.3C +
  M3.3C.1 + R1) at their intended repository paths.
- Release reports and raw test logs are placed under `docs/releases/M3_3C_1_R1/`.
- The repository's existing root `README.md` is intentionally not included or replaced.
- This upload does not include database/Supabase/SQL/RPC/RLS changes, deployment,
  rights clearance, or mile-7/mile-8 pool changes.
- The developer package reports 296/296 full Node tests passing and 36/36 M3 tests
  passing. Physical-device microphone/instrument UAT, browser E2E, and PostgreSQL/
  Supabase/pgTAP tests were not run. Architect review and Product Owner acceptance
  remain separate gates.

## Verification after upload
Before committing, confirm GitHub's pending changes include the source paths above
as additions/modifications at repository root. In particular, there must not be a
new `COMMIT_PAYLOAD/` directory containing the application source.
