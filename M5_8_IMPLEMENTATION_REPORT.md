# QCoach Studio — M5.8 Implementation Report (Gate 1)

**Date:** 4 December 2026  
**Milestone:** M5.8 — Longitudinal Coaching Intelligence (Headless Core)  
**Return Status:** Candidate return — **NOT accepted, NOT publication-ready, Owner UAT not claimed**  
**Governing Source Baseline:** `QCoach_Studio_M5_7_R1_1_Interactive_Coach_Return_2026-12-04.zip` (`8a11e2e6c8a4788e433567b5e8fb5a57896b4cbd330d570eef3ae7e6e2a46be3`)  
**Governing Architecture:** `QCoach_M5_8_Gate0_R2_Architecture_Decision_Pack_2026-12-04.zip` (`8e8890a45bf4ef57003ce67376496dbffe963fad7b98d6049dc81666bb1c6317`)  
**Display Version:** `7.5.5` (unchanged)  
**Service Worker Cache Key:** `qcoach-studio-v7-5-5-m5-8-r1`

---

## 1. Implementation Summary

Implemented the approved, deterministic, read-only, in-memory longitudinal coaching intelligence module `src/coach/longitudinal-engine.js` (`window.QCoach.coach.longitudinalEngine`, `schemaVersion: 1`, `algorithmVersion: 'm5.8-v1.0.0'`) strictly per the approved Gate 0 R2 specification and Owner-approved DEC-01 through DEC-05 decisions:

- **Canonical 4-Method Public API (Gate 0 R2 `M5_8_API_CONTRACT.md`):**
  1. `getLongitudinalSnapshot(opts)` — reads scoped M3.1 state via `loadInstrumentAssessmentState(scopeOpts)` and evaluates all cohort-wide series.
  2. `getMetricTrend(opts)` — targeted single-metric lookup with pre-aggregation `taskId` filtering (`queryScope: 'task_scoped' | 'cohort_wide'`) and fail-closed multi-cohort disambiguation (`ambiguous_multiple_cohorts`).
  3. `evaluateLongitudinalSeries(records, opts)` — pure, storage-free evaluation over caller-supplied records.
  4. `getContractMetadata()` — returns frozen schema/algorithm version, supported instruments, active/deferred trend classes, approved thresholds, and the single canonical `reasonCodes` registry.
  - *Note on Gate 1 Kit Text vs. Governing Gate 0 R2 Contract:* `IMPLEMENTATION_TASK.md` Section A referenced `getLongitudinalSummary` / `getLongitudinalDiagnostics` in prose while simultaneously mandating exact adherence to `M5_8_API_CONTRACT.md` in the approved Gate 0 R2 pack and prohibiting undocumented public methods. Per `README.md` and `ACCEPTANCE_CRITERIA.md`, this implementation follows the governing Gate 0 R2 `M5_8_API_CONTRACT.md` verbatim (`getLongitudinalSnapshot`, `getMetricTrend`, `evaluateLongitudinalSeries`, `getContractMetadata`) and does not add undocumented methods.
- **Evidence Integrity & Comparability (Findings 1–6):**
  - Enforces the 5-part `cohortKey = (instrumentId, metricId, evidenceClass, rubricId, calibrationCohortId)` across all trend classes.
  - Explicitly maps persisted `recordedAt` → UTC ISO `capturedAt` before invoking `evidence-adapter.js` (`maxAgeMs: 30d`; M5.6's 7-day default remains untouched).
  - Canonical longitudinal fingerprint captures both `dimensionScores` and `metrics` separately prior to normalization with lexicographical key ordering, 3-decimal ratio normalization (`-0`→`0`), 64-bit dual-seed FNV-1a digest + exact canonical JSON equality check, exact-duplicate collapse, and full-group conflict quarantine.
  - Pre-adapter reconciliation fails closed on cross-bag same-key conflicts (`conflicting_cross_bag_metric_values`) and distinct-alias canonical collisions (`conflicting_metric_alias_values`), while deterministically collapsing agreeing normalized values (`collapsedMetricDuplicates`).
  - Pre-aggregation `taskId` filtering isolates task-scoped queries before `(cohortKey, sessionId)` aggregation and before sufficiency/freshness gates.
  - Canonical `diagnostics.exclusionsByReason` map satisfies exact conservation invariants across every API response.
- **Approved Product Semantics (DEC-01..DEC-05):**
  - 5 active classes (`improving`, `stable`, `inconsistent`, `needs_attention`, `insufficient_evidence`); `plateau_suspected` deferred and never emitted.
  - Sufficiency/freshness: `>= 4` distinct comparable `sessionId`s, `>= 3` elapsed UTC days (`72h`), `30`-day rolling window, latest session `<= 14` days, `<= +15m` future skew clamped (`> +15m` excluded).
  - Precedence: `range > 0.200` → `inconsistent`, else `delta >= +0.050` → `improving`, else `delta <= -0.050` → `needs_attention`, else `stable`.
  - Provenance: `verified`, `observed`, `client_reported` accepted with zero trust upgrades; `heuristic`/`unassessable` excluded; evidence classes strictly separated.
- **Minimal Registration & Service Worker (DEC-06, DEC-07, DEC-08):**
  - Added single `<script src="./src/coach/longitudinal-engine.js"></script>` in `index.html` (zero DOM/UI/navigation changes; 4 primary destinations unchanged).
  - Bumped `sw.js` `CACHE_NAME` and `src/core/config.js` `serviceWorkerCacheName` to `'qcoach-studio-v7-5-5-m5-8-r1'` and precached `./src/coach/longitudinal-engine.js`.
  - Zero changes to `src/coach/qa-engine.js`, Guided Practice, M3 assessment/mastery, M5 achievements, or Supabase/database schemas. Zero persisted derived cache or new `localStorage` keys.
