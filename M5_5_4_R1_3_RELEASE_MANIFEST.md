# QCoach Studio M5.5.4 R1.3 — Release Manifest

- **Candidate Archive:** `QCoach_Studio_v7.5.5_M5.5.4_R1_3_Single_Stage_Heading_Correction.zip`
- **Authorization Status:** `NOT AUTHORISED` — pending independent architect review
- **Working Baseline Archive:** `QCoach_Studio_v7.5.5_M5.5.4_R1_2_Final_Stage_and_Language_Polish.zip`
- **Working Baseline SHA-256:** `b661d896fe57b425660ffc022e9e5fe97034f3e7667623ac8cb61cbdaf70aeff`
- **Product Display Version:** `7.5.5`
- **Internal Milestone / Revision:** `M5.5.4` / `R1.3` (`7.5.5-m5.5.4-r1.3`)
- **Service Worker Cache Name:** `qcoach-studio-v7-5-5-m5-5-4-r1-3`
- **Environment:** Node `v18.20.4`, Python `3.11.2`, Chromium `156.0.8078.73`
- **Validation Totals:**
  - `python3 scripts/validate_and_build_packs.py --check`: 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors
  - `python3 scripts/check_syntax_and_secrets.py`: 4 inline scripts + `sw.js` + 44 `src/` modules (0 errors), 60 client files secret scan (0 findings)
  - `node --test tests/*.test.js`: **85 passed, 0 failed, 0 skipped** (37 test files)
- **Protected Boundaries:** 58/58 protected files unchanged against R1.2 baseline.
- **Visual Evidence:** `M5_5_4_R1_3_VISUAL_EVIDENCE/` (4 Stage PNGs + 4 JSON sidecars + `all_six_instruments_stage_state.json`).
- **Remote / Production Actions:** None. No GitHub, Supabase, or production operations performed.
