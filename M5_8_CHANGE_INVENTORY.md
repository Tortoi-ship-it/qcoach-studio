# QCoach Studio — M5.8 Change Inventory (Gate 1)

**Governing Baseline:** `QCoach_Studio_M5_7_R1_1_Interactive_Coach_Return_2026-12-04.zip`  
**Baseline SHA-256:** `8a11e2e6c8a4788e433567b5e8fb5a57896b4cbd330d570eef3ae7e6e2a46be3`

---

## 1. Added Application, Test & Verification Files

| File | Purpose |
|---|---|
| `src/coach/longitudinal-engine.js` | New M5.8 headless, read-only, deterministic longitudinal coaching intelligence engine (`schemaVersion: 1`, `algorithmVersion: 'm5.8-v1.0.0'`). |
| `tests/m5_8_longitudinal_intelligence.test.js` | New automated Node test suite (7 comprehensive test groups covering Gate 1 `TEST_PROTOCOL.md` Sections A–F and Gate 0 R2 matrix). |
| `scripts/verify_m5_8_longitudinal_browser.py` | New headless Chromium CDP desktop (`1280x800`) and mobile (`390x844`) smoke verification script. |
| `M5_8_BROWSER_EVIDENCE/m5_8_browser_smoke_results.json` | Machine-readable Chromium desktop/mobile verification sidecar. |
| `M5_8_BROWSER_EVIDENCE/m5_8_smoke_desktop_1280x800.png` | Desktop viewport browser smoke screenshot. |
| `M5_8_BROWSER_EVIDENCE/m5_8_smoke_mobile_390x844.png` | Mobile viewport browser smoke screenshot. |

## 2. Modified Application Files

| File | Exact Change |
|---|---|
| `index.html` | Added single `<script src="./src/coach/longitudinal-engine.js"></script>` tag after `interactive-coach-ui.js`. Zero DOM, UI, CSS, or navigation changes. |
| `src/core/config.js` | Updated `APP_META.serviceWorkerCacheName` from `'qcoach-studio-v7-5-5-m5-6-r1'` to `'qcoach-studio-v7-5-5-m5-8-r1'`. (`displayVersion: '7.5.5'` unchanged.) |
| `sw.js` | Bumped `CACHE_NAME` to `'qcoach-studio-v7-5-5-m5-8-r1'` and appended `'./src/coach/longitudinal-engine.js'` to `CORE_ASSETS`. |

## 3. Updated Regression Test Metadata Assertions Only

Updated only the expected SW cache key (`qcoach-studio-v7-5-5-m5-6-r1` → `qcoach-studio-v7-5-5-m5-8-r1`) and exact module counts (`57` → `58` local scripts in `index.html`; `12` → `13` files in `src/coach/`) in existing regression tests:
- `tests/final_remediation_sw_and_mic_notice.test.js`
- `tests/m2_3_unified_learn_and_onboarding.test.js`
- `tests/m2_ux_migration_and_entitlements.test.js`
- `tests/m4_song_links_and_learn_ui_integration.test.js`
- `tests/m5_5_1_r1_corrective_regression.test.js`
- `tests/m5_5_2_universal_stage_architecture.test.js`
- `tests/m5_5_3_learn_workspace_redesign.test.js`
- `tests/m5_5_4_focused_musician_ux_and_coach_presence.test.js`
- `tests/m5_5_4_r1_1_ux_completion_and_stage_verification.test.js`
- `tests/m5_5_4_r1_2_final_ux_polish.test.js`
- `tests/m5_5_4_r1_3_single_stage_heading.test.js`
- `tests/m5_6_virtual_coach_foundation.test.js`
- `tests/r3_service_worker_install_reliability.test.js`
- `tests/visual_fidelity_v1.test.js`

## 4. Protected Areas Confirmed Unmodified
- `src/coach/qa-engine.js` — **0 bytes changed**
- `src/coach/guided-practice.js` & `src/coach/interactive-coach-ui.js` — **0 bytes changed**
- `src/coach/evidence-adapter.js` & `src/coach/specialist-registry.js` — **0 bytes changed**
- `src/core/assessment-*.js` & `src/core/achievement-*.js` — **0 bytes changed**
- `supabase/` schemas, migrations, RLS, RPCs — **0 bytes changed**
- `packs/` & `assets/` — **0 bytes changed**

## 5. Added / Updated M5.8 Documentation Files
- `M5_8_IMPLEMENTATION_REPORT.md`, `M5_8_ACCEPTANCE_TRACEABILITY.md`, `M5_8_CHANGE_INVENTORY.md`, `M5_8_KNOWN_LIMITATIONS.md`, `M5_8_QA_AND_TEST_REPORT.md`, `M5_8_SECURITY_DATA_INTEGRITY_REPORT.md`, `M5_8_RELEASE_MANIFEST.md`, `M5_8_MANUAL_UAT_GUIDE.md`, `M5_8_RAW_TEST_LOG.txt`, `PROJECT_MANIFEST.md`, `SESSION_HANDOFF.md`, `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`.
