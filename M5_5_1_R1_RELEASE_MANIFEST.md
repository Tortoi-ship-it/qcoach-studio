# M5.5.1 R1 Release Manifest

- **Product:** QCoach Studio
- **Milestone:** M5.5.1 — Design System & Theme Foundation (R1 Corrective Revision)
- **App Version (`APP_META.version`):** `7.5.5-m5` (preserved for M0–M5 compatibility)
- **Design System Release ID (`APP_META.designSystemVersion`):** `7.5.5-m5.5.1-r1`
- **Service Worker Cache Key (`sw.js`):** `qcoach-studio-v7-5-5-m5-5-1`
- **Date:** 02 December 2026
- **Publication Status:** **NOT AUTHORISED** (Architect Review Candidate — no GitHub commit, deployment, or production DB change performed)

## Provenance & Integrity
- **Immediate R1 Input ZIP:** `QCoach_Studio_v7.5.5_M5.5.1_Design_System_Foundation.zip`
  - **SHA-256:** `0734c3746be3a467d7ae2f9f6ee70a53903fed8740d8327151a97d6ff234ec1b` (verified)
- **Original Authorised M5 v1.6 Baseline ZIP:** `06_SOURCE_BASELINE/QCoach_Studio_v7.5.5_M5_v1.6_corrected_test_baseline.zip`
  - **SHA-256:** `947fbaf9e108aa4af76a137a3273a5f8af201ee47379dd33fd18d624edd83c73` (included & verified)
- **Output Package:** `QCoach_Studio_v7.5.5_M5.5.1_R1_Design_System_Foundation.zip` (final ZIP SHA-256 and exact file count reported in owner handoff message and verified against `CHECKSUMS_SHA256.txt`)
- **Checksum Convention:** `CHECKSUMS_SHA256.txt` lists lowercase SHA-256 digests (`<sha256>  <relative_path>`) for every delivered file in the ZIP except `CHECKSUMS_SHA256.txt` itself.

## Test Summary
- `python3 scripts/validate_and_build_packs.py --check` → PASS (6 packs, 362 drills, 216 unique songs, 0 errors)
- `python3 scripts/check_syntax_and_secrets.py` → PASS (4 inline scripts + `sw.js` + 38 `src/` modules, 0 syntax errors, 0 secrets across 54 client files)
- `node tests/m5_5_1_r1_corrective_regression.test.js` → PASS (`11/11` deterministic barrier tests)
- `node --test tests/*.test.js` → PASS (`26/26` test files, 0 failed, 0 skipped)

## Known Limitations
- Local browser visual rendering/screenshots (`Not run / blocked` by VM Chromium URL policy), live non-production Supabase two-session sync (`Not run`), and physical-device/assistive-technology UAT (`Not run`). See `M5_5_1_R1_KNOWN_LIMITATIONS.md`.
