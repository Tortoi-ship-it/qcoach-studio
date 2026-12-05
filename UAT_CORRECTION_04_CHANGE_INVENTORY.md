# QCoach Studio — UAT Correction 04 Change Inventory
**Date:** 4 December 2026  
**Baseline Archive:** `QCoach_UAT_Correction_03_Complete_Return_2026-12-04.zip` (`54183fb57c28a7a4a892766cb7d09d444b821c3c1751936e802ce124bfbe9d73`)

## Added Files
- `assets/artwork/song_*.{webp,png}` (436 new files covering 218 additional songs alongside the 3 preserved flagship songs = 221/221 unique songs).
- `scripts/generate_all_song_artwork.py` (per-song artwork generator, uniqueness validator, and 7-page contact sheet builder).
- `scripts/verify_uat_correction_04_browser.py` (Chromium CDP verification for Workstreams A, C, and D).
- `tests/uat_correction_04.test.js` (6 automated acceptance tests covering Workstreams A, B, C, and D).
- `UAT_CORRECTION_04_VISUAL_EVIDENCE/*` (7 contact sheet pages, 2 live-highlighting screenshots, and `uat_correction_04_browser_evidence.json`).
- `UAT_CORRECTION_04_IMPLEMENTATION_REPORT.md`, `UAT_CORRECTION_04_CHANGE_INVENTORY.md`, `UAT_CORRECTION_04_ACCEPTANCE_TRACEABILITY.md`, `UAT_CORRECTION_04_KNOWN_LIMITATIONS.md`, `UAT_CORRECTION_04_RIGHTS_AND_REQUEST_SPEC.md`, `UAT_CORRECTION_04_LOCAL_AUDIO_RISK_ASSESSMENT.md`, `UAT_CORRECTION_04_SCORING_METRIC_SPEC.md`, `UAT_CORRECTION_04_RAW_TEST_LOG.txt`.

## Modified Files
- `assets/artwork/artwork-manifest.json`: Expanded from 3 songs to all 221 unique songs (216 pack songs + 5 embedded starter songs) with per-song SHA-256 hashes and alt text.
- `sw.js`: Updated `CORE_ASSETS` to precache all 451 local artwork files (preserving `CACHE_NAME`, R3 `install`, `activate`, and `fetch` unchanged).
- `index.html`: Embedded 221-song artwork map; replaced heuristic copyright blacklist with fail-closed `QCoachSongRequestEngine` + admin demand workflow; added `QCoachAssessmentScoring` + single-fire `deliverAssessmentCoachResponseOnce`; enforced Settings-only Coach modality & removed redundant Listen buttons (Help retained); added canonical-clock Stage live chord & strum/picking highlights.
- `tests/uat_correction_03.test.js`: Aligned `dedicatedHits` assertion from `=== 3` to `>= 3 && === totalChecked` to reflect 100% per-song coverage.
- `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`: Rebuilt SHA-256 manifests covering every delivered file.

## Deleted Files / Protected Boundary Changes
- Deleted files: **None.**
- Protected boundary changes (`src/*`, `packs/*`, `supabase/*`): **None.**
