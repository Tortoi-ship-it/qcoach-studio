# QCoach Project Manifest — M5.8 Gate 1 Technically Accepted Baseline

- Product: QCoach Studio
- Milestone: M5.8 Longitudinal Coaching Intelligence (Headless Core)
- Status: **Architect-accepted technical baseline** — Gate 1 closed; Owner UAT pending; deployment not authorised
- Governing source baseline: `QCoach_Studio_M5_7_R1_1_Interactive_Coach_Return_2026-12-04.zip` (`8a11e2e6c8a4788e433567b5e8fb5a57896b4cbd330d570eef3ae7e6e2a46be3`)
- Governing architecture pack: `QCoach_M5_8_Gate0_R2_Architecture_Decision_Pack_2026-12-04.zip` (`8e8890a45bf4ef57003ce67376496dbffe963fad7b98d6049dc81666bb1c6317`)
- Application display version: `7.5.5` (unchanged)
- Service worker cache key: `qcoach-studio-v7-5-5-m5-8-r1`
- Primary destinations: Learn, Songs, Stage, Tuner (unchanged)
- Instruments: Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium (6 equal instruments)
- M5.8 API Contract: `window.QCoach.coach.longitudinalEngine` (`schemaVersion: 1`, `algorithmVersion: 'm5.8-v1.0.0'`, methods: `getLongitudinalSnapshot`, `getMetricTrend`, `evaluateLongitudinalSeries`, `getContractMetadata`)
- Verification summary:
  - `node --test tests/m5_8_longitudinal_intelligence.test.js`: **7/7 passed** (exit `0`)
  - `node --test tests/*.test.js`: **158/158 passed** (0 failures, 0 skipped, exit `0`)
  - `python3 scripts/validate_and_build_packs.py --check`: 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors (exit `0`)
  - `python3 scripts/check_syntax_and_secrets.py`: 4 inline script blocks + `sw.js` + 58 `src/` modules (0 errors); 74 client files (0 secrets, exit `0`)
  - `python3 scripts/generate_all_song_artwork.py --check`: 221/221 songs verified, 0 files modified (exit `0`)
  - `python3 scripts/verify_m5_8_longitudinal_browser.py`: Desktop `1280x800` & Mobile `390x844` passed, 0 console errors, 0 uncaught exceptions (exit `0`)
- Governance: No GitHub writes, deployment, publication, or production Supabase changes performed.
