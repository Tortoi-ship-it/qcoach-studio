# QCoach Studio — M3.3C.1-R1 Main Commit Instructions

## Purpose
This package contains the exact 24-file cumulative M3.3A + M3.3B + M3.3C + M3.3C.1 + M3.3C.1-R1 overlay, plus the original engineering evidence and a safe application procedure.

## Repository and branch
- Repository: `Tortoi-ship-it/qcoach-studio`
- Target branch: `main`
- **Current `main` HEAD verified for preparation:** `6676ef883d8c773871a0eccab494d2f204676546`
- The closure-return reconstruction baseline was `ceb706bff70436636abb90575ce77bc4df7d8dda`. Current `main` is one documentation/handoff commit ahead of that baseline; this pack is intended to preserve that intervening commit.

## Important application rule
Apply all files under `COMMIT_PAYLOAD/` to the repository root, preserving their relative paths. Do not apply only the three R1 delta files: the 24 files are a cumulative overlay and include the prerequisite M3.3A/B/C/C.1 implementation.

Before applying, fetch `main` and confirm its HEAD is still exactly `6676ef883d8c773871a0eccab494d2f204676546`. If it has moved, stop and rebase/reconcile the payload against the new HEAD; do not force-push and do not overwrite newer work blindly.

## Recommended local procedure
From a clean clone of the repository:

```bash
git fetch origin
git checkout main
git pull --ff-only origin main
test "$(git rev-parse HEAD)" = "6676ef883d8c773871a0eccab494d2f204676546" || { echo "STOP: main HEAD changed"; exit 1; }
```

Copy the contents of `COMMIT_PAYLOAD/` into the repository root, preserving directories. Before copying, verify the payload from the pack directory with `cd COMMIT_PAYLOAD && sha256sum -c ../SOURCE_SHA256SUMS.txt` (the manifest paths are relative to the payload directory).

```bash
git status --short
git diff --check
git diff --stat
git diff --name-status
```

Review the diff. Expected overlay: **20 modified, 4 added, 0 deleted**. Do not stage unrelated files.

```bash
git add -A -- docs/M3_MASTERY_RETENTION_STATE_REPORT.md index.html packs/catholic_and_hymns.json packs/christmas_and_worship.json packs/community_catalog.json packs/hindi_gospel.json packs/marathi_gospel.json packs/sword_of_the_spirit.json packs/syllabus.json packs/syllabus_bass.json packs/syllabus_guitar.json packs/syllabus_harmonica.json packs/syllabus_harmonium.json packs/syllabus_piano.json src/core/assessment-contracts.js src/core/assessment-engine.js src/core/assessment-store.js tests/m3_2_1_1_progression_repetition_duration.test.js tests/m3_2_1_2_chord_classification_integration.test.js tests/m3_3a_core_integrity.test.js tests/m3_3b_six_instrument_parity_and_taxonomy.test.js tests/m3_3c_1_pool_equivalence.test.js tests/m3_3c_consolidated_closure.test.js tests/m4_personalised_practice_core.test.js
git diff --cached --check
git diff --cached --stat
git commit -m "Implement M3.3C.1-R1 adaptive pool resolver safety corrections"
git push origin main
```

After push, verify:

```bash
git fetch origin
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)"
git show --stat --oneline --summary HEAD
```

Record the resulting commit SHA and URL in the session handoff. Do not claim commit completion until GitHub reports the new `main` HEAD.

## Evidence and scope
- The original closure-return reports and unedited raw test logs are included at the package root and `RAW_TEST_LOGS/`.
- Reported tests: 296/296 full Node suite; 36/36 M3 suite; 12/12 targeted C.1/R1 suite. See `TEST_EXECUTION_REPORT.md` and raw logs.
- Physical-device microphone/instrument UAT, Chromium/browser E2E, and PostgreSQL/Supabase/pgTAP were not run.
- No database/Supabase/SQL/RPC/RLS changes, deployment, rights clearance, or mile-7/mile-8 pool changes are included.
- This pack is for source publication. It does not itself confer formal Architect or Product Owner acceptance.

## Hash validation
All 24 payload files were independently re-hashed while preparing this pack and match the original `SOURCE_SHA256SUMS.txt` manifest exactly.
