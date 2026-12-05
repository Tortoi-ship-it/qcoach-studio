# QCoach Studio — UAT Correction 03 Change Inventory
**Date:** 4 December 2026  
**Baseline Archive:** `QCoach_SW_R3_Complete_Return_2026-12-04.zip` (`SHA-256: f7c99eae83adcbb1751ee37783ba793cf03d799794cb97027f877e43f577e961`)

## Added Files
| File | Purpose |
|---|---|
| `assets/artwork/artwork-manifest.json` | Stable ID manifest mapping 4 language/category tiles and 3 verified song IDs (`xmas-o-holy-night`, `xmas-first-noel`, `xmas-angels-from-realms`) to local WebP/PNG paths and alt text. |
| `assets/artwork/cat_marathi.{webp,png}` | Original Marathi Sargam & devotional music illustration (512×512 WebP, 256×256 PNG). |
| `assets/artwork/cat_hindi.{webp,png}` | Original Hindi acoustic & devotional music illustration (512×512 WebP, 256×256 PNG). |
| `assets/artwork/cat_english.{webp,png}` | Original English acoustic songbook & Western staff illustration (512×512 WebP, 256×256 PNG). |
| `assets/artwork/cat_others.{webp,png}` | Original cross-cultural world music illustration (512×512 WebP, 256×256 PNG). |
| `assets/artwork/song_o_holy_night.{webp,png}` | Original lyric-inspired thumbnail for *O Holy Night* (`xmas-o-holy-night`). |
| `assets/artwork/song_the_first_noel.{webp,png}` | Original lyric-inspired thumbnail for *The First Noel* (`xmas-first-noel`). |
| `assets/artwork/song_angels_from_the_realms_of_glory.{webp,png}` | Original lyric-inspired thumbnail for *Angels from the Realms of Glory* (`xmas-angels-from-realms`). |
| `tests/uat_correction_03.test.js` | 7 automated Node regression tests covering Stage Melody/patterns/segments, Tuner 60s ledger + High-G/Low-G exclusivity, and Songs artwork manifest/fallbacks. |
| `scripts/verify_uat_correction_03_browser.py` | Zero-dependency Chromium CDP browser verification script capturing screenshots and JSON evidence offline. |
| `UAT_CORRECTION_03_VISUAL_EVIDENCE/*` | Contact sheet, 11 Chromium screenshots (mobile/desktop, Dark/Medium/Light), and `uat_correction_03_browser_evidence.json`. |
| `UAT_CORRECTION_03_IMPLEMENTATION_REPORT.md`, `UAT_CORRECTION_03_CHANGE_INVENTORY.md`, `UAT_CORRECTION_03_ACCEPTANCE_TRACEABILITY.md`, `UAT_CORRECTION_03_KNOWN_LIMITATIONS.md`, `UAT_CORRECTION_03_RAW_TEST_LOG.txt` | Required UAT Correction 03 documentation and unedited verification logs. |

## Modified Files
| File | Scope & Rationale |
|---|---|
| `index.html` | (1) Stage Melody fretboard SVGs for Ukulele/Guitar/Bass, data-driven musical string plucking pattern (`QCoachMelodyHelpers`), and canonical segment state (`_qcStageSegment` / `setActiveStageSegment`) synchronizing upper panel and Bars drawer. (2) Tuner 60s per-session success ledger (`QCoachTunerLedger`), cloned `TUNER_TARGETS` (no shared-default mutation), and mutually exclusive High-G/Low-G `aria-pressed` controls. (3) Songs library `<picture>`/`<img>` rendering for 4 category tiles and all song cards via `QCoachSongArtwork`. |
| `sw.js` | Added the 15 new local `assets/artwork/*` files to `CORE_ASSETS` for offline availability. Preserved `CACHE_NAME`, R3 `install`, `activate`, and `fetch` unchanged. |
| `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt` | Rebuilt SHA-256 manifests covering all delivered files. |

## Deleted Files
- None (`0` files deleted).

## Protected Boundary Changes
- **None.** `src/*`, `packs/*`, `supabase/*`, `manifest.webmanifest`, and all 44 pre-existing test files remain completely untouched.
