# QCoach Studio — M5.9 R1.4 File Change Inventory

## Added Files
- `src/core/challenges.js` — Challenges catalogue, truthful 6-instrument capability gating, and monotonic attempt lifecycle controller
- `tests/m5_9_r1_4_challenges_and_nav.test.js` — Focused M5.9 R1.4 test suite (4 test groups)
- `scripts/verify_m5_9_r1_4_browser.py` — Live Chromium CDP real-tap verification across 360×800, 390×844, 1024×768, 1440×900
- `M5_9_R1_4_BROWSER_EVIDENCE/*` — 6 screenshots + `m5_9_r1_4_browser_verification.json`
- `M5_9_R1_4_BASELINE_RAW_TEST_LOG.txt` (182/182) & `M5_9_R1_4_RAW_TEST_LOG.txt` (186/186)
- `M5_9_R1_4_IMPLEMENTATION_REPORT.md`, `M5_9_R1_4_CHANGE_INVENTORY.md`, `M5_9_R1_4_KNOWN_LIMITATIONS.md`

## Modified Files
- `src/core/secondary-screens.js` — Registered `challenges` secondary screen (11 total), added 4-state Challenges UI & bindings, rapid double-tap guard, heading ID alignment, and `consumeLastGuidedPathReturn`.
- `index.html` — Loaded `./src/core/challenges.js`, added `Challenges` tile (`data-learn-shortcut="challenges"`), replaced per-element shortcut binding with resilient delegated click handler, raised `.qc-sec-host` z-index to 90, and restored Guided Path context on Stage Back.
- `src/core/config.js` & `sw.js` — Bumped Service Worker cache key to `qcoach-studio-v7-5-5-m5-9-r1-4` and precached `./src/core/challenges.js`.
- Existing test files updated for `m5-9-r1-4` cache key, 11 secondary screen IDs (`m5_9_secondary_screens.test.js`), and 61 local modules (`m2_ux_migration_and_entitlements.test.js`).
- `CHECKSUMS_SHA256.txt` & `SHA256SUMS.txt` — Regenerated after freezing all files.
