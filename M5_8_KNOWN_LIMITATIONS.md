# QCoach Studio — M5.8 Known Limitations (Gate 1)

1. **Headless API Only (No M5.9 UI):** M5.8 intentionally exposes zero new user-facing screens, cards, or navigation destinations (DEC-06). Visual presentation of longitudinal trends is scoped to future milestone M5.9.
2. **Gate 1 Kit Prose vs. Governing Gate 0 R2 Method Names:** `IMPLEMENTATION_TASK.md` Section A mentioned `getLongitudinalSummary`/`getLongitudinalDiagnostics` in prose while mandating exact conformance to Gate 0 R2 `M5_8_API_CONTRACT.md` without undocumented methods. Per governing Gate 0 R2 `M5_8_API_CONTRACT.md`, `window.QCoach.coach.longitudinalEngine` exposes exactly `getLongitudinalSnapshot`, `getMetricTrend`, `evaluateLongitudinalSeries`, and `getContractMetadata`.
3. **Provisional Heuristic Rubrics & No Cross-Rubric Calibration Table in v1:** All 12 baseline rubrics in `assessment-contracts.js` carry `calibrationStatus: 'provisional_heuristic'`. Different rubrics or difficulty tiers never blend without a future validated `calibrationEquivalenceVersion` contract.
4. **Plateau Detection Deferred (DEC-05):** `plateau_suspected` is intentionally deferred and never emitted in M5.8 v1.
5. **Local Storage Attempt Cap (`MAX_STORED_ATTEMPTS = 250`):** M3.1 caps locally persisted attempts at 250 per instrument per scope; older in-window attempts pruned by M3.1 are unavailable to M5.8.
6. **Sandbox Browser Smoke Test Scope:** Chromium CDP smoke verification ran offline via `Page.setDocumentContent` on `about:blank` with an in-memory `localStorage` shim; live IndexedDB, live production Supabase sync, and live HTTPS service-worker registration were NOT executed in this sandbox and must be verified during owner deployment/UAT.
7. **Owner UAT Pending:** Owner UAT has not been performed and is not claimed.
