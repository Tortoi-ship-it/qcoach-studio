# QCoach Studio — Final Remediation Change Inventory
**Date:** 4 December 2026  
**Baseline:** `QCoach_Combined_M5_6_Integration_UAT_Correction_02_Complete_Return_2026-12-04.zip` (`v7.5.5`)  
**Updated SW Cache Key:** `qcoach-studio-v7-5-5-m5-6-r1` (`displayVersion: '7.5.5'` unchanged)

| File | Scope | Summary of Change | Boundary Status |
|---|---|---|---|
| `sw.js` | R1 | Advanced `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-6-r1'`. Preserved `CORE_ASSETS`, `install`, selective `qcoach-studio-*` `activate` cleanup, `skipWaiting()`, `clients.claim()`, and offline `fetch` fallback unchanged. | Permitted (R1) |
| `src/core/config.js` | R1 | Updated `APP_META.serviceWorkerCacheName` to `'qcoach-studio-v7-5-5-m5-6-r1'` (`displayVersion: '7.5.5'` unchanged). | Permitted (R1 alignment) |
| `index.html` | R2 | Added accessible `role="region"` on `#toastContainer`; implemented keyed deduplication, live-region discipline, dismiss button, `dismissToast()`, and `clearMicNotice()` in `showToast()`; gated passive insecure-context Stage entry (`trigger: 'auto_stage_entry'`); removed redundant double `startChordListener()` call in `launchDrillOnStage()`; cleared stale mic notice on mic success, instrument switch (`syncInstrumentUi`), and leaving Stage/Tuner. Preserved mic ownership, Stage cleanup, audio/pitch/assessment semantics. | Permitted (R2) |
| `README.md` | R1 | Updated active Service Worker cache key references to `qcoach-studio-v7-5-5-m5-6-r1` (preserving prior key in lineage note). | Permitted (docs) |
| `tests/final_remediation_sw_and_mic_notice.test.js` | R1 + R2 | Added 12 new automated tests covering all 7 R1 SW lifecycle/migration/offline proofs and all 8 R2 notice deduplication/a11y/context proofs. | Permitted (new tests) |
| `tests/m2_ux_migration_and_entitlements.test.js`, `tests/m2_3_unified_learn_and_onboarding.test.js`, `tests/m4_song_links_and_learn_ui_integration.test.js`, `tests/m5_5_1_r1_corrective_regression.test.js`, `tests/m5_5_2_universal_stage_architecture.test.js`, `tests/m5_5_3_learn_workspace_redesign.test.js`, `tests/m5_5_4_focused_musician_ux_and_coach_presence.test.js`, `tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js`, `tests/m5_5_4_r1_2_final_ux_polish.test.js`, `tests/m5_5_4_r1_3_single_stage_heading.test.js`, `tests/visual_fidelity_v1.test.js` | R1 | Aligned active SW cache key string expectations from `'qcoach-studio-v7-5-5-m5-5-4-r1-3-1'` to `'qcoach-studio-v7-5-5-m5-6-r1'`. No test weakened, skipped, or removed. | Permitted (R1 test alignment) |
| `scripts/verify_final_remediation_browser.py` | R1 + R2 | Added zero-dependency Chromium CDP browser verification script capturing insecure harness and simulated-HTTPS media notice traces and screenshots. | Permitted (verification) |
| `FINAL_REMEDIATION_EVIDENCE/*` | R1 + R2 | Fresh browser trace JSON, 4 Chromium PNG screenshots, and unedited raw verification command logs. | Permitted (evidence) |
| `FINAL_REMEDIATION_*.md` | R1 + R2 | Cache migration report, mic notice root-cause report, change inventory, acceptance traceability, known limitations, and return report. | Permitted (reports) |
| `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt` | Packaging | Regenerated fresh SHA-256 checksums covering every file in the complete return package. | Permitted (integrity) |

## Protected Boundaries Untouched
- `src/stage/*`, `src/instruments/*`, `src/coach/*`, `src/core/visual-fidelity.js`, `src/core/navigation.js`, `src/core/coach-speech.js`, assessment/achievement/storage/cloud-sync modules, `packs/*`, and `supabase/*` were **not modified**.
- No Supabase migrations, production writes, GitHub pushes, or deployments were performed.
