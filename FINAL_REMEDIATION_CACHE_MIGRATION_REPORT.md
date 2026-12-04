# QCoach Studio — Service Worker Cache Migration Report (R1)
**Date:** 4 December 2026  
**Product Display Version:** `7.5.5` (unchanged)  
**Previous Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-5-4-r1-3-1`  
**New Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-6-r1`  
**Status:** Returned for independent architect review (not accepted; not owner-approved; not authorised for publication).

## 1. Cache Identifier Advancement
- Updated `CACHE_NAME` in `sw.js` from `'qcoach-studio-v7-5-5-m5-5-4-r1-3-1'` to `'qcoach-studio-v7-5-5-m5-6-r1'`.
- Updated `APP_META.serviceWorkerCacheName` in `src/core/config.js` to `'qcoach-studio-v7-5-5-m5-6-r1'` while preserving `displayVersion: '7.5.5'`.
- Why `qcoach-studio-v7-5-5-m5-6-r1`: deterministic, unique to this combined M5.6 + UAT Correction 02 + Final Remediation R1 candidate, and satisfies the existing strict M1 cache-key format invariant (`tests/m1_architecture_and_instruments.test.js:348`) without loosening any existing test.
- Updated active cache references in `README.md` and the 11 existing test files that hard-coded the prior active cache key. Historical archival reports from earlier milestones were preserved verbatim as lineage records.

## 2. Safe Cache Lifecycle Verification
- **Install:** Opens `qcoach-studio-v7-5-5-m5-6-r1`, precaches all 72 declared `CORE_ASSETS` (application shell, manifest, icons, 6 SVG illustrations, all 54 `./src/**/*.js` modules including all 9 `./src/coach/*.js` modules, and all 7 `./packs/*.json` syllabi/manifest files), and invokes `self.skipWaiting()`.
- **Asset integrity:** Automated test `R1-01` verified every non-root `CORE_ASSETS` path exists on disk and contains zero cache-busting query parameters.
- **Activate:** Deletes **only** obsolete caches matching `k !== CACHE_NAME && k.startsWith('qcoach-studio-')` (including `qcoach-studio-v7-5-5-m5-5-4-r1-3-1`, `qcoach-studio-v7-5-5-m5-5-3`, and `qcoach-studio-v7-0-5-m0`), preserves unrelated origin caches (`other-app-cache`, `third-party-assets-v1`), and invokes `self.clients.claim()`.
- **Upgrade & Offline Fallback:** Automated tests `R1-06` and `R1-07` verified a previously installed PWA holding a stale `qcoach-studio-v7-5-5-m5-5-4-r1-3-1` shell upgrades cleanly upon activation and continues serving `./index.html` (including query-bearing PWA start URLs via `ignoreSearch: true`), `./src/coach/coach-integration.js`, and `./packs/syllabus.json` when offline.

## 3. Automated Evidence
- `tests/final_remediation_sw_and_mic_notice.test.js` (`R1-01` through `R1-07`): **PASS**
- `tests/m5_5_1_r1_corrective_regression.test.js` (SW install/activate/fetch isolation): **PASS**
- `tests/m1_architecture_and_instruments.test.js` (M1+ cache bump & full precache verification): **PASS**
- Full suite (`node --test tests/*.test.js`): **120/120 PASS** (see `FINAL_REMEDIATION_EVIDENCE/raw_verification_logs.txt`).
