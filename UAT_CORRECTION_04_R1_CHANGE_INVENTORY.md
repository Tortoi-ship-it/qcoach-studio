# QCoach Studio — UAT Correction 04 R1 Change Inventory
**Date:** 4 December 2026  
**Baseline Archive:** `QCoach_UAT_Correction_04_Complete_Return_2026-12-04.zip` (`ee11b83e7ea6d2eddd00713609e3d798e6ed7dfc42427a45542fc19d1bbdb0ae`)

## Added Files
- `assets/artwork/art_concepts.json`, `assets/artwork/art_concepts.csv` (explicit 221-song visual concept map).
- `UAT_CORRECTION_04_R1_RIGHTS_MIGRATION_PROPOSAL.sql` (idempotent reversible SQL migration + RLS + atomic `approve_song_request_atomic` RPC proposal — NOT executed).
- `tests/uat_correction_04_r1.test.js` (5 new R1 integration tests).
- `scripts/verify_uat_correction_04_r1_browser.py` (Chromium CDP verification for Songs lifecycle, Coach modalities, and Stage live highlights).
- `UAT_CORRECTION_04_R1_VISUAL_EVIDENCE/*` (7 semantic contact sheets, 3 Songs lifecycle responsive screenshots, and `uat_correction_04_r1_browser_evidence.json`).
- `UAT_CORRECTION_04_R1_IMPLEMENTATION_REPORT.md`, `UAT_CORRECTION_04_R1_CHANGE_INVENTORY.md`, `UAT_CORRECTION_04_R1_ACCEPTANCE_TRACEABILITY.md`, `UAT_CORRECTION_04_R1_KNOWN_LIMITATIONS.md`, `UAT_CORRECTION_04_R1_RAW_TEST_LOG.txt`.

## Modified Files
- `scripts/generate_all_song_artwork.py`: Expanded to 24 semantically distinct scenes (+ 3 preserved AI artworks = 27 scenes), sacred vs secular separation, and `art_concepts.{json,csv}` export.
- `assets/artwork/song_*.{webp,png}` (218 regenerated song pairs) & `assets/artwork/artwork-manifest.json` (schema v2.1 with `artConcept` and `isSacred`).
- `index.html`: Synced updated artwork alt/concept metadata; fixed offline `localStorage` & `flushLocalSongRequestsToCloud()` lyric privacy leak + Web Crypto SHA-256 + full-lyric sliding window search; wired `aggregateDemand()`, capped-window label, interactive Admin Rights Review UI, and removed client-only `status='approved'` update; added `QCoachSongCatalogueLifecycle` state machine for Songs initial rendering.
- `tests/uat_correction_04.test.js`: Aligned exact 221-song & 7-contact-sheet assertions, full-lyric window test, and server-RPC approval enforcement test.
- `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`: Rebuilt SHA-256 manifests covering all delivered files.

## Deleted Files / Protected Boundary Changes
- Deleted files: **None.**
- Protected boundary changes (`src/*`, `packs/*`, `supabase/*`, `sw.js`): **None.**
