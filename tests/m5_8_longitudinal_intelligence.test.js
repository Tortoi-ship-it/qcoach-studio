'use strict';

/**
 * QCoach Studio — M5.8 Longitudinal Coaching Intelligence Automated Test Suite
 *
 * Covers Gate 0 R2 Acceptance Matrix & Gate 1 TEST_PROTOCOL.md Sections A–F:
 * - A. Decision & Classification (exact boundaries +0.050, -0.050, range 0.200, precedence, zero plateau_suspected)
 * - B. Sufficiency & Freshness (3 vs 4 sessions, 71h59m59.999s vs 72h, 14d vs 14d+1ms, 30d vs 30d+1ms, +15m clock skew)
 * - C. Evidence Integrity (dimensionScores & metrics canonical fingerprint, cross-bag conflicts, alias collisions, quarantine)
 * - D. Comparability & Pre-Aggregation Task Isolation (5-part cohort, session partitioning, task A vs B isolation)
 * - E. Provenance, Confidence & Interruption Filtering (verified/observed/client_reported, zero trust upgrade)
 * - F. Scope, Read-Only & Regression Guards (6 instruments, guest/account A/B, zero writes, SW M5.8 lifecycle, qa-engine untouched)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');

// Load dependencies into global QCoach namespace cleanly
require(path.join(ROOT, 'src/core/config.js'));
require(path.join(ROOT, 'src/core/storage.js'));
require(path.join(ROOT, 'src/core/assessment-contracts.js'));
require(path.join(ROOT, 'src/core/assessment-engine.js'));
require(path.join(ROOT, 'src/core/assessment-store.js'));
require(path.join(ROOT, 'src/coach/specialist-registry.js'));
require(path.join(ROOT, 'src/coach/evidence-adapter.js'));
const engine = require(path.join(ROOT, 'src/coach/longitudinal-engine.js'));

const NOW_ISO = '2026-12-04T12:00:00.000Z';
const NOW_MS = Date.parse(NOW_ISO);
const DAY_MS = 24 * 60 * 60 * 1000;

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    key(i) { return Array.from(map.keys())[i] || null; },
    get length() { return map.size; },
    snapshot() { return JSON.stringify(Array.from(map.entries()).sort()); }
  };
}

function mkAttempt(overrides) {
  return Object.assign({
    schemaVersion: 1,
    attemptId: 'att-1',
    sessionId: 'sess-1',
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1',
    rubricId: 'uke_chord_progression_v1',
    rubricPassScore: 72,
    evidenceClass: 'audio_independent',
    score: 80,
    confidence: 'high',
    interrupted: false,
    verification_status: 'client_reported',
    metrics: { chord_accuracy: 0.8 },
    recordedAt: new Date(NOW_MS - 1 * DAY_MS).toISOString()
  }, overrides || {});
}

function mkFourSessionSeries(values, overridesFn) {
  const offsetsDays = [10, 7, 4, 1];
  return values.map((val, idx) => {
    const base = mkAttempt({
      attemptId: `att-${idx + 1}`,
      sessionId: `sess-${idx + 1}`,
      metrics: { chord_accuracy: val },
      recordedAt: new Date(NOW_MS - offsetsDays[idx] * DAY_MS).toISOString()
    });
    return typeof overridesFn === 'function' ? Object.assign(base, overridesFn(idx, val)) : base;
  });
}

function assertDiagnosticsInvariants(diag) {
  const meta = engine.getContractMetadata();
  assert.strictEqual(Object.prototype.hasOwnProperty.call(diag, 'exclusions'), false, 'Must never expose bare diagnostics.exclusions');
  assert.strictEqual(typeof diag.exclusionsByReason, 'object');
  const recSet = new Set(meta.reasonCodes.recordExclusions);
  const metSet = new Set(meta.reasonCodes.metricExclusions);
  let recSum = 0;
  let metSum = 0;
  for (const [k, v] of Object.entries(diag.exclusionsByReason)) {
    assert(recSet.has(k) || metSet.has(k), `Undeclared reason code in exclusionsByReason: ${k}`);
    assert.strictEqual(typeof v, 'number');
    if (recSet.has(k)) recSum += v;
    if (metSet.has(k)) metSum += v;
  }
  assert.strictEqual(diag.excludedRecordCount, recSum, 'excludedRecordCount must equal sum of record-level exclusions');
  assert.strictEqual(diag.excludedMetricObservationCount, metSum, 'excludedMetricObservationCount must equal sum of metric-level exclusions');
  assert.strictEqual(
    Object.values(diag.exclusionsByReason).reduce((a, b) => a + b, 0),
    diag.excludedRecordCount + diag.excludedMetricObservationCount
  );
  assert.strictEqual(
    diag.quarantinedConflictCount,
    diag.exclusionsByReason.conflicting_longitudinal_payload || 0
  );
  assert.strictEqual(
    diag.quarantinedConflictCount,
    diag.conflicts.reduce((acc, c) => acc + c.quarantinedCount, 0)
  );
}

// =========================================================================
// SECTION A: DECISION & CLASSIFICATION (DEC-01, DEC-04, DEC-05)
// =========================================================================

test('M5.8-A01: Exact +0.050 improving, +0.049 stable, -0.050 needs_attention, -0.049 stable, range 0.200 vs 0.201 precedence, zero plateau_suspected', () => {
  // Exact +0.050 -> improving (range = 0.050 <= 0.200)
  const imp = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.70, 0.70, 0.75, 0.75]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(imp.series[0].trendClass, 'improving');
  assert.strictEqual(imp.series[0].delta, 0.05);
  assert.strictEqual(imp.series[0].range, 0.05);
  assertDiagnosticsInvariants(imp.diagnostics);

  // +0.049 -> stable
  const stUp = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.700, 0.700, 0.749, 0.749]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(stUp.series[0].trendClass, 'stable');
  assert.strictEqual(stUp.series[0].delta, 0.049);

  // Exact -0.050 -> needs_attention
  const dec = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.80, 0.80, 0.75, 0.75]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(dec.series[0].trendClass, 'needs_attention');
  assert.strictEqual(dec.series[0].delta, -0.05);

  // -0.049 -> stable
  const stDn = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.800, 0.800, 0.751, 0.751]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(stDn.series[0].trendClass, 'stable');
  assert.strictEqual(stDn.series[0].delta, -0.049);

  // Exact range === 0.200 does NOT trigger inconsistent; delta = +0.200 -> improving
  const rng200 = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.60, 0.60, 0.80, 0.80]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(rng200.series[0].range, 0.2);
  assert.strictEqual(rng200.series[0].trendClass, 'improving');

  // range === 0.201 triggers inconsistent EVEN WHEN delta >= +0.050 (proves Gate 0 R2 precedence: inconsistent checked first)
  const rng201 = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.600, 0.600, 0.801, 0.801]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(rng201.series[0].range, 0.201);
  assert.strictEqual(rng201.series[0].delta, 0.201);
  assert.strictEqual(rng201.series[0].trendClass, 'inconsistent');

  // Sustained high-score flatness remains 'stable' (never emits plateau_suspected)
  const flat = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.92, 0.92, 0.92, 0.92]), { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(flat.series[0].trendClass, 'stable');
  const meta = engine.getContractMetadata();
  assert(!meta.activeTrendClasses.includes('plateau_suspected'));
  assert(meta.deferredTrendClasses.includes('plateau_suspected'));
});

// =========================================================================
// SECTION B: SUFFICIENCY & FRESHNESS BOUNDARIES (DEC-02)
// =========================================================================

test('M5.8-B01: Exact sufficiency & freshness boundaries (3 vs 4 sessions, 72h span, 14d freshness, 30d window, +15m clock skew)', () => {
  // 3 distinct sessions (even with repeated attempts in same session) -> insufficient_evidence
  const threeSess = [
    mkAttempt({ attemptId: 'a1', sessionId: 's1', recordedAt: new Date(NOW_MS - 10 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'a2', sessionId: 's1', recordedAt: new Date(NOW_MS - 10 * DAY_MS + 60000).toISOString() }),
    mkAttempt({ attemptId: 'a3', sessionId: 's2', recordedAt: new Date(NOW_MS - 5 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'a4', sessionId: 's3', recordedAt: new Date(NOW_MS - 1 * DAY_MS).toISOString() })
  ];
  const res3 = engine.evaluateLongitudinalSeries(threeSess, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(res3.series[0].sessionCount, 3);
  assert.strictEqual(res3.series[0].trendClass, 'insufficient_evidence');
  assert(res3.series[0].insufficiencyReasons.includes('insufficient_session_count'));

  // Span = 71h 59m 59.999s -> fails insufficient_time_span; exact 72h -> passes
  const latestMs = NOW_MS - 1 * DAY_MS;
  const spanShort = [
    mkAttempt({ attemptId: 's1', sessionId: 's1', recordedAt: new Date(latestMs - (3 * DAY_MS - 1)).toISOString() }),
    mkAttempt({ attemptId: 's2', sessionId: 's2', recordedAt: new Date(latestMs - 2 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 's3', sessionId: 's3', recordedAt: new Date(latestMs - 1 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 's4', sessionId: 's4', recordedAt: new Date(latestMs).toISOString() })
  ];
  const resSpanShort = engine.evaluateLongitudinalSeries(spanShort, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resSpanShort.series[0].trendClass, 'insufficient_evidence');
  assert(resSpanShort.series[0].insufficiencyReasons.includes('insufficient_time_span'));

  spanShort[0].recordedAt = new Date(latestMs - 3 * DAY_MS).toISOString();
  const resSpanExact = engine.evaluateLongitudinalSeries(spanShort, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resSpanExact.series[0].trendClass, 'stable');

  // Latest session age: exact 14d passes; 14d + 1ms fails stale_latest_session
  const freshExact = [
    mkAttempt({ attemptId: 'f1', sessionId: 'f1', recordedAt: new Date(NOW_MS - 20 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'f2', sessionId: 'f2', recordedAt: new Date(NOW_MS - 18 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'f3', sessionId: 'f3', recordedAt: new Date(NOW_MS - 16 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'f4', sessionId: 'f4', recordedAt: new Date(NOW_MS - 14 * DAY_MS).toISOString() })
  ];
  assert.strictEqual(engine.evaluateLongitudinalSeries(freshExact, { instrumentId: 'ukulele', nowMs: NOW_MS }).series[0].trendClass, 'stable');
  freshExact[3].recordedAt = new Date(NOW_MS - (14 * DAY_MS + 1)).toISOString();
  const resStale = engine.evaluateLongitudinalSeries(freshExact, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resStale.series[0].trendClass, 'insufficient_evidence');
  assert(resStale.series[0].insufficiencyReasons.includes('stale_latest_session'));

  // Window boundary: exact 30d included; 30d + 1ms excluded as outside_rolling_window
  const winRecords = [
    mkAttempt({ attemptId: 'w1', sessionId: 'w1', recordedAt: new Date(NOW_MS - 30 * DAY_MS).toISOString() }),
    mkAttempt({ attemptId: 'w2', sessionId: 'w2', recordedAt: new Date(NOW_MS - (30 * DAY_MS + 1)).toISOString() }),
    // Future skew <= +15m clamped & included; +15m + 1ms excluded as future_timestamp_skew
    mkAttempt({ attemptId: 'w3', sessionId: 'w3', recordedAt: new Date(NOW_MS + 15 * 60 * 1000).toISOString() }),
    mkAttempt({ attemptId: 'w4', sessionId: 'w4', recordedAt: new Date(NOW_MS + 15 * 60 * 1000 + 1).toISOString() }),
    // Invalid timestamp fails closed
    mkAttempt({ attemptId: 'w5', sessionId: 'w5', recordedAt: 'not-a-timestamp' })
  ];
  const resWin = engine.evaluateLongitudinalSeries(winRecords, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resWin.series[0].sessionCount, 2); // w1 and w3 survive
  assert.strictEqual(resWin.diagnostics.exclusionsByReason.outside_rolling_window, 1);
  assert.strictEqual(resWin.diagnostics.exclusionsByReason.future_timestamp_skew, 1);
  assert.strictEqual(resWin.diagnostics.exclusionsByReason.invalid_or_missing_timestamp, 1);
  assertDiagnosticsInvariants(resWin.diagnostics);
});

// =========================================================================
// SECTION C: EVIDENCE INTEGRITY (FINDINGS 2 & 4)
// =========================================================================

test('M5.8-C01: Cross-bag same-key collapse vs conflict, alias collision collapse vs conflict, dimensionScores mutation quarantine, exact duplicate collapse & missing attemptId', () => {
  // 1. Cross-bag same raw key + equal normalized value (0.80 vs 80) -> collapses cleanly
  const sameBagEq = mkFourSessionSeries([0.8, 0.8, 0.8, 0.8], () => ({
    dimensionScores: { chord_accuracy: 80 },
    metrics: { chord_accuracy: 0.8 }
  }));
  const resSameEq = engine.evaluateLongitudinalSeries(sameBagEq, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resSameEq.series[0].trendClass, 'stable');
  assert.strictEqual(resSameEq.diagnostics.collapsedMetricDuplicates, 4);
  assert.strictEqual(resSameEq.diagnostics.metricConflicts.length, 0);

  // 2. Cross-bag same raw key + conflicting values (0.80 vs 0.60) -> fail closed, zero silent precedence
  const sameBagDiff = [
    mkAttempt({ attemptId: 'cb1', sessionId: 's1', dimensionScores: { chord_accuracy: 0.8 }, metrics: { chord_accuracy: 0.6 } })
  ];
  const resSameDiff = engine.evaluateLongitudinalSeries(sameBagDiff, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resSameDiff.series.length, 0);
  assert.strictEqual(resSameDiff.diagnostics.exclusionsByReason.conflicting_cross_bag_metric_values, 1);
  assert.strictEqual(resSameDiff.diagnostics.excludedMetricObservationCount, 1);
  assert.strictEqual(resSameDiff.diagnostics.metricConflicts[0].reason, 'conflicting_cross_bag_metric_values');
  assertDiagnosticsInvariants(resSameDiff.diagnostics);

  // 3. Two aliases mapping to same canonical metric (rhythmAccuracy + timingAccuracy -> strum_rhythm) with equal value -> collapse
  const aliasEq = mkFourSessionSeries([0.75, 0.75, 0.82, 0.82], (i, v) => ({
    metrics: { rhythmAccuracy: v, timingAccuracy: Math.round(v * 100) }
  }));
  const resAliasEq = engine.evaluateLongitudinalSeries(aliasEq, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resAliasEq.series[0].cohort.metricId, 'strum_rhythm');
  assert.strictEqual(resAliasEq.series[0].trendClass, 'improving');
  assert.strictEqual(resAliasEq.diagnostics.collapsedMetricDuplicates, 4);

  // 4. Two aliases mapping to same canonical metric with conflicting values -> fail closed
  const aliasDiff = [
    mkAttempt({ attemptId: 'al1', sessionId: 's1', metrics: { rhythmAccuracy: 0.75, timingAccuracy: 0.90 } })
  ];
  const resAliasDiff = engine.evaluateLongitudinalSeries(aliasDiff, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resAliasDiff.series.length, 0);
  assert.strictEqual(resAliasDiff.diagnostics.exclusionsByReason.conflicting_metric_alias_values, 1);
  assert.strictEqual(resAliasDiff.diagnostics.metricConflicts[0].reason, 'conflicting_metric_alias_values');
  assertDiagnosticsInvariants(resAliasDiff.diagnostics);

  // 5. Mutate ONLY dimensionScores under same attemptId while metrics & other fields stay identical -> quarantine ALL copies
  const dimMut = [
    mkAttempt({ attemptId: 'dup-dim', sessionId: 's1', dimensionScores: { chord_accuracy: 0.8 }, metrics: { strum_rhythm: 0.7 } }),
    mkAttempt({ attemptId: 'dup-dim', sessionId: 's1', dimensionScores: { chord_accuracy: 0.9 }, metrics: { strum_rhythm: 0.7 } })
  ];
  const resDimMut = engine.evaluateLongitudinalSeries(dimMut, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resDimMut.series.length, 0);
  assert.strictEqual(resDimMut.diagnostics.quarantinedConflictCount, 2);
  assert.strictEqual(resDimMut.diagnostics.conflicts.length, 1);
  assert(resDimMut.diagnostics.conflicts[0].differingFields.includes('dimensionScores'));
  assertDiagnosticsInvariants(resDimMut.diagnostics);

  // 6. Key-order-only JSON difference + exact duplicate collapse (-0 vs 0, 80 vs 0.8)
  const keyOrder = [
    mkAttempt({ attemptId: 'ko-1', sessionId: 's1', metrics: { chord_accuracy: 0.8, strum_rhythm: -0 } }),
    mkAttempt({ attemptId: 'ko-1', sessionId: 's1', metrics: { strum_rhythm: 0, chord_accuracy: 80 } })
  ];
  const resKo = engine.evaluateLongitudinalSeries(keyOrder, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resKo.diagnostics.exactDuplicatesCollapsed, 1);
  assert.strictEqual(resKo.diagnostics.conflicts.length, 0);

  // 7. Same attemptId with changed rubricId -> quarantined
  const rubConflict = [
    mkAttempt({ attemptId: 'rc-1', sessionId: 's1', rubricId: 'uke_chord_progression_v1' }),
    mkAttempt({ attemptId: 'rc-1', sessionId: 's1', rubricId: 'uke_single_note_v1' })
  ];
  const resRc = engine.evaluateLongitudinalSeries(rubConflict, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resRc.diagnostics.quarantinedConflictCount, 2);
  assert(resRc.diagnostics.conflicts[0].differingFields.includes('rubricId'));

  // 8. Missing attemptId: default fails closed; opt-in fallback collapses identical copies
  const missingId = [
    mkAttempt({ attemptId: '', sessionId: 's1' }),
    mkAttempt({ attemptId: null, sessionId: 's1' })
  ];
  const resMissDef = engine.evaluateLongitudinalSeries(missingId, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resMissDef.diagnostics.exclusionsByReason.missing_attempt_id, 2);
  const resMissFb = engine.evaluateLongitudinalSeries(missingId, { instrumentId: 'ukulele', nowMs: NOW_MS, allowMissingAttemptIdFallback: true });
  assert.strictEqual(resMissFb.diagnostics.exactDuplicatesCollapsed, 1);
  assert.strictEqual(resMissFb.diagnostics.missingAttemptIdFallbackCount, 1);
  assert(resMissFb.series[0].limitations.includes('missing_attempt_id_fallback_used'));
  assertDiagnosticsInvariants(resMissFb.diagnostics);
});

// =========================================================================
// SECTION D: COMPARABILITY & PRE-AGGREGATION TASK ISOLATION (FINDINGS 1 & 5)
// =========================================================================

test('M5.8-D01: 5-part comparability cohort, session partitioning, and pre-aggregation taskId isolation', () => {
  // 1. Single session containing two incompatible rubrics/difficulty cohorts never averages them
  const mixedSess = [
    mkAttempt({ attemptId: 'm1', sessionId: 'shared-s1', rubricId: 'uke_chord_progression_v1', difficultyTier: 'beginner', metrics: { chord_accuracy: 0.9 } }),
    mkAttempt({ attemptId: 'm2', sessionId: 'shared-s1', rubricId: 'uke_chord_progression_v1', difficultyTier: 'intermediate', metrics: { chord_accuracy: 0.4 } })
  ];
  const resMixed = engine.evaluateLongitudinalSeries(mixedSess, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resMixed.series.length, 2);
  assert.strictEqual(resMixed.series[0].sessionPoints[0].value, 0.9);
  assert.strictEqual(resMixed.series[1].sessionPoints[0].value, 0.4);

  // Missing difficulty when requireExplicitDifficulty: true fails closed
  const resReqDiff = engine.evaluateLongitudinalSeries(mkFourSessionSeries([0.7, 0.7, 0.8, 0.8]), {
    instrumentId: 'ukulele', nowMs: NOW_MS, requireExplicitDifficulty: true
  });
  assert.strictEqual(resReqDiff.series.length, 0);
  assert.strictEqual(resReqDiff.diagnostics.exclusionsByReason.missing_or_ambiguous_difficulty_metadata, 4);

  // 2. Task A (0.90) & Task B (0.50) in SAME cohort and SAME sessions
  const offsets = [10, 7, 4, 1];
  const mixedTasks = [];
  for (let i = 0; i < 4; i += 1) {
    const ts = new Date(NOW_MS - offsets[i] * DAY_MS).toISOString();
    mixedTasks.push(mkAttempt({ attemptId: `ta-${i}`, sessionId: `sess-${i}`, taskId: 'task-A', metrics: { chord_accuracy: 0.90 }, recordedAt: ts }));
    mixedTasks.push(mkAttempt({ attemptId: `tb-${i}`, sessionId: `sess-${i}`, taskId: 'task-B', metrics: { chord_accuracy: 0.50 }, recordedAt: ts }));
  }

  const resTaskA = engine.getMetricTrend({ instrumentId: 'ukulele', metricId: 'chord_accuracy', taskId: 'task-A', records: mixedTasks, nowMs: NOW_MS });
  assert.strictEqual(resTaskA.queryScope, 'task_scoped');
  assert.strictEqual(resTaskA.appliedTaskIdFilter, 'task-A');
  assert.deepStrictEqual(resTaskA.series.sourceTaskIds, ['task-A']);
  assert(resTaskA.series.sessionPoints.every((p) => p.value === 0.9));

  const resTaskB = engine.getMetricTrend({ instrumentId: 'ukulele', metricId: 'chord_accuracy', taskId: 'task-B', records: mixedTasks, nowMs: NOW_MS });
  assert.strictEqual(resTaskB.queryScope, 'task_scoped');
  assert.deepStrictEqual(resTaskB.series.sourceTaskIds, ['task-B']);
  assert(resTaskB.series.sessionPoints.every((p) => p.value === 0.5));

  const resWide = engine.getMetricTrend({ instrumentId: 'ukulele', metricId: 'chord_accuracy', records: mixedTasks, nowMs: NOW_MS });
  assert.strictEqual(resWide.queryScope, 'cohort_wide');
  assert.strictEqual(resWide.appliedTaskIdFilter, null);
  assert.deepStrictEqual(resWide.series.sourceTaskIds, ['task-A', 'task-B']);
  assert(resWide.series.sessionPoints.every((p) => p.value === 0.7));

  // 3. Task A has 2 sessions (< 4) while Task B has 4 sessions in same cohort -> Task A stays insufficient_evidence
  const unbalanced = mixedTasks.filter((r) => !(r.taskId === 'task-A' && (r.sessionId === 'sess-2' || r.sessionId === 'sess-3')));
  const resTaskAShort = engine.getMetricTrend({ instrumentId: 'ukulele', metricId: 'chord_accuracy', taskId: 'task-A', records: unbalanced, nowMs: NOW_MS });
  assert.strictEqual(resTaskAShort.trendClass, 'insufficient_evidence');
  assert.strictEqual(resTaskAShort.series.sessionCount, 2);
  assert(resTaskAShort.insufficiencyReasons.includes('insufficient_session_count'));
  assertDiagnosticsInvariants(resTaskAShort.diagnostics);
});

// =========================================================================
// SECTION E: PROVENANCE, CONFIDENCE, INTERRUPTION & TIMESTAMP MAPPING
// =========================================================================

test('M5.8-E01: Provenance preservation (zero trust upgrades), evidence class isolation, confidence/interruption filtering & recordedAt->UTC capturedAt', () => {
  // recordedAt with +05:30 offset normalizes to UTC ...Z
  const offsetRecords = mkFourSessionSeries([0.70, 0.72, 0.80, 0.82], (i) => ({
    recordedAt: `2026-11-${25 + i * 2}T15:30:00+05:30`,
    status: 'verified', // bare 'verified' WITHOUT authoritativeServerVerified must NOT upgrade!
    verification_status: 'client_reported'
  }));
  const resProv = engine.evaluateLongitudinalSeries(offsetRecords, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resProv.series[0].trendClass, 'improving');
  assert.strictEqual(resProv.series[0].provenanceSummary.lowestTrustStatus, 'client_reported');
  assert(resProv.series[0].sessionPoints[0].capturedAt.endsWith('Z'));

  // Authoritative server_verified produces verified
  const verifiedRecs = mkFourSessionSeries([0.70, 0.72, 0.80, 0.82], () => ({
    verification_status: 'server_verified'
  }));
  const resVer = engine.evaluateLongitudinalSeries(verifiedRecs, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resVer.series[0].provenanceSummary.lowestTrustStatus, 'verified');

  // Evidence classes remain strictly separate; getMetricTrend fails closed on ambiguity
  const twoClasses = mkFourSessionSeries([0.7, 0.7, 0.8, 0.8]).concat(
    mkFourSessionSeries([0.6, 0.6, 0.7, 0.7], (i) => ({ attemptId: `g-${i}`, evidenceClass: 'audio_guided' }))
  );
  const resAmb = engine.getMetricTrend({ instrumentId: 'ukulele', metricId: 'chord_accuracy', records: twoClasses, nowMs: NOW_MS });
  assert.strictEqual(resAmb.trendClass, 'insufficient_evidence');
  assert(resAmb.insufficiencyReasons.includes('ambiguous_multiple_cohorts'));
  assert.strictEqual(resAmb.ambiguousCohortKeys.length, 2);

  // Interrupted, low-confidence, heuristic provenance excluded cleanly
  const filtered = [
    mkAttempt({ attemptId: 'x1', sessionId: 's1', interrupted: true }),
    mkAttempt({ attemptId: 'x2', sessionId: 's2', confidence: 'low' }),
    mkAttempt({ attemptId: 'x3', sessionId: 's3', verification_status: '', status: 'heuristic' })
  ];
  const resFilt = engine.evaluateLongitudinalSeries(filtered, { instrumentId: 'ukulele', nowMs: NOW_MS });
  assert.strictEqual(resFilt.diagnostics.exclusionsByReason.attempt_interrupted, 1);
  assert.strictEqual(resFilt.diagnostics.exclusionsByReason.insufficient_confidence, 1);
  assert.strictEqual(resFilt.diagnostics.exclusionsByReason.disallowed_provenance, 1);
  assertDiagnosticsInvariants(resFilt.diagnostics);
});

// =========================================================================
// SECTION F: 6 INSTRUMENTS, GUEST/ACCOUNT ISOLATION, READ-ONLY & SW LIFECYCLE
// =========================================================================

test('M5.8-F01: All 6 equal instruments verified independently, Bass excludes chordAccuracy, Guest/Account A/B isolated, zero writes', () => {
  const store = globalThis.QCoach.assessmentStore;
  const mem = createMemoryStorage();
  const instSpecs = [
    { inst: 'ukulele', rubricId: 'uke_chord_progression_v1', metric: 'chord_accuracy', passScore: 72 },
    { inst: 'guitar', rubricId: 'gtr_chord_voicing_v1', metric: 'chord_voicing_accuracy', passScore: 72 },
    { inst: 'piano', rubricId: 'pno_triads_harmony_v1', metric: 'chord_voicing_accuracy', passScore: 78 },
    { inst: 'bass', rubricId: 'bss_low_root_pocket_v1', metric: 'low_freq_pitch_accuracy', passScore: 74 },
    { inst: 'harmonica', rubricId: 'hca_single_note_v1', metric: 'single_note_pitch', passScore: 74 },
    { inst: 'harmonium', rubricId: 'hrm_reed_chords_v1', metric: 'chord_harmony_accuracy', passScore: 74 }
  ];

  // Seed Account A across all 6 instruments (improving), Account B on ukulele (needs_attention), Guest on ukulele (stable)
  const offsets = [10, 7, 4, 1];
  for (const spec of instSpecs) {
    const vals = [0.70, 0.72, 0.80, 0.82];
    for (let i = 0; i < 4; i += 1) {
      store.recordAttempt(mkAttempt({
        attemptId: `acctA-${spec.inst}-${i}`,
        sessionId: `sess-${i}`,
        instrumentId: spec.inst,
        rubricId: spec.rubricId,
        rubricPassScore: spec.passScore,
        metrics: { [spec.metric]: vals[i] },
        recordedAt: new Date(NOW_MS - offsets[i] * DAY_MS).toISOString()
      }), { storage: mem, scopeId: 'acct-A', instrumentId: spec.inst });
    }
  }
  const acctBVals = [0.85, 0.85, 0.75, 0.75];
  const guestVals = [0.75, 0.76, 0.75, 0.76];
  for (let i = 0; i < 4; i += 1) {
    store.recordAttempt(mkAttempt({
      attemptId: `acctB-uke-${i}`,
      sessionId: `sess-b-${i}`,
      metrics: { chord_accuracy: acctBVals[i] },
      recordedAt: new Date(NOW_MS - offsets[i] * DAY_MS).toISOString()
    }), { storage: mem, scopeId: 'acct-B', instrumentId: 'ukulele' });
    store.recordAttempt(mkAttempt({
      attemptId: `guest-uke-${i}`,
      sessionId: `sess-g-${i}`,
      metrics: { chord_accuracy: guestVals[i] },
      recordedAt: new Date(NOW_MS - offsets[i] * DAY_MS).toISOString()
    }), { storage: mem, scopeId: 'guest', instrumentId: 'ukulele' });
  }

  const beforeSnap = mem.snapshot();

  // Verify all 6 instruments on Account A
  for (const spec of instSpecs) {
    const snap = engine.getLongitudinalSnapshot({ instrumentId: spec.inst, scopeId: 'acct-A', storage: mem, nowMs: NOW_MS });
    assert.strictEqual(snap.status, 'ok');
    assert.strictEqual(snap.instrumentId, spec.inst);
    assert.strictEqual(snap.series[0].trendClass, 'improving');
    assert.strictEqual(Object.isFrozen(snap), true);
    assert.strictEqual(Object.isFrozen(snap.series[0]), true);
    assertDiagnosticsInvariants(snap.diagnostics);
  }

  // Bass chordAccuracy fails closed as unsupported_metric
  const bassChord = engine.getMetricTrend({ instrumentId: 'bass', metricId: 'chordAccuracy', scopeId: 'acct-A', storage: mem, nowMs: NOW_MS });
  assert.strictEqual(bassChord.trendClass, 'insufficient_evidence');
  assert(bassChord.insufficiencyReasons.includes('unsupported_metric'));

  // Account A vs Account B vs Guest strict isolation
  assert.strictEqual(engine.getLongitudinalSnapshot({ instrumentId: 'ukulele', scopeId: 'acct-A', storage: mem, nowMs: NOW_MS }).series[0].trendClass, 'improving');
  assert.strictEqual(engine.getLongitudinalSnapshot({ instrumentId: 'ukulele', scopeId: 'acct-B', storage: mem, nowMs: NOW_MS }).series[0].trendClass, 'needs_attention');
  assert.strictEqual(engine.getLongitudinalSnapshot({ instrumentId: 'ukulele', scopeId: 'guest', storage: mem, nowMs: NOW_MS }).series[0].trendClass, 'stable');
  assert.strictEqual(engine.getLongitudinalSnapshot({ instrumentId: 'guitar', scopeId: 'acct-B', storage: mem, nowMs: NOW_MS }).status, 'no_data');

  // Strict zero-write proof (DEC-08: no persisted derived cache, no mutation of M3/M5 stores)
  assert.strictEqual(mem.snapshot(), beforeSnap, 'M5.8 must perform ZERO writes to storage');
});

test('M5.8-F02: Service Worker M5.8 cache install/activate/rollback/offline lifecycle & zero network/audio in longitudinal-engine.js', async () => {
  const swSource = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert(swSource.includes("const CACHE_NAME = 'qcoach-studio-v7-5-5-m5-9-r1-4-2-2';"));
  assert(swSource.includes("'./src/coach/longitudinal-engine.js'"));

  const modSrc = fs.readFileSync(path.join(ROOT, 'src/coach/longitudinal-engine.js'), 'utf8');
  assert(!/\bfetch\s*\(|XMLHttpRequest|WebSocket|navigator\.mediaDevices|AudioContext/.test(modSrc), 'Zero network or audio capture in M5.8');

  // Simulate SW install failure (rollback cleanup), install success, activate old-cache retirement, and offline fallback
  const listeners = {};
  const cacheStore = new Map([['qcoach-studio-v7-5-5-m5-6-r1', new Map([['./index.html', { status: 200 }]])]]);
  let failAddAll = true;
  let skipped = false;
  let claimed = false;

  const sandbox = {
    self: {
      location: { origin: 'https://qcoach.example' },
      addEventListener(type, fn) { listeners[type] = fn; },
      skipWaiting() { skipped = true; return Promise.resolve(); },
      clients: { claim() { claimed = true; return Promise.resolve(); } }
    },
    caches: {
      open(name) {
        if (!cacheStore.has(name)) cacheStore.set(name, new Map());
        const bucket = cacheStore.get(name);
        return Promise.resolve({
          addAll(assets) {
            if (failAddAll) return Promise.reject(new Error('Simulated network failure'));
            assets.forEach((a) => bucket.set(a, { status: 200 }));
            return Promise.resolve();
          },
          put(req, res) { bucket.set(req.url || req, res); return Promise.resolve(); }
        });
      },
      keys() { return Promise.resolve(Array.from(cacheStore.keys())); },
      delete(name) { return Promise.resolve(cacheStore.delete(name)); },
      match(req) {
        for (const bucket of cacheStore.values()) {
          if (bucket.has(req)) return Promise.resolve(bucket.get(req));
        }
        return Promise.resolve(undefined);
      }
    },
    fetch: () => Promise.reject(new Error('Offline'))
  };

  vm.runInNewContext(swSource, sandbox);

  // 1. Failed install cleans up partial candidate cache & keeps prior working cache intact
  let installPromise;
  listeners.install({ waitUntil(p) { installPromise = p; } });
  await assert.rejects(() => installPromise, /Simulated network failure/);
  assert.strictEqual(cacheStore.has('qcoach-studio-v7-5-5-m5-9-r1-4-2-2'), false, 'Failed install must delete incomplete M5.8 cache');
  assert.strictEqual(cacheStore.has('qcoach-studio-v7-5-5-m5-6-r1'), true, 'Prior working cache must survive failed install');

  // 2. Clean install precaches ./src/coach/longitudinal-engine.js & calls skipWaiting()
  failAddAll = false;
  listeners.install({ waitUntil(p) { installPromise = p; } });
  await installPromise;
  assert.strictEqual(skipped, true);
  assert.strictEqual(cacheStore.get('qcoach-studio-v7-5-5-m5-9-r1-4-2-2').has('./src/coach/longitudinal-engine.js'), true);

  // 3. Activate retires prior qcoach-studio-v7-5-5-m5-6-r1 cache & claims clients
  let activatePromise;
  listeners.activate({ waitUntil(p) { activatePromise = p; } });
  await activatePromise;
  assert.strictEqual(claimed, true);
  assert.strictEqual(cacheStore.has('qcoach-studio-v7-5-5-m5-6-r1'), false, 'Old M5.6/M5.7 cache must be retired on activate');
  assert.strictEqual(cacheStore.has('qcoach-studio-v7-5-5-m5-9-r1-4-2-2'), true);
});
