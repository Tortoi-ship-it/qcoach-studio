# QCoach Project Manifest — M6.3.1.1 Accepted Source Snapshot

- Product: QCoach Studio
- Milestone: M5.9 UI/UX Completion: Eight Secondary Screens
- Status: **M6.3.1.1 technically accepted; Owner UAT deferred; GitHub publication and deployment not authorised**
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
- Governance at original source snapshot: no deployment, publication, or production Supabase changes performed. Subsequent repository publication authority is governed by `GITHUB_PUBLICATION_GOVERNANCE.md` and the latest Product Owner instruction.


## M6.3.1.1 — Current accepted source snapshot (6 December 2026)

- Current technically accepted implementation level: **M6.3**, including M6.3.1.1 cross-instrument history correction.
- M6.2 Practice & Retention Insights: technically accepted.
- M6.3 Onboarding & Subscription Funnel Insights: technically accepted with the qualification that `onboarding.first_practice_activated` means first qualifying activation observed after account-wide cloud-history verification; unsynchronised offline practice on another device cannot be proven absent.
- Subscription funnel reporting remains unsupported because approved subscription-intent and paid-activation events are not present in the approved taxonomy.
- M6.1 daily retention scheduler still requires registration and operational verification in the intended Supabase environment.
- Owner UAT deferred; no deployment, live Supabase change, or GitHub publication is implied by technical acceptance.
- Current roadmap: [ROADMAP.md](ROADMAP.md).


## Controlling Development Plan

- `DEVELOPMENT_PLAN.md` Revision 2.0 is the authoritative unified development plan.
- `ROADMAP.md` Revision 2.0 is the concise roadmap.
- M6.1 operational scheduler registration/verification remains outstanding and separate from technical acceptance.
- M6.3 first-practice activation is a qualified observed metric, not proof of first-ever practice across unsynchronised offline devices.
- Subscription funnel reporting remains unsupported until approved subscription-intent and paid-activation events exist.
- Owner UAT is deferred. No GitHub merge, deployment, live Supabase operation, or publication is authorised.
