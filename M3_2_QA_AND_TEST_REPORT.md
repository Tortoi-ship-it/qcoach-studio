# QCoach Studio — M3.2 QA & Test Report (`v7.3.2-m3.2`)

## Environment & Provenance
- **Date (UTC):** 2026-12-02
- **Runtime:** Node.js `v18.20.4`, Python `3.11.2`, Linux x86_64 sandbox
- **Working Baseline Verified:** `qcoach_studio_v7_3_1_m3_1.zip` (`564de238d7c1265c1579e411c65b0b3c3909fa3589615b962454cc384ebe1512`)
- **Accepted Production Reference:** `qcoach_studio_v7_2_4_m2_3_R1_1.zip` (`47db7855085f9b2ddb23f5e659e585200ebb2c8a4dce35f3232b8448de5b6593`)

## Verification Categories (Strict Separation)

| Category | Executed? | Commands / Evidence | Result |
|---|---|---|---|
| **Static Scans & Content Validation** | **Yes** | `python3 scripts/validate_and_build_packs.py --packs-dir packs --check` & `python3 scripts/check_syntax_and_secrets.py` | **PASS** (6 syllabi, 216 songs, 0 errors; 33 `src/` modules + `sw.js` + 3 inline blocks 0 syntax errors; 49 files 0 secrets) |
| **Unit Tests** | **Yes** | `m0`, `m1`, `m2`, `m2_final_remediation_v722`, `m2_3_r1_1`, `m3` | **PASS** (`102/102` baseline + `20/20` M3.0) |
| **App Integration Tests** | **Yes** | `m2_remediation_integration`, `m2_3_unified_learn_and_onboarding`, `m2_3_r1_preference_isolation`, `m3_1_runtime_integration_and_integrity`, `m3_2_fidelity_and_live_harness` (real `index.html` DOM `vm` harness + real `packs/syllabus*.json` drills) | **PASS** (`10/10` M3.1 + `8/8` M3.2) |
| **Synthetic PCM Simulation** | **Yes** | Deterministic PCM generators in `m3`, `m3_1`, `m3_2` (multi-window capture, silence, clipping, noise, Bass E1 41.2 Hz + short-window guard, Guitar capo, Harmonica detuning, Harmonium Sargam) | **PASS** (Clearly classified as synthetic, NOT physical UAT) |
| **Manual Browser Checks** | **Not Performed** | Live browser DOM/WebAudio execution not run in headless sandbox | **Not performed** (See `M3_2_MANUAL_UAT_GUIDE.md`) |
| **Physical Instrument UAT** | **Not Performed** | Real Ukulele, Guitar, Piano, Bass, Harmonica, Harmonium acoustic tests | **Not performed** (Owner UAT later) |
| **Live Supabase / GitHub Pages Deployment** | **Not Performed** | Prohibited by governance | **Not performed** |

**Total Automated Tests Passed:** **140/140** (`exit code 0` on every command; full raw stdout/stderr in `M3_2_RAW_TEST_LOG.txt`).
