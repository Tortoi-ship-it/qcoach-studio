# QCoach Studio — Service Worker R3 Remediation Report
**Date:** 4 December 2026  
**Baseline:** `QCoach_SW_R3_Developer_Kit` (exact `QCoach_Final_Remediation_R1_R2` return)  
**Product Display Version:** `7.5.5` (unchanged)  
**Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-6-r1` (unchanged)  
**Status:** Returned for independent architect review (**not accepted; not owner-approved; not authorised for publication**).

## 1. Root Cause
In `sw.js`, the `install` event listener previously executed:
```js
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {}));
  self.skipWaiting();
});
```
This created two P1 reliability defects:
1. `.catch(() => {})` silently swallowed any rejection from `cache.addAll(CORE_ASSETS)`, allowing the candidate Service Worker install event to succeed with an incomplete offline shell cache.
2. `self.skipWaiting()` was invoked synchronously outside `event.waitUntil(...)`, independent of whether precaching succeeded or failed.

## 2. Exact Files Changed and Why
- **`sw.js`**: Replaced the `install` event listener so `event.waitUntil(...)` awaits `caches.open(CACHE_NAME)` and `cache.addAll(CORE_ASSETS)` first, invokes `await self.skipWaiting()` strictly after `addAll` resolves, and on precache failure attempts best-effort `await caches.delete(CACHE_NAME)` (touching only the candidate cache) before re-throwing the original error so installation fails cleanly. Preserved `CACHE_NAME`, `CORE_ASSETS`, `activate`, and `fetch` unchanged.
- **`tests/r3_service_worker_install_reliability.test.js`**: Added 3 focused VM-executed Service Worker regression tests proving the complete success path, failure path, and cleanup-failure error-preservation path against the real `sw.js` install listener.
- **`R3_SERVICE_WORKER_REMEDIATION_REPORT.md`, `R3_CHANGE_INVENTORY.md`, `R3_VALIDATION_LOG.txt`**: Added required R3 remediation documentation and exact unedited validation logs.
- **`CHECKSUMS_SHA256.txt`, `SHA256SUMS.txt`**: Rebuilt SHA-256 manifests covering every delivered file in the repository.

## 3. Before / After Install Lifecycle Behaviour
| Aspect | Before (R1/R2 Baseline) | After (R3 Remediation) |
|---|---|---|
| `event.waitUntil(...)` tracking | Swallowed `addAll` rejections via `.catch(() => {})` | Tracks full `async` IIFE (`caches.open` → `cache.addAll` → `self.skipWaiting`) and rejects on precache failure |
| `self.skipWaiting()` timing | Called immediately & unconditionally outside `waitUntil` | Called once via `await self.skipWaiting()` strictly after `cache.addAll(CORE_ASSETS)` resolves; never called on failure |
| Precache failure cleanup | Left partial candidate cache behind | Best-effort `caches.delete(CACHE_NAME)` removes only the failed candidate cache; predecessor `qcoach-studio-*` and unrelated caches remain untouched |
| Error propagation when cleanup fails | N/A | Nested `try/catch` around `caches.delete(CACHE_NAME)` guarantees the original precache error is re-thrown intact |
| `activate` & `fetch` behaviour | Selective `qcoach-studio-*` cleanup + `clients.claim()` + offline fallback | Preserved unchanged |

## 4. Success-Path & Failure-Path Test Evidence
Executed directly against `sw.js` in Node VM (`tests/r3_service_worker_install_reliability.test.js`):
- **`R3-SUCCESS` (PASS):** Proved `event.waitUntil` receives a single Promise, `caches.open('qcoach-studio-v7-5-5-m5-6-r1')` is called, `cache.addAll` receives all 72 declared `CORE_ASSETS`, `self.skipWaiting()` is `0` while `addAll` is pending and `1` strictly after `addAll` resolves (verified order `['caches.open:qcoach-studio-v7-5-5-m5-6-r1', 'cache.addAll:start', 'cache.addAll:resolved', 'self.skipWaiting']`), and `caches.delete` is never called.
- **`R3-FAILURE` (PASS):** Simulated `cache.addAll` rejecting with a known `Error`; proved the `waitUntil` promise rejects with that exact error instance, `self.skipWaiting()` is `0`, `self.clients.claim()` is `0`, `caches.delete` is called with only `['qcoach-studio-v7-5-5-m5-6-r1']`, and both predecessor (`qcoach-studio-v7-5-5-m5-5-4-r1-3-1`) and unrelated (`other-app-cache`) caches and their entries remain untouched.
- **`R3-FAILURE-CLEANUP-ERROR` (PASS):** Simulated both `cache.addAll` rejecting with `precacheError` and `caches.delete` rejecting with `cleanupError`; proved the `waitUntil` promise still rejects with the exact `precacheError` (never masked by `cleanupError`), `self.skipWaiting()` is `0`, and predecessor/unrelated caches remain untouched.

## 5. Validation Commands & Exact Outcomes
Full unedited command outputs and exit codes are recorded in `R3_VALIDATION_LOG.txt`:
1. `node --test tests/r3_service_worker_install_reliability.test.js` → **PASS** (`3/3` passed, `0` failed, `0` skipped, exit code `0`)
2. `node --test tests/*.test.js` → **PASS** (`123/123` passed, `0` failed, `0` skipped, `0` cancelled, exit code `0`)
3. `python3 scripts/validate_and_build_packs.py --check` → **PASS** (`6` syllabi / `362` drills, `6` song packs / `216` unique songs, `194` YouTube-synced, `0` errors, exit code `0`)
4. `python3 scripts/check_syntax_and_secrets.py` → **PASS** (`4` inline scripts + `sw.js` + `54` `src/` modules: `0` syntax errors; `70` client files: `0` secrets, exit code `0`)
5. `sha256sum -c CHECKSUMS_SHA256.txt` → **PASS** (verified in-place and after clean extraction to a fresh temporary directory, exit code `0`)

## 6. Boundary & Governance Confirmation
- No unrelated modules, application features, `index.html`, `src/*`, `packs/*`, `CACHE_NAME`, `displayVersion`, Supabase schema/RLS, production data, GitHub repository, or deployments were modified.
- No existing tests or mocks were weakened, skipped, or altered.
- Live GitHub Pages HTTPS Service Worker upgrade and real-browser microphone UAT remain pending owner execution after architect acceptance.
