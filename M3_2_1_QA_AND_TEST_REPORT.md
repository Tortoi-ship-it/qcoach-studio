# QCoach Studio — M3.2.1 QA & Test Report (`v7.3.2-m3.2.1`)

## Environment
- **Date (UTC):** 2026-12-02
- **Runtime:** Node.js `v18.20.4`, Python `3.11.2`, Linux x86_64 sandbox
- **Working Source Verified:** `qcoach_studio_v7_3_2_m3_2.zip` (`d7fb43041731388ae48c69e024179b15f9d0ef7042751f9523835b590b3d871d`)

## Categorised Verification Summary

| Category | Executed? | Evidence | Result |
|---|---|---|---|
| **Static Scans & Content Validation** | **Yes** | `validate_and_build_packs.py --packs-dir packs --check` (0 err, 6 syllabi, 216 songs); `check_syntax_and_secrets.py` (0 syntax err across 33 `src/` modules + `sw.js` + 3 inline blocks; 0 secrets across 49 files) | **PASS** (`exit 0`) |
| **Unit Tests** | **Yes** | `m0` (16), `m1` (13), `m2` (13), `m2_final_remediation_v722` (20), `m2_3_r1_1` (13), `m3` (20) | **PASS** (`exit 0`) |
| **App Integration Tests** | **Yes** | `m2_remediation_integration` (7), `m2_3_unified_learn_and_onboarding` (13), `m2_3_r1_preference_isolation` (7), `m3_1_runtime_integration_and_integrity` (10), `m3_2_fidelity_and_live_harness` (8), `m3_2_1_corrective_verification` (3 groups covering all 15 real control IDs + 6 instruments + 6 mandatory negative cases) | **PASS** (`exit 0`) |
| **Synthetic PCM Simulation** | **Yes** | Multi-note 8-note scales across all 6 instruments (exact octave + order), tonic-only/repeated/missing/reordered/wrong-octave/extra-note negative cases, 4-chord ordered progressions (`C-F-G-C`) vs first-chord-only/wrong-order/missing-chord negative cases | **PASS** (Synthetic PCM only — NOT physical instrument UAT) |
| **Manual Browser / WebAudio Checks** | **Not Performed** | Not executed in headless sandbox | **Not performed** |
| **Physical Instrument UAT** | **Not Performed** | Owner UAT later after approval | **Not performed** |
| **Live Supabase / GitHub Pages** | **Not Performed** | Prohibited by governance | **Not performed** |

**Total Automated Tests Passed:** **143/143** (140/140 M3.2 + 3/3 new M3.2.1 suites; full raw output in `M3_2_1_RAW_TEST_LOG.txt`).
