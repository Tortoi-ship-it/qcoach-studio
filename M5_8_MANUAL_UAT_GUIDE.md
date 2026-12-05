# QCoach Studio — M5.8 Manual UAT & Verification Guide

*(Owner UAT is optional and occurs at the Product Owner's convenience; it has not been executed by the developer.)*

## 1. Local Static Serve Check
1. Extract the complete M5.8 ZIP to a local directory and serve over `http://localhost` (e.g., `python3 -m http.server 8000`).
2. Open the app in a desktop browser (`1280x800`) and mobile viewport (`390x844`).
3. Confirm the 4 primary destinations (**Learn**, **Songs**, **Stage**, **Tuner**) render identically to M5.7 R1.1 with zero console errors and zero new M5.9 UI screens.

## 2. DevTools Console Smoke Check (Headless M5.8 API)
Open Browser DevTools Console and run:
```js
const meta = QCoach.coach.longitudinalEngine.getContractMetadata();
console.log(meta.schemaVersion, meta.algorithmVersion, meta.activeTrendClasses, meta.deferredTrendClasses);
const snap = QCoach.coach.longitudinalEngine.getLongitudinalSnapshot({ instrumentId: 'ukulele' });
console.log(snap.status, snap.scopeId, snap.diagnostics.exclusionsByReason);
```
Expected:
- `schemaVersion === 1`, `algorithmVersion === 'm5.8-v1.0.0'`
- `activeTrendClasses`: `['improving', 'stable', 'inconsistent', 'needs_attention', 'insufficient_evidence']`
- `deferredTrendClasses`: `['plateau_suspected']`
- `Object.isFrozen(snap) === true` and zero new keys added to `localStorage`.

## 3. Service Worker Cache Transition Check
1. Open DevTools → Application → Cache Storage.
2. Confirm `qcoach-studio-v7-5-5-m5-8-r1` is created, contains `./src/coach/longitudinal-engine.js`, and retires `qcoach-studio-v7-5-5-m5-6-r1` upon activation.
3. Toggle Offline in DevTools Network tab, reload the page, and confirm the app loads offline cleanly.
