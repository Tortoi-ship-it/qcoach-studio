# QCoach Project Manifest — M5.9 Secondary Screens Return Candidate

- Product: QCoach Studio
- Milestone: M5.9 UI/UX Completion: Eight Secondary Screens
- Status: **Implementation complete — pending Independent Architect Review and Owner UAT; deployment not authorised**
- Governing source baseline: `QCoach_M5_8_Git_Commit_Package_Architect_Accepted.zip` (`b2e2053a9bb6e27196e8879c09a43413c9fb5b5313d9d4af3e8bed88e07105ab`)
- Governing visual reference pack: `QCoach_M5_9_Governing_Visual_Reference_Pack.zip` (`f145aa80398f013f5b7330a357c4e2840814a2b530b0ce2080df19aa454f7e5d`)
- Application display version: `7.5.5` (unchanged)
- Service worker cache key: `qcoach-studio-v7-5-5-m5-9-r1`
- Primary destinations: Learn, Songs, Stage, Tuner (unchanged)
- Instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium (6 equal instruments)
- Secondary-screen controller API: `window.QCoach.secondaryScreens` (`openSecondaryScreen`, `closeSecondaryScreen`, `getActiveSecondaryScreen`, `getScreenTraceability`)
- Verification summary:
  - `node --test tests/m5_9_secondary_screens.test.js`: **10/10 passed** (exit `0`)
  - `node --test tests/*.test.js`: **168/168 passed** (0 failures, 0 skipped, exit `0`)
  - `python3 scripts/validate_and_build_packs.py --check`: 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors (exit `0`)
  - `python3 scripts/check_syntax_and_secrets.py`: 4 inline script blocks + `sw.js` + 59 `src/` modules (0 errors); 75 client files (0 secrets, exit `0`)
  - `python3 scripts/generate_all_song_artwork.py --check`: 221/221 songs verified, 0 files modified (exit `0`)
  - `python3 scripts/verify_m5_9_secondary_screens_browser.py`: 38 screenshots across all 8 screens, Dark/Light/Bright/System, 390x844 / 1024x768 / 1440x900, 0 console errors, 0 uncaught exceptions (exit `0`)
- Governance: No GitHub writes, deployment, publication, or production Supabase changes performed.
