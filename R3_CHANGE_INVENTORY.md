# QCoach Studio — R3 Change Inventory
**Date:** 4 December 2026  
**Baseline:** `QCoach_SW_R3_Developer_Kit` (`v7.5.5`, SW cache `qcoach-studio-v7-5-5-m5-6-r1`)

| File | Action | Reason | Scope Status |
|---|---|---|---|
| `sw.js` | Modified (lines 77–91) | Replaced `install` listener so `event.waitUntil` awaits `caches.open(CACHE_NAME)` and `cache.addAll(CORE_ASSETS)`, calls `await self.skipWaiting()` only after precache succeeds, and on failure performs best-effort `caches.delete(CACHE_NAME)` before re-throwing the original error. `CACHE_NAME`, `CORE_ASSETS`, `activate`, and `fetch` unchanged. | Authorised (R3 core fix) |
| `tests/r3_service_worker_install_reliability.test.js` | Added | Added 3 VM-executed regression tests proving SW install success ordering, failure propagation + candidate-only cleanup, and original error preservation when cleanup fails. | Authorised (R3 tests) |
| `R3_SERVICE_WORKER_REMEDIATION_REPORT.md` | Added | Concise R3 remediation report covering root cause, before/after lifecycle, test evidence, validation outcomes, and boundary confirmation. | Authorised (R3 report) |
| `R3_CHANGE_INVENTORY.md` | Added | Exact inventory of R3 file changes and untouched boundaries. | Authorised (R3 report) |
| `R3_VALIDATION_LOG.txt` | Added | Unedited raw output, test counts, and exit codes for all required validation commands. | Authorised (R3 evidence) |
| `CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt` | Regenerated | Fresh SHA-256 checksum manifest covering all delivered project files. | Authorised (R3 packaging) |

## Untouched Boundaries
- `index.html`, `manifest.webmanifest`, `src/**`, `packs/**`, `assets/**`, `supabase/**`, `scripts/**`, and all 43 pre-existing test files in `tests/` were **not modified**.
- Kit instruction files (`R3_DEVELOPER_INSTRUCTIONS.md`, `R3_KIT_README.md`, `R3_BASELINE_SHA256.txt`) are excluded from the returned project root.
