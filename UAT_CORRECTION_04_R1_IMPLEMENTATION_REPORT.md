# QCoach Studio — UAT Correction 04 R1 Implementation Report
**Date:** 4 December 2026  
**Exact Baseline Archive:** `QCoach_UAT_Correction_04_Complete_Return_2026-12-04.zip`  
**Verified Baseline Archive SHA-256:** `ee11b83e7ea6d2eddd00713609e3d798e6ed7dfc42427a45542fc19d1bbdb0ae`  
**Product Display Version:** `7.5.5` | **Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-6-r1`  
**Review Status:** **Returned for independent architect review — NOT accepted, NOT owner-approved, and NOT authorised for publication. M5.7 intentionally excluded.**

## Summary of All 5 Closed Architect Blockers
1. **Blocker 1 — Artwork Semantic Quality (`scripts/generate_all_song_artwork.py`, `assets/artwork/*`):**
   - Replaced the limited C04 motif set with **27 distinct semantic visual scenes** (24 title-grounded scenes + 3 preserved flagship AI Christmas artworks), explicitly separating sacred vs non-sacred songs so non-religious/folk songs never receive arbitrary religious iconography.
   - Added `assets/artwork/art_concepts.json` and `assets/artwork/art_concepts.csv` mapping all **221 songs** (`songId → title → isSacred → sceneId → visualConcept → webpPath/pngPath`), verified **221 unique paths + 221 unique WebP SHA-256 + 221 unique PNG SHA-256**, and regenerated all **7 readable contact sheets** (`UAT_CORRECTION_04_R1_VISUAL_EVIDENCE/artwork_contact_sheet_page_1.png`–`page_7.png`), visually audited.
2. **Blocker 2 — Real Admin Rights Review UI, Demand Dashboard & Server RPC Governance (`index.html`, `UAT_CORRECTION_04_R1_RIGHTS_MIGRATION_PROPOSAL.sql`):**
   - Wired `aggregateDemand()` directly into `loadAdminSongRequests()` rendering `#adminDemandSummaryPanel` with unique vs total requesters and an honest `"Recent N rows (50-row capped window)"` label.
   - Added per-request interactive **Rights Review & Evidence** forms (`[data-review-form]`) allowing reviewers to set rights state, territory, evidence URL, composition/lyrics verification scope, and notes/block reason.
   - Removed the direct client-side `.update({ status: 'approved' })` bypass completely; approval remains explicitly disabled (`🔒 Approval Pending Server RPC`) until the idempotent, reversible SQL migration + RLS + `approve_song_request_atomic` RPC in `UAT_CORRECTION_04_R1_RIGHTS_MIGRATION_PROPOSAL.sql` is separately approved and deployed.
3. **Blocker 3 — Offline Lyric Privacy Leak & Full-Lyric Window Search (`index.html`):**
   - Fixed `btnSubmitRequestSong` offline `localStorage` fallback and `flushLocalSongRequestsToCloud()` so **neither** ever persists or transmits raw `lyricHint` — both enforce `<= 80`-character `redactedHint` plus Web Crypto **SHA-256** digest (`sanitizeLyricHintAsync`), removing weak FNV-1a privacy claims.
   - Removed `.slice(0, 180)` from lyric matching; `findCandidates()` now slides a token window across the complete lawful bundled lyrics and returns `matchedLocation`.
4. **Blocker 4 — Songs Page Initial Rendering Lifecycle (`index.html`):**
   - Added explicit `window.QCoachSongCatalogueLifecycle` (`loading | ready | error` + monotonic `generation` guard discarding stale async completions + idempotent microtask `scheduleRender()`), wired into `bootQCoachStudio()` IndexedDB hydration and `switchTab('songbook')`.
   - Songs now populate immediately on initial Songs navigation without clicking `See all`, show a loading state instead of false empty state during deferred loads, preserve deliberate learner filters across Stage return, and reset cleanly via `See all`.
5. **Blocker 5 — Exact 221-Song / 7-Sheet Alignment & Integration Tests (`tests/uat_correction_04.test.js`, `tests/uat_correction_04_r1.test.js`, `scripts/verify_uat_correction_04_r1_browser.py`):**
   - Aligned `tests/uat_correction_04.test.js` to exact **221 songs** and **7 contact sheets**, and added 5 new R1 integration tests (semantic sacred/secular audit, offline/flush privacy + Web Crypto SHA-256, admin queue wiring + no client approve bypass, real microphone-to-scorer `showListenPassSummaryIfReady()` integration, and Songbook lifecycle deferred hydration) plus real Chromium lifecycle/modality/highlighting verification.

## Final Verification & Checksum Integrity Note
- **Full Node regression suite (`node --test tests/*.test.js`):** **141/141 passed** (`0` failed, `0` skipped, `0` cancelled).
- **Pack validation (`python3 scripts/validate_and_build_packs.py --check`):** **PASS** (6 syllabi / 362 drills, 6 song packs / 216 unique hosted songs + 5 embedded starter songs = 221 total catalogue entries, 194 YouTube-synced, `0` errors).
- **Syntax & secret scan (`python3 scripts/check_syntax_and_secrets.py`):** **PASS** (4 inline scripts + `sw.js` + 54 `src/` modules: `0` syntax errors; 70 client files: `0` secrets).
- **Read-only artwork check (`python3 scripts/generate_all_song_artwork.py --check`):** **PASS** (221/221 songs, 221 unique WebP hashes, 221 unique PNG hashes, 7 contact sheets, `0` files modified).
- **Root cause of prior independent checksum mismatches:** Running `scripts/generate_all_song_artwork.py` without a read-only mode re-encodes PNG/WebP assets in place, which yields different compressed bytes across differing Pillow/libwebp/libpng builds and invalidates `CHECKSUMS_SHA256.txt` if run prior to checksum verification. Added read-only `--check` mode and regenerated both `CHECKSUMS_SHA256.txt` and `SHA256SUMS.txt` strictly last after all files were finalized, then verified from a clean extraction of the final ZIP.

## Governance Confirmation
- No GitHub operations, commits, pushes, deployment, or publication.
- No production Supabase schema changes, migrations, RLS updates, or database writes (proposal SQL only).
- No paid AI/TTS/APIs, raw audio retention, or media uploads.
- M5.7 Interactive Coach intentionally excluded.
