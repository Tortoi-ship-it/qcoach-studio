/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Deterministic Coaching Decision Engine
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Pure deterministic decision rules. Given identical normalized inputs and rule version,
 * always returns the exact same immutable decision payload.
 * - At most ONE strength (only when usable evidence >= STRENGTH_THRESHOLD).
 * - At most ONE improvement priority (only when usable evidence < IMPROVEMENT_THRESHOLD).
 * - At most ONE next activity (only when resolved from actual compatible catalogue).
 * - Otherwise returns truthful 'insufficient_evidence' without fabricating claims.
 * - Never invents scores, grades, mastery, retention, plateau, or sustained-improvement claims.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  function getRegistry() {
    if (QCoach.coach && QCoach.coach.specialistRegistry) return QCoach.coach.specialistRegistry;
    if (typeof require === 'function') {
      try { return require('./specialist-registry.js'); } catch (_) {}
    }
    return null;
  }

  const SCHEMA_VERSION = 1;
  const RULE_VERSION = '1.0.0';
  const STRENGTH_THRESHOLD = 0.80;
  const IMPROVEMENT_THRESHOLD = 0.78;

  /**
   * Resolves a real, compatible next activity from the provided content catalogue.
   * Never fabricates an activity ID.
   */
  function resolveCompatibleNextActivity(instrumentId, currentActivityId, catalogue) {
    if (!Array.isArray(catalogue) || catalogue.length === 0) return null;
    const normInst = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const curId = typeof currentActivityId === 'string' ? currentActivityId.trim() : '';

    // Filter strictly to real catalogue entries matching instrument and eligible/unlocked
    const eligible = catalogue.filter((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const id = typeof entry.id === 'string' ? entry.id.trim() : (typeof entry.activityId === 'string' ? entry.activityId.trim() : '');
      if (!id) return false;
      if (entry.instrumentId && String(entry.instrumentId).trim().toLowerCase() !== normInst) return false;
      if (entry.locked === true || entry.eligible === false) return false;
      return true;
    });

    if (eligible.length === 0) return null;

    // Prefer the next item immediately after currentActivityId if present, else first different eligible item
    const curIdx = curId ? eligible.findIndex((e) => (e.id || e.activityId) === curId) : -1;
    let chosen = null;
    if (curIdx >= 0 && curIdx + 1 < eligible.length) {
      chosen = eligible[curIdx + 1];
    } else {
      chosen = eligible.find((e) => (e.id || e.activityId) !== curId) || null;
    }

    if (!chosen) return null;
    return Object.freeze({
      activityId: String(chosen.id || chosen.activityId).trim(),
      title: String(chosen.title || chosen.name || chosen.id || chosen.activityId).trim(),
      instrumentId: normInst,
      family: String(chosen.family || chosen.activityType || 'guided_lesson').trim(),
      source: 'catalogue'
    });
  }

  /**
   * Pure deterministic coaching decision function.
   * @param {Object} input - { instrumentId, activityId, evidence: EvidenceEnvelope[], catalogue: ActivityEntry[] }
   */
  function evaluate(input) {
    const ctx = (input && typeof input === 'object') ? input : {};
    const reg = getRegistry();
    const instId = reg ? reg.normalizeInstrumentId(ctx.instrumentId) : null;
    const activityId = typeof ctx.activityId === 'string' ? ctx.activityId.trim() : '';
    const specialist = instId && reg ? reg.getSpecialist(instId) : null;
    const allEvidence = Array.isArray(ctx.evidence) ? ctx.evidence : [];
    const catalogue = Array.isArray(ctx.catalogue) ? ctx.catalogue : [];

    const reasonCodes = [];
    const limitations = [];
    if (specialist && Array.isArray(specialist.limitations)) {
      specialist.limitations.forEach((l) => limitations.push(l));
    }

    const nextActivity = instId ? resolveCompatibleNextActivity(instId, activityId, catalogue) : null;
    if (!nextActivity) {
      reasonCodes.push('no_compatible_next_activity');
    }

    if (!specialist) {
      return Object.freeze({
        schemaVersion: SCHEMA_VERSION,
        ruleId: 'evidence.unsupported_instrument.v1',
        ruleVersion: RULE_VERSION,
        instrumentId: ctx.instrumentId || 'unknown',
        activityId,
        strength: null,
        improvement: null,
        nextActivity: null,
        reasonCodes: Object.freeze(['unsupported_instrument']),
        evidenceIds: Object.freeze([]),
        confidence: 'unassessable',
        limitations: Object.freeze(['Instrument is not in the six supported QCoach specialists.']),
        outcome: 'insufficient_evidence'
      });
    }

    // Separate usable vs rejected evidence deterministically
    const usable = [];
    for (const ev of allEvidence) {
      const check = reg.isEvidenceUsable(instId, ev);
      if (check.usable) {
        usable.push(ev);
      } else {
        reasonCodes.push(`rejected:${check.reason}`);
        if (ev && Array.isArray(ev.limitations)) {
          ev.limitations.forEach((l) => limitations.push(l));
        }
      }
    }

    if (usable.length === 0) {
      reasonCodes.push('no_usable_evidence');
      return Object.freeze({
        schemaVersion: SCHEMA_VERSION,
        ruleId: 'evidence.insufficient.v1',
        ruleVersion: RULE_VERSION,
        instrumentId: instId,
        activityId,
        strength: null,
        improvement: null,
        nextActivity,
        reasonCodes: Object.freeze(Array.from(new Set(reasonCodes)).sort()),
        evidenceIds: Object.freeze([]),
        confidence: 'unassessable',
        limitations: Object.freeze(Array.from(new Set(limitations))),
        outcome: 'insufficient_evidence'
      });
    }

    // Deterministic sort: highest value first, tie-break by metricId ascending, then evidenceId ascending
    const sortedDesc = usable.slice().sort((a, b) => {
      if (b.value !== a.value) return b.value - a.value;
      if (a.metricId !== b.metricId) return a.metricId.localeCompare(b.metricId);
      return String(a.evidenceId).localeCompare(String(b.evidenceId));
    });

    // Deterministic sort: lowest value first for improvement priority
    const sortedAsc = usable.slice().sort((a, b) => {
      if (a.value !== b.value) return a.value - b.value;
      if (a.metricId !== b.metricId) return a.metricId.localeCompare(b.metricId);
      return String(a.evidenceId).localeCompare(String(b.evidenceId));
    });

    let strength = null;
    let improvement = null;
    const usedIds = [];

    const topCandidate = sortedDesc[0];
    if (topCandidate && topCandidate.value >= STRENGTH_THRESHOLD) {
      const metricSpec = reg.getMetricSpec(instId, topCandidate.metricId);
      const label = metricSpec ? metricSpec.label : topCandidate.metricId;
      const pct = Math.round(topCandidate.value * 100);
      strength = Object.freeze({
        metricId: topCandidate.metricId,
        label,
        value: topCandidate.value,
        fact: `Your ${label} reached ${pct}% in this session.`,
        evidenceIds: Object.freeze([topCandidate.evidenceId]),
        confidence: topCandidate.confidence,
        provenance: topCandidate.status
      });
      usedIds.push(topCandidate.evidenceId);
      reasonCodes.push('strength_identified');
      if (topCandidate.status === 'client_reported') {
        limitations.push('Evidence is client-reported rather than server-verified.');
      }
    }

    const lowCandidate = sortedAsc.find((ev) => !strength || ev.metricId !== strength.metricId);
    if (lowCandidate && lowCandidate.value < IMPROVEMENT_THRESHOLD) {
      const metricSpec = reg.getMetricSpec(instId, lowCandidate.metricId);
      const label = metricSpec ? metricSpec.label : lowCandidate.metricId;
      const pct = Math.round(lowCandidate.value * 100);
      improvement = Object.freeze({
        metricId: lowCandidate.metricId,
        label,
        value: lowCandidate.value,
        fact: `Focus next on ${label} (${pct}% in this session).`,
        evidenceIds: Object.freeze([lowCandidate.evidenceId]),
        confidence: lowCandidate.confidence,
        provenance: lowCandidate.status
      });
      usedIds.push(lowCandidate.evidenceId);
      reasonCodes.push('improvement_identified');
      if (lowCandidate.status === 'client_reported') {
        limitations.push('Evidence is client-reported rather than server-verified.');
      }
    }

    // If all usable metrics fell in the narrow mid-band (0.78..0.799), offer steady continuation
    let ruleId = 'evidence.steady_continuation.v1';
    let outcome = 'steady_practice';
    if (strength && improvement) {
      ruleId = 'evidence.strength_and_improvement.v1';
      outcome = 'strength_and_improvement';
    } else if (strength) {
      ruleId = 'evidence.strength_only.v1';
      outcome = 'strength_only';
    } else if (improvement) {
      ruleId = 'evidence.improvement_only.v1';
      outcome = 'improvement_only';
    } else {
      usedIds.push(sortedDesc[0].evidenceId);
      reasonCodes.push('mid_band_continuation');
    }

    // Aggregate confidence = lowest confidence among actually used evidence
    const confOrder = reg.CONFIDENCE_RANK;
    const usedEnvelopes = usable.filter((e) => usedIds.includes(e.evidenceId));
    let aggConfidence = 'high';
    for (const ev of usedEnvelopes) {
      if ((confOrder[ev.confidence] || 0) < (confOrder[aggConfidence] || 0)) {
        aggConfidence = ev.confidence;
      }
    }

    return Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      ruleId,
      ruleVersion: RULE_VERSION,
      instrumentId: instId,
      activityId,
      strength,
      improvement,
      nextActivity,
      reasonCodes: Object.freeze(Array.from(new Set(reasonCodes)).sort()),
      evidenceIds: Object.freeze(Array.from(new Set(usedIds))),
      confidence: aggConfidence,
      limitations: Object.freeze(Array.from(new Set(limitations))),
      outcome
    });
  }

  const decisionEngine = Object.freeze({
    SCHEMA_VERSION,
    RULE_VERSION,
    STRENGTH_THRESHOLD,
    IMPROVEMENT_THRESHOLD,
    resolveCompatibleNextActivity,
    evaluate
  });

  QCoach.coach.decisionEngine = decisionEngine;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = decisionEngine;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
