# QCoach — Minimal GitHub Main Update Pack (17 Dec 2026)

## Purpose
This is a minimal overlay for integrating the accepted FW-01 CAL-01 R1.1 work into
`Tortoi-ship-it/qcoach-studio` on branch `main`.

It intentionally contains ONLY:
- five application/test files that must be added or replaced at their repository paths;
- the complete CAL-01 R1.1 developer return archive, stored under a short archive path;
- the independent acceptance record;
- this README and a SHA-256 manifest.

It does NOT contain the existing repository, old milestone history, unchanged source files,
or prior archives. Those should remain as they are on GitHub.

## Expected starting point
Last verified `main` HEAD before this integration:
`6c8ad513ee5dbc834eae08e87bda4a7e0f61879d`

If `main` has moved since this check, do not blindly overwrite. Inspect/reconcile the intervening changes first.

## Exact upload mapping
Copy ONLY the seven repository payload paths listed below into the repository root, preserving paths. `UPLOAD_README.md` and `SHA256SUMS.txt` are pack-control files; use them for instructions and verification, but do not commit them unless you separately want those two audit files in the repository:

| Pack path | GitHub repository path | Action |
|---|---|---|
| `index.html` | `/index.html` | Replace |
| `sw.js` | `/sw.js` | Replace |
| `src/core/mic-readiness-calibration.js` | `/src/core/mic-readiness-calibration.js` | Add |
| `tests/fw01_cal01_mic_readiness.test.js` | `/tests/fw01_cal01_mic_readiness.test.js` | Add |
| `tests/m2_ux_migration_and_entitlements.test.js` | `/tests/m2_ux_migration_and_entitlements.test.js` | Replace |
| `developer/returns/FW01/CAL01/R1.1/CAL01_R1_1_Return.zip` | same | Add |
| `developer/returns/FW01/CAL01/R1.1/ACCEPTANCE.md` | same | Add |

Do not upload this ZIP as one file. Extract it first and copy only the seven mapped repository payload paths into the repository root.
Do not copy `UPLOAD_README.md` or `SHA256SUMS.txt` into the repo, and do not create an extra `QCoach_FW01_CAL01_R1_1_Minimal_GitHub_Pack` directory inside the repo.

## Validation before commit
1. Confirm the working tree starts from the expected `main` commit above, or reconcile if it has moved.
2. Verify `SHA256SUMS.txt` with `sha256sum -c SHA256SUMS.txt` (or an equivalent SHA-256 checker).
3. Review the diff. Expected tracked paths are exactly the seven repository paths in the mapping above.
4. Run:
   - `node --check src/core/mic-readiness-calibration.js`
   - `node --check sw.js`
   - `node --check tests/fw01_cal01_mic_readiness.test.js`
   - `node --check tests/m2_ux_migration_and_entitlements.test.js`
   - `node --test tests/*.test.js`
   - `git diff --check`
5. The developer-reported full baseline suite was 313/313 passing; the independent review verified supplied logs and syntax, but could not rerun the full suite from the overlay-only return.
6. Commit to `main` only after reviewing the diff. Suggested message:
   `Integrate FW-01 CAL-01 two-note microphone readiness R1.1`

## Acceptance boundary
CAL-01 R1.1 is accepted for software integration. Physical Product Owner UAT remains outstanding.
This does not establish lab-grade microphone calibration, SPL/SNR/frequency-response performance,
or physical T0 completion. Harmonica remains unsupported pending FW-02. No DSP, pitch thresholds,
assessment contracts, syllabi, instrument ranges, competency promotion, or production calibration
method approval is included.

## Scope note
`sw.js` and `tests/m2_ux_migration_and_entitlements.test.js` are included because they are part
of the accepted cumulative R1/R1.1 change set relative to the verified GitHub baseline, even
though their contents did not change again in R1.1.
