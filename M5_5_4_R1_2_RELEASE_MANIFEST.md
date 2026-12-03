# QCoach Studio M5.5.4 R1.2 — Release Manifest

- **Candidate Archive:** `QCoach_Studio_v7.5.5_M5.5.4_R1_2_Final_Stage_and_Language_Polish.zip`
- **Authorization Status:** `NOT AUTHORISED` — pending independent architect review
- **Working Baseline Archive:** `QCoach_Studio_v7.5.5_M5.5.4_R1_1_UX_Completion_and_Valid_Stage_Verification.zip`
- **Working Baseline SHA-256:** `95dd567720599f5bd6f2e773b44a350e2f68dbc50cfd1e6f9bad75258c4745bd`
- **Product Display Version:** `7.5.5`
- **Internal Milestone / Revision:** `M5.5.4` / `R1.2` (`7.5.5-m5.5.4-r1.2`)
- **Service Worker Cache Name:** `qcoach-studio-v7-5-5-m5-5-4-r1-2`
- **Environment Versions:** Node `v18.20.4`, Python `3.11.2`, Chromium `156.0.8078.73`
- **Validation Totals:**
  - `python3 scripts/validate_and_build_packs.py --check`: 6 packs, 216 unique songs, 194 YouTube-synced, 0 errors
  - `python3 scripts/check_syntax_and_secrets.py`: 4 inline script blocks + `sw.js` + 44 `src/` modules (0 errors), 60 client files secret scan (0 findings)
  - `node --test tests/*.test.js`: **82 passed, 0 failed, 0 skipped** (36 test files)
- **Protected Boundaries:** 58/58 protected files verified unchanged against R1.1 baseline.
- **Visual Evidence:** `M5_5_4_R1_2_VISUAL_EVIDENCE/` (7 PNGs + 7 JSON sidecars + `all_six_instruments_stage_state.json`).
- **Remote / Production Actions:** None. No GitHub, Supabase, or production actions performed.
