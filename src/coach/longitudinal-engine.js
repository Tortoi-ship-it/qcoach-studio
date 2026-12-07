/**
 * QCoach Studio — M5.8 Longitudinal Coaching Intelligence (Headless Core)
 *
 * Strictly headless, read-only, deterministic, in-memory longitudinal trend engine.
 * Governing specification: QCoach_M5_8_Gate0_R2_Architecture_Decision_Pack_2026-12-04.zip
 * Approved Product Owner decisions: DEC-01 through DEC-05 (Gate 1).
 *
 * Hard invariants:
 * - Zero writes to localStorage, M3 assessment/mastery stores, or M5 achievement stores.
 * - Zero persisted derived cache (DEC-08 Option A).
 * - Zero raw audio retention, upload, or logging.
 * - Zero network calls, cloud AI, or external dependencies.
 * - Zero trust/provenance upgrades (DEC-03 Option A).
 * - Strict 6-instrument and guest/account scope isolation.
 * - 5-part comparability cohort enforced across ALL trend classes (Finding 1).
 * - Complete canonical fingerprint covering both dimensionScores and metrics with
 *   fail-closed cross-bag and alias collision handling (Findings 2 & 4).
 * - Pre-aggregation taskId filtering (Finding 5).
 * - Canonical diagnostics.exclusionsByReason schema with exact count invariants (Finding 6).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  const SCHEMA_VERSION = 1;
  const ALGORITHM_VERSION = 'm5.8-v1.0.0';
  const MS_PER_DAY = 24 * 60 * 60 * 1000;
  const MAX_CLOCK_SKEW_FUTURE_MS = 15 * 60 * 1000;

  const SUPPORTED_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const ACTIVE_TREND_CLASSES = Object.freeze([
    'improving',
    'stable',
    'inconsistent',
    'needs_attention',
    'insufficient_evidence'
  ]);

  const DEFERRED_TREND_CLASSES = Object.freeze(['plateau_suspected']);

  const DEFAULT_THRESHOLDS = Object.freeze({
    minComparableSessions: 4,
    minElapsedUtcDays: 3,
    rollingWindowDays: 30,
    maxLatestSessionAgeDays: 14,
    improvementDeltaMin: 0.05,
    declineDeltaMax: -0.05,
    maxStableRange: 0.2
  });

  const RECORD_EXCLUSION_REASONS = Object.freeze([
    'invalid_record_shape',
    'instrument_mismatch',
    'invalid_or_missing_timestamp',
    'future_timestamp_skew',
    'outside_rolling_window',
    'missing_attempt_id',
    'missing_session_id',
    'conflicting_longitudinal_payload',
    'attempt_interrupted',
    'missing_or_invalid_rubric_id',
    'missing_or_ambiguous_difficulty_metadata',
    'unassessable_evidence_class',
    'insufficient_confidence',
    'disallowed_provenance',
    'task_filter_mismatch'
  ]);

  const METRIC_EXCLUSION_REASONS = Object.freeze([
    'conflicting_cross_bag_metric_values',
    'conflicting_metric_alias_values',
    'unsupported_metric',
    'invalid_metric_value'
  ]);

  const SERIES_INSUFFICIENCY_REASONS = Object.freeze([
    'insufficient_session_count',
    'insufficient_time_span',
    'stale_latest_session',
    'no_matching_cohort',
    'ambiguous_multiple_cohorts',
    'unsupported_metric'
  ]);

  const ACCEPTED_PROVENANCE = Object.freeze(['verified', 'observed', 'client_reported']);
  const TRUST_RANK = Object.freeze({
    client_reported: 1,
    observed: 2,
    verified: 3
  });

  const ALLOWED_EVIDENCE_CLASSES = Object.freeze([
    'audio_independent',
    'audio_guided',
    'non_audio_task',
    'self_check'
  ]);

  const AUDIO_KEY_RE = /audio|pcm|sample|buffer|wav|blob|stream/i;

  // Fallback mirror of evidence-adapter.js generic metric aliases
  const FALLBACK_GENERIC_ALIASES = Object.freeze({
    ukulele: Object.freeze({
      chordAccuracy: 'chord_accuracy',
      rhythmAccuracy: 'strum_rhythm',
      timingAccuracy: 'strum_rhythm',
      pitchAccuracy: 'single_note_pitch'
    }),
    guitar: Object.freeze({
      chordAccuracy: 'chord_voicing_accuracy',
      rhythmAccuracy: 'strum_pick_rhythm',
      timingAccuracy: 'strum_pick_rhythm',
      pitchAccuracy: 'melody_single_note'
    }),
    piano: Object.freeze({
      pitchAccuracy: 'note_melody_accuracy',
      chordAccuracy: 'chord_voicing_accuracy',
      timingAccuracy: 'onset_timing',
      rhythmAccuracy: 'onset_timing'
    }),
    bass: Object.freeze({
      pitchAccuracy: 'low_freq_pitch_accuracy',
      timingAccuracy: 'pluck_onset_timing',
      rhythmAccuracy: 'pluck_onset_timing'
    }),
    harmonica: Object.freeze({
      pitchAccuracy: 'single_note_pitch',
      timingAccuracy: 'rhythm_timing',
      rhythmAccuracy: 'rhythm_timing'
    }),
    harmonium: Object.freeze({
      pitchAccuracy: 'note_melody_accuracy',
      chordAccuracy: 'chord_harmony_accuracy',
      timingAccuracy: 'rhythm_sustain',
      rhythmAccuracy: 'rhythm_sustain'
    })
  });

  function getRegistry() {
    if (QCoach.coach && QCoach.coach.specialistRegistry) return QCoach.coach.specialistRegistry;
    if (typeof require === 'function') {
      try { return require('./specialist-registry.js'); } catch (_) {}
    }
    return null;
  }

  function getEvidenceAdapter() {
    if (QCoach.coach && QCoach.coach.evidenceAdapter) return QCoach.coach.evidenceAdapter;
    if (typeof require === 'function') {
      try { return require('./evidence-adapter.js'); } catch (_) {}
    }
    return null;
  }

  function getAssessmentContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') {
      try { return require('../core/assessment-contracts.js'); } catch (_) {}
    }
    return null;
  }

  function getAssessmentStore() {
    if (QCoach.assessmentStore) return QCoach.assessmentStore;
    if (typeof require === 'function') {
      try { return require('../core/assessment-store.js'); } catch (_) {}
    }
    return null;
  }

  function getStorageModule() {
    if (QCoach.storage) return QCoach.storage;
    if (typeof require === 'function') {
      try { return require('../core/storage.js'); } catch (_) {}
    }
    return null;
  }

  function deepFreeze(obj) {
    if (obj === null || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
    Object.freeze(obj);
    const keys = Object.keys(obj);
    for (let i = 0; i < keys.length; i += 1) {
      deepFreeze(obj[keys[i]]);
    }
    return obj;
  }

  function round3(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return null;
    const r = Math.round(n * 1000) / 1000;
    return Object.is(r, -0) ? 0 : r;
  }

  function normalizeMetricRatio(rawVal) {
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) return null;
    if (rawVal >= 0 && rawVal <= 1) return round3(rawVal);
    if (rawVal > 1 && rawVal <= 100) return round3(rawVal / 100);
    return null;
  }

  function normalizeInstrument(raw) {
    if (typeof raw !== 'string') return null;
    const norm = raw.trim().toLowerCase();
    return SUPPORTED_INSTRUMENTS.includes(norm) ? norm : null;
  }

  function parseUtcIso(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const ms = Date.parse(raw.trim());
    if (!Number.isFinite(ms)) return null;
    return { ms, iso: new Date(ms).toISOString() };
  }

  function resolveScopeId(opts) {
    const o = opts || {};
    if (typeof o.scopeId === 'string' && o.scopeId.trim()) return o.scopeId.trim();
    const sm = getStorageModule();
    if (sm && typeof sm.getActiveAccountScopeId === 'function') {
      return sm.getActiveAccountScopeId(o.user);
    }
    return (o.user && o.user.id) ? String(o.user.id) : 'guest';
  }

  function mapProvenanceStatus(rawRecord) {
    const adapter = getEvidenceAdapter();
    if (adapter && typeof adapter.mapProvenanceStatus === 'function') {
      return adapter.mapProvenanceStatus(rawRecord);
    }
    if (!rawRecord || typeof rawRecord !== 'object') return 'unassessable';
    const rawVer = typeof rawRecord.verification_status === 'string'
      ? rawRecord.verification_status.trim().toLowerCase()
      : (typeof rawRecord.trustLevel === 'string' ? rawRecord.trustLevel.trim().toLowerCase() : '');
    const rawStatus = typeof rawRecord.status === 'string' ? rawRecord.status.trim().toLowerCase() : '';
    if (rawVer === 'server_verified' || (rawStatus === 'verified' && rawRecord.authoritativeServerVerified === true)) {
      return 'verified';
    }
    if (rawVer === 'client_reported' || rawStatus === 'client_reported') return 'client_reported';
    if (rawStatus === 'observed') return 'observed';
    if (rawStatus === 'heuristic') return 'heuristic';
    if (rawStatus === 'unassessable') return 'unassessable';
    if (rawStatus === 'verified') return 'client_reported';
    return 'client_reported';
  }

  function resolveAliasMetricId(instrumentId, rawMetricKey) {
    const key = typeof rawMetricKey === 'string' ? rawMetricKey.trim() : '';
    if (!key) return '';
    const adapter = getEvidenceAdapter();
    const table = (adapter && adapter.GENERIC_TO_INSTRUMENT_METRIC) || FALLBACK_GENERIC_ALIASES;
    if (table && table[instrumentId] && table[instrumentId][key]) {
      return table[instrumentId][key];
    }
    return key;
  }

  function isMetricSupported(instrumentId, canonicalMetricId) {
    const reg = getRegistry();
    if (reg && typeof reg.isMetricSupported === 'function') {
      return reg.isMetricSupported(instrumentId, canonicalMetricId);
    }
    return Boolean(canonicalMetricId);
  }

  function lookupBaselineRubric(instrumentId, rubricId) {
    if (!instrumentId || typeof rubricId !== 'string' || !rubricId.trim()) return null;
    const contracts = getAssessmentContracts();
    const byInst = contracts && contracts.TASK_ASSESSMENT_RUBRICS && contracts.TASK_ASSESSMENT_RUBRICS[instrumentId];
    if (!byInst || typeof byInst !== 'object') return null;
    const keys = Object.keys(byInst);
    for (let i = 0; i < keys.length; i += 1) {
      const r = byInst[keys[i]];
      if (r && r.rubricId === rubricId) return r;
    }
    return null;
  }

  function resolveCalibrationCohort(raw, instrumentId, requireExplicitDifficulty) {
    const rawRubricId = typeof raw.rubricId === 'string' ? raw.rubricId.trim() : '';
    if (!rawRubricId) {
      return { ok: false, reason: 'missing_or_invalid_rubric_id' };
    }
    const matchedRubric = lookupBaselineRubric(instrumentId, rawRubricId);
    if (!matchedRubric) {
      return { ok: false, reason: 'missing_or_invalid_rubric_id' };
    }
    // QCOACH-CORE-001 (CORE-P0-02): Reject unknown/retired rubricVersion fail-closed;
    // when strictRubricVersion is requested, missing rubricVersion also fails closed.
    const explicitRver = (typeof raw.rubricVersion === 'string') ? raw.rubricVersion.trim() : '';
    const activeRver = matchedRubric.rubricVersion || 'v1';
    if (explicitRver && explicitRver !== activeRver) {
      return { ok: false, reason: 'unknown_or_retired_rubric_version' };
    }
    if (raw.requireExplicitRubricVersion === true && !explicitRver) {
      return { ok: false, reason: 'missing_rubric_version' };
    }

    const hasDifficultyTierProp = Object.prototype.hasOwnProperty.call(raw, 'difficultyTier') && raw.difficultyTier !== undefined;
    const hasDifficultyProp = Object.prototype.hasOwnProperty.call(raw, 'difficulty') && raw.difficulty !== undefined;

    let difficultyTier = null;
    if (hasDifficultyTierProp || hasDifficultyProp) {
      const candidate = hasDifficultyTierProp ? raw.difficultyTier : raw.difficulty;
      if (candidate === null) {
        if (requireExplicitDifficulty) {
          return { ok: false, reason: 'missing_or_ambiguous_difficulty_metadata' };
        }
        difficultyTier = 'rubric_default';
      } else if (typeof candidate === 'string' && candidate.trim()) {
        if (hasDifficultyTierProp && hasDifficultyProp && raw.difficulty !== null) {
          if (typeof raw.difficulty !== 'string' || raw.difficulty.trim().toLowerCase() !== candidate.trim().toLowerCase()) {
            return { ok: false, reason: 'missing_or_ambiguous_difficulty_metadata' };
          }
        }
        difficultyTier = candidate.trim().toLowerCase();
      } else {
        return { ok: false, reason: 'missing_or_ambiguous_difficulty_metadata' };
      }
    } else if (requireExplicitDifficulty) {
      return { ok: false, reason: 'missing_or_ambiguous_difficulty_metadata' };
    } else {
      difficultyTier = 'rubric_default';
    }

    const passScore = (typeof raw.rubricPassScore === 'number' && Number.isFinite(raw.rubricPassScore))
      ? round3(raw.rubricPassScore)
      : round3(matchedRubric.passScore);
    if (passScore === null || passScore < 0 || passScore > 100) {
      return { ok: false, reason: 'missing_or_invalid_rubric_id' };
    }

    const calStatusRaw = typeof raw.rubricCalibrationStatus === 'string' && raw.rubricCalibrationStatus.trim()
      ? raw.rubricCalibrationStatus.trim().toLowerCase()
      : (typeof raw.calibrationStatus === 'string' && raw.calibrationStatus.trim()
        ? raw.calibrationStatus.trim().toLowerCase()
        : (matchedRubric.calibrationStatus || 'uncalibrated'));

    const pitchTol = typeof matchedRubric.pitchCentsTolerance === 'number' ? matchedRubric.pitchCentsTolerance : 'unknown';
    const timingTol = typeof matchedRubric.timingToleranceMs === 'number' ? matchedRubric.timingToleranceMs : 'unknown';
    const calibrationCohortId = `cal:${rawRubricId}|pass:${passScore}|status:${calStatusRaw}|tol:${pitchTol}c_${timingTol}ms|diff:${difficultyTier}`;

    return {
      ok: true,
      rubricId: rawRubricId,
      rubricPassScore: passScore,
      calibrationStatus: calStatusRaw,
      difficultyTier,
      calibrationCohortId
    };
  }

  function canonicalizeBagForFingerprint(bag) {
    if (!bag || typeof bag !== 'object' || Array.isArray(bag)) return {};
    const keys = Object.keys(bag).sort();
    const out = {};
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (AUDIO_KEY_RE.test(k)) continue;
      const entry = bag[k];
      if (typeof entry === 'number') {
        const norm = normalizeMetricRatio(entry);
        out[k] = norm !== null ? norm : '__invalid__';
      } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const norm = normalizeMetricRatio(entry.score);
        const obj = { score: norm !== null ? norm : '__invalid__' };
        if (typeof entry.confidence === 'string' && entry.confidence.trim()) {
          obj.confidence = entry.confidence.trim().toLowerCase();
        }
        out[k] = obj;
      } else {
        out[k] = '__invalid__';
      }
    }
    return out;
  }

  function canonicalJsonStringify(val) {
    if (val === null || typeof val !== 'object') {
      if (typeof val === 'number' && Object.is(val, -0)) return '0';
      return JSON.stringify(val);
    }
    if (Array.isArray(val)) {
      return '[' + val.map((item) => canonicalJsonStringify(item)).join(',') + ']';
    }
    const keys = Object.keys(val).sort();
    const parts = [];
    for (let i = 0; i < keys.length; i += 1) {
      parts.push(JSON.stringify(keys[i]) + ':' + canonicalJsonStringify(val[keys[i]]));
    }
    return '{' + parts.join(',') + '}';
  }

  function computeDualFnv1a64(str) {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i += 1) {
      const c = str.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (c + i) & 0xffff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `fp_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  }

  function buildCanonicalLongitudinalPayload(raw, ctx) {
    const scoreNorm = typeof raw.score === 'number' ? normalizeMetricRatio(raw.score) : null;
    const rubricPassNorm = typeof raw.rubricPassScore === 'number'
      ? round3(raw.rubricPassScore)
      : (ctx.cohort && ctx.cohort.ok ? ctx.cohort.rubricPassScore : null);

    return {
      calibrationCohortId: ctx.cohort && ctx.cohort.ok ? ctx.cohort.calibrationCohortId : '',
      capturedAt: ctx.capturedAtIso || null,
      competencyBundleId: typeof raw.competencyBundleId === 'string' ? raw.competencyBundleId.trim() : '',
      confidence: typeof raw.confidence === 'string' ? raw.confidence.trim().toLowerCase() : '',
      dimensionScores: canonicalizeBagForFingerprint(raw.dimensionScores),
      evidenceClass: typeof raw.evidenceClass === 'string' ? raw.evidenceClass.trim().toLowerCase() : '',
      instrumentId: ctx.instrumentId || '',
      interrupted: Boolean(raw.interrupted),
      metrics: canonicalizeBagForFingerprint(raw.metrics),
      provenanceStatus: ctx.provenanceStatus || '',
      rubricId: typeof raw.rubricId === 'string' ? raw.rubricId.trim() : '',
      rubricPassScore: rubricPassNorm,
      score: scoreNorm,
      sessionId: typeof raw.sessionId === 'string' ? raw.sessionId.trim() : '',
      taskId: typeof raw.taskId === 'string' ? raw.taskId.trim() : ''
    };
  }

  function diffCanonicalPayloads(a, b) {
    const keys = Array.from(new Set(Object.keys(a).concat(Object.keys(b)))).sort();
    const diff = [];
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      if (canonicalJsonStringify(a[k]) !== canonicalJsonStringify(b[k])) {
        diff.push(k);
      }
    }
    return diff;
  }

  function createDiagnostics(totalInputRecords) {
    return {
      totalInputRecords,
      exactDuplicatesCollapsed: 0,
      quarantinedConflictCount: 0,
      missingAttemptIdFallbackCount: 0,
      collapsedMetricDuplicates: 0,
      excludedRecordCount: 0,
      excludedMetricObservationCount: 0,
      exclusionsByReason: {},
      conflicts: [],
      metricConflicts: [],
      errors: []
    };
  }

  function recordRecordExclusion(diag, reason) {
    diag.excludedRecordCount += 1;
    diag.exclusionsByReason[reason] = (diag.exclusionsByReason[reason] || 0) + 1;
  }

  function recordMetricExclusion(diag, reason) {
    diag.excludedMetricObservationCount += 1;
    diag.exclusionsByReason[reason] = (diag.exclusionsByReason[reason] || 0) + 1;
  }

  function extractBagEntry(entry) {
    if (typeof entry === 'number') {
      return { valid: normalizeMetricRatio(entry) !== null, value: normalizeMetricRatio(entry), confidence: null };
    }
    if (entry && typeof entry === 'object' && !Array.isArray(entry) && typeof entry.score === 'number') {
      const norm = normalizeMetricRatio(entry.score);
      const conf = typeof entry.confidence === 'string' && entry.confidence.trim()
        ? entry.confidence.trim().toLowerCase()
        : null;
      return { valid: norm !== null, value: norm, confidence: conf };
    }
    return { valid: false, value: null, confidence: null };
  }

  function reconcileRecordMetrics(raw, instrumentId, attemptId, diag) {
    const dimBag = (raw.dimensionScores && typeof raw.dimensionScores === 'object' && !Array.isArray(raw.dimensionScores))
      ? raw.dimensionScores
      : {};
    const metBag = (raw.metrics && typeof raw.metrics === 'object' && !Array.isArray(raw.metrics))
      ? raw.metrics
      : {};

    const dimKeys = Object.keys(dimBag).filter((k) => !AUDIO_KEY_RE.test(k)).sort();
    const metKeys = Object.keys(metBag).filter((k) => !AUDIO_KEY_RE.test(k)).sort();
    const allRawKeys = Array.from(new Set(dimKeys.concat(metKeys))).sort();

    // Step 1: Resolve same-raw-key across dimensionScores and metrics (fail-closed on conflict)
    const afterCrossBag = [];
    for (let i = 0; i < allRawKeys.length; i += 1) {
      const rawKey = allRawKeys[i];
      const inDim = Object.prototype.hasOwnProperty.call(dimBag, rawKey);
      const inMet = Object.prototype.hasOwnProperty.call(metBag, rawKey);

      if (inDim && inMet) {
        const dEx = extractBagEntry(dimBag[rawKey]);
        const mEx = extractBagEntry(metBag[rawKey]);
        if (dEx.valid && mEx.valid && dEx.value === mEx.value) {
          diag.collapsedMetricDuplicates += 1;
          afterCrossBag.push({
            rawKey,
            valid: true,
            value: dEx.value,
            confidence: dEx.confidence || mEx.confidence || null
          });
        } else {
          const canonicalId = resolveAliasMetricId(instrumentId, rawKey);
          recordMetricExclusion(diag, 'conflicting_cross_bag_metric_values');
          diag.metricConflicts.push({
            attemptId: attemptId || null,
            canonicalMetricId: canonicalId || rawKey,
            rawKeys: [rawKey],
            reason: 'conflicting_cross_bag_metric_values'
          });
        }
      } else {
        const ex = extractBagEntry(inDim ? dimBag[rawKey] : metBag[rawKey]);
        afterCrossBag.push({
          rawKey,
          valid: ex.valid,
          value: ex.value,
          confidence: ex.confidence
        });
      }
    }

    // Step 2: Map to canonical metric IDs, validate support & numeric validity, detect alias collisions
    const byCanonical = new Map();
    for (let i = 0; i < afterCrossBag.length; i += 1) {
      const item = afterCrossBag[i];
      const canonicalId = resolveAliasMetricId(instrumentId, item.rawKey);
      if (!canonicalId || !isMetricSupported(instrumentId, canonicalId)) {
        recordMetricExclusion(diag, 'unsupported_metric');
        continue;
      }
      if (!item.valid || item.value === null) {
        recordMetricExclusion(diag, 'invalid_metric_value');
        continue;
      }
      if (!byCanonical.has(canonicalId)) {
        byCanonical.set(canonicalId, []);
      }
      byCanonical.get(canonicalId).push(item);
    }

    const cleanMetrics = {};
    const canonicalIds = Array.from(byCanonical.keys()).sort();
    for (let i = 0; i < canonicalIds.length; i += 1) {
      const cid = canonicalIds[i];
      const entries = byCanonical.get(cid);
      if (entries.length === 1) {
        cleanMetrics[cid] = entries[0].confidence
          ? { score: entries[0].value, confidence: entries[0].confidence }
          : entries[0].value;
      } else {
        const firstVal = entries[0].value;
        const allAgree = entries.every((e) => e.value === firstVal);
        if (allAgree) {
          diag.collapsedMetricDuplicates += (entries.length - 1);
          const firstConf = entries.find((e) => e.confidence);
          cleanMetrics[cid] = firstConf
            ? { score: firstVal, confidence: firstConf.confidence }
            : firstVal;
        } else {
          recordMetricExclusion(diag, 'conflicting_metric_alias_values');
          diag.metricConflicts.push({
            attemptId: attemptId || null,
            canonicalMetricId: cid,
            rawKeys: entries.map((e) => e.rawKey).sort(),
            reason: 'conflicting_metric_alias_values'
          });
        }
      }
    }

    return cleanMetrics;
  }

  function classifySeriesPoints(sessionPoints, nowMs) {
    const insufficiencyReasons = [];
    const sessionCount = sessionPoints.length;
    const earliestMs = sessionCount > 0 ? Date.parse(sessionPoints[0].capturedAt) : 0;
    const latestMs = sessionCount > 0 ? Date.parse(sessionPoints[sessionCount - 1].capturedAt) : 0;
    const elapsedMs = sessionCount > 0 ? Math.max(0, latestMs - earliestMs) : 0;
    const latestAgeMs = sessionCount > 0 ? Math.max(0, nowMs - latestMs) : Infinity;

    const elapsedUtcDays = round3(elapsedMs / MS_PER_DAY);
    const latestSessionAgeDays = Number.isFinite(latestAgeMs) ? round3(latestAgeMs / MS_PER_DAY) : null;

    if (sessionCount < DEFAULT_THRESHOLDS.minComparableSessions) {
      insufficiencyReasons.push('insufficient_session_count');
    }
    if (elapsedMs < DEFAULT_THRESHOLDS.minElapsedUtcDays * MS_PER_DAY) {
      insufficiencyReasons.push('insufficient_time_span');
    }
    if (latestAgeMs > DEFAULT_THRESHOLDS.maxLatestSessionAgeDays * MS_PER_DAY) {
      insufficiencyReasons.push('stale_latest_session');
    }

    if (insufficiencyReasons.length > 0) {
      return {
        trendClass: 'insufficient_evidence',
        insufficiencyReasons,
        elapsedUtcDays,
        latestSessionAgeDays,
        baselineMean: null,
        recentMean: null,
        delta: null,
        range: null
      };
    }

    const splitIndex = Math.floor(sessionCount / 2);
    const baselineSlice = sessionPoints.slice(0, splitIndex);
    const recentSlice = sessionPoints.slice(sessionCount - splitIndex);

    let baseSum = 0;
    for (let i = 0; i < baselineSlice.length; i += 1) baseSum += baselineSlice[i].value;
    let recentSum = 0;
    for (let i = 0; i < recentSlice.length; i += 1) recentSum += recentSlice[i].value;

    const baselineMean = round3(baseSum / baselineSlice.length);
    const recentMean = round3(recentSum / recentSlice.length);
    const delta = round3(recentMean - baselineMean);

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < sessionPoints.length; i += 1) {
      const v = sessionPoints[i].value;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    const range = round3(maxVal - minVal);

    // Exact approved DEC-04 precedence:
    // 1. range > 0.200 -> inconsistent
    // 2. delta >= +0.050 -> improving
    // 3. delta <= -0.050 -> needs_attention
    // 4. else -> stable
    let trendClass = 'stable';
    if (range > DEFAULT_THRESHOLDS.maxStableRange) {
      trendClass = 'inconsistent';
    } else if (delta >= DEFAULT_THRESHOLDS.improvementDeltaMin) {
      trendClass = 'improving';
    } else if (delta <= DEFAULT_THRESHOLDS.declineDeltaMax) {
      trendClass = 'needs_attention';
    }

    return {
      trendClass,
      insufficiencyReasons: [],
      elapsedUtcDays,
      latestSessionAgeDays,
      baselineMean,
      recentMean,
      delta,
      range
    };
  }

  function summarizeProvenance(statuses) {
    const counts = { verified: 0, observed: 0, client_reported: 0 };
    let lowest = 'verified';
    for (let i = 0; i < statuses.length; i += 1) {
      const s = statuses[i];
      if (counts[s] !== undefined) {
        counts[s] += 1;
        if (TRUST_RANK[s] < TRUST_RANK[lowest]) lowest = s;
      }
    }
    // Dominant status: highest count, tie-break toward lower trust (conservative)
    let dominant = 'client_reported';
    let bestCount = -1;
    const order = ['client_reported', 'observed', 'verified'];
    for (let i = 0; i < order.length; i += 1) {
      const s = order[i];
      if (counts[s] > bestCount) {
        bestCount = counts[s];
        dominant = s;
      }
    }
    return {
      dominantStatus: dominant,
      lowestTrustStatus: lowest,
      countsByStatus: counts
    };
  }

  function makeWindowConfig() {
    return {
      minComparableSessions: DEFAULT_THRESHOLDS.minComparableSessions,
      minElapsedUtcDays: DEFAULT_THRESHOLDS.minElapsedUtcDays,
      rollingWindowDays: DEFAULT_THRESHOLDS.rollingWindowDays,
      maxLatestSessionAgeDays: DEFAULT_THRESHOLDS.maxLatestSessionAgeDays,
      improvementDeltaMin: DEFAULT_THRESHOLDS.improvementDeltaMin,
      declineDeltaMax: DEFAULT_THRESHOLDS.declineDeltaMax,
      maxStableRange: DEFAULT_THRESHOLDS.maxStableRange,
      thresholdsStatus: 'owner_approved'
    };
  }

  /**
   * Pure, storage-free longitudinal evaluation over caller-provided records.
   */
  function evaluateLongitudinalSeries(records, opts) {
    const options = opts || {};
    const nowMs = (typeof options.nowMs === 'number' && Number.isFinite(options.nowMs))
      ? options.nowMs
      : Date.now();
    const generatedAt = new Date(nowMs).toISOString();
    const scopeId = (typeof options.scopeId === 'string' && options.scopeId.trim())
      ? options.scopeId.trim()
      : 'ephemeral';
    const expectedInst = normalizeInstrument(options.instrumentId);
    const appliedTaskIdFilter = (typeof options.taskId === 'string' && options.taskId.trim())
      ? options.taskId.trim()
      : null;
    const queryScope = appliedTaskIdFilter ? 'task_scoped' : 'cohort_wide';
    const requireExplicitDifficulty = Boolean(options.requireExplicitDifficulty);
    const allowMissingAttemptIdFallback = Boolean(options.allowMissingAttemptIdFallback);
    const inputList = Array.isArray(records) ? records : [];
    const diag = createDiagnostics(inputList.length);

    if (!expectedInst) {
      diag.errors.push('invalid_or_unsupported_instrument');
      return deepFreeze({
        schemaVersion: SCHEMA_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        generatedAt,
        scopeId,
        instrumentId: typeof options.instrumentId === 'string' ? options.instrumentId.trim().toLowerCase() : '',
        queryScope,
        appliedTaskIdFilter,
        status: 'invalid_instrument',
        windowConfig: makeWindowConfig(),
        series: [],
        diagnostics: diag
      });
    }

    const windowMs = DEFAULT_THRESHOLDS.rollingWindowDays * MS_PER_DAY;
    const preValidated = [];

    // Phase 1: Early structural, instrument, timestamp, window, attemptId, sessionId gates
    for (let i = 0; i < inputList.length; i += 1) {
      const raw = inputList[i];
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        recordRecordExclusion(diag, 'invalid_record_shape');
        continue;
      }

      const inst = normalizeInstrument(raw.instrumentId);
      if (!inst || inst !== expectedInst) {
        recordRecordExclusion(diag, 'instrument_mismatch');
        continue;
      }

      const parsedTs = parseUtcIso(raw.recordedAt || raw.capturedAt || raw.completedAt || raw.timestamp);
      if (!parsedTs) {
        recordRecordExclusion(diag, 'invalid_or_missing_timestamp');
        continue;
      }

      const futureSkewMs = parsedTs.ms - nowMs;
      if (futureSkewMs > MAX_CLOCK_SKEW_FUTURE_MS) {
        recordRecordExclusion(diag, 'future_timestamp_skew');
        continue;
      }

      const effectiveAgeMs = futureSkewMs > 0 ? 0 : (nowMs - parsedTs.ms);
      if (effectiveAgeMs > windowMs) {
        recordRecordExclusion(diag, 'outside_rolling_window');
        continue;
      }

      const rawAttemptId = (typeof raw.attemptId === 'string' && raw.attemptId.trim()) ? raw.attemptId.trim() : null;
      if (!rawAttemptId && !allowMissingAttemptIdFallback) {
        recordRecordExclusion(diag, 'missing_attempt_id');
        continue;
      }

      const sessionId = (typeof raw.sessionId === 'string' && raw.sessionId.trim()) ? raw.sessionId.trim() : null;
      if (!sessionId) {
        recordRecordExclusion(diag, 'missing_session_id');
        continue;
      }

      const provenanceStatus = mapProvenanceStatus(raw);
      const cohort = resolveCalibrationCohort(raw, inst, requireExplicitDifficulty);
      const canonicalPayload = buildCanonicalLongitudinalPayload(raw, {
        instrumentId: inst,
        capturedAtIso: parsedTs.iso,
        provenanceStatus,
        cohort
      });
      const canonicalJson = canonicalJsonStringify(canonicalPayload);
      const fingerprint = computeDualFnv1a64(canonicalJson);

      preValidated.push({
        raw,
        instrumentId: inst,
        capturedAtIso: parsedTs.iso,
        capturedAtMs: parsedTs.ms,
        attemptId: rawAttemptId,
        usedFallbackId: !rawAttemptId,
        dedupeKey: rawAttemptId || `anon:${fingerprint}`,
        sessionId,
        taskId: typeof raw.taskId === 'string' ? raw.taskId.trim() : '',
        provenanceStatus,
        cohort,
        canonicalPayload,
        canonicalJson,
        fingerprint
      });
    }

    // Phase 2: Canonical duplicate collapse & conflict quarantine (Findings 2 & 4)
    const groupsByAttempt = new Map();
    for (let i = 0; i < preValidated.length; i += 1) {
      const item = preValidated[i];
      if (!groupsByAttempt.has(item.dedupeKey)) {
        groupsByAttempt.set(item.dedupeKey, []);
      }
      groupsByAttempt.get(item.dedupeKey).push(item);
    }

    const deduplicated = [];
    groupsByAttempt.forEach((group, key) => {
      if (group.length === 1) {
        if (group[0].usedFallbackId) diag.missingAttemptIdFallbackCount += 1;
        deduplicated.push(group[0]);
        return;
      }
      const first = group[0];
      let hasConflict = false;
      const diffSet = new Set();
      for (let i = 1; i < group.length; i += 1) {
        if (group[i].fingerprint !== first.fingerprint || group[i].canonicalJson !== first.canonicalJson) {
          hasConflict = true;
          const diffs = diffCanonicalPayloads(first.canonicalPayload, group[i].canonicalPayload);
          for (let d = 0; d < diffs.length; d += 1) diffSet.add(diffs[d]);
        }
      }
      if (hasConflict) {
        diag.quarantinedConflictCount += group.length;
        for (let i = 0; i < group.length; i += 1) {
          recordRecordExclusion(diag, 'conflicting_longitudinal_payload');
        }
        diag.conflicts.push({
          attemptId: first.attemptId || key,
          reason: 'conflicting_longitudinal_payload',
          differingFields: Array.from(diffSet).sort(),
          quarantinedCount: group.length
        });
      } else {
        diag.exactDuplicatesCollapsed += (group.length - 1);
        if (first.usedFallbackId) diag.missingAttemptIdFallbackCount += 1;
        deduplicated.push(first);
      }
    });

    // Phase 3: Remaining record-level eligibility gates + Pre-Aggregation taskId filter (Finding 5)
    const adapter = getEvidenceAdapter();
    const cohortBuckets = new Map(); // cohortKey -> { cohort, taskIds: Set, limitations: Set, sessions: Map<sessionId, { values, statuses, latestMs, latestIso }> }

    for (let i = 0; i < deduplicated.length; i += 1) {
      const rec = deduplicated[i];
      const raw = rec.raw;

      if (Boolean(raw.interrupted)) {
        recordRecordExclusion(diag, 'attempt_interrupted');
        continue;
      }

      if (!rec.cohort.ok) {
        recordRecordExclusion(diag, rec.cohort.reason);
        continue;
      }

      const evidenceClass = typeof raw.evidenceClass === 'string' ? raw.evidenceClass.trim().toLowerCase() : '';
      if (!ALLOWED_EVIDENCE_CLASSES.includes(evidenceClass)) {
        recordRecordExclusion(diag, 'unassessable_evidence_class');
        continue;
      }

      const confidence = typeof raw.confidence === 'string' ? raw.confidence.trim().toLowerCase() : '';
      if (confidence !== 'high' && confidence !== 'medium') {
        recordRecordExclusion(diag, 'insufficient_confidence');
        continue;
      }

      if (!ACCEPTED_PROVENANCE.includes(rec.provenanceStatus)) {
        recordRecordExclusion(diag, 'disallowed_provenance');
        continue;
      }

      // Finding 5: Apply taskId filter to raw eligible records BEFORE session aggregation
      if (appliedTaskIdFilter && rec.taskId !== appliedTaskIdFilter) {
        recordRecordExclusion(diag, 'task_filter_mismatch');
        continue;
      }

      // Finding 4: Reconcile dimensionScores vs. metrics & alias collisions before adapter invocation
      const cleanMetrics = reconcileRecordMetrics(raw, rec.instrumentId, rec.attemptId, diag);
      const metricKeys = Object.keys(cleanMetrics);
      if (metricKeys.length === 0) continue;

      // Clean single-bag handoff to evidence-adapter.js with explicit UTC capturedAt & 30d window
      let envelopes = [];
      if (adapter && typeof adapter.normalizeFromRecord === 'function') {
        const handoffRecord = {
          sourceModule: 'assessment',
          recordId: rec.attemptId || rec.dedupeKey,
          attemptId: rec.attemptId || rec.dedupeKey,
          instrumentId: rec.instrumentId,
          activityId: rec.taskId || '',
          rubricId: rec.cohort.rubricId,
          evidenceClass,
          confidence,
          status: raw.status,
          verification_status: raw.verification_status,
          trustLevel: raw.trustLevel,
          authoritativeServerVerified: raw.authoritativeServerVerified,
          capturedAt: rec.capturedAtIso,
          metrics: cleanMetrics,
          limitations: Array.isArray(raw.limitations) ? raw.limitations.slice() : []
        };
        envelopes = adapter.normalizeFromRecord(handoffRecord, {
          expectedInstrumentId: rec.instrumentId,
          nowMs: Math.max(nowMs, rec.capturedAtMs), // Clamped <=15m future skew already validated
          maxAgeMs: windowMs,
          sourceModule: 'assessment'
        });
      } else {
        for (let m = 0; m < metricKeys.length; m += 1) {
          const mk = metricKeys[m];
          const entry = cleanMetrics[mk];
          const val = typeof entry === 'number' ? entry : entry.score;
          envelopes.push({
            metricId: mk,
            value: val,
            evidenceClass,
            status: rec.provenanceStatus,
            confidence: (entry && typeof entry === 'object' && entry.confidence) ? entry.confidence : confidence,
            capturedAt: rec.capturedAtIso,
            limitations: rec.provenanceStatus === 'client_reported' ? ['client-reported result; not server verified'] : []
          });
        }
      }

      for (let e = 0; e < envelopes.length; e += 1) {
        const env = envelopes[e];
        if (!env || env.value === null || env.status === 'unassessable' || !ACCEPTED_PROVENANCE.includes(env.status)) {
          continue;
        }
        if (env.confidence !== 'high' && env.confidence !== 'medium') {
          continue;
        }

        const cohortKey = `${rec.instrumentId}::${env.metricId}::${evidenceClass}::${rec.cohort.rubricId}::${rec.cohort.calibrationCohortId}`;
        if (!cohortBuckets.has(cohortKey)) {
          cohortBuckets.set(cohortKey, {
            cohortKey,
            cohort: {
              instrumentId: rec.instrumentId,
              metricId: env.metricId,
              evidenceClass,
              rubricId: rec.cohort.rubricId,
              calibrationCohortId: rec.cohort.calibrationCohortId
            },
            taskIds: new Set(),
            limitations: new Set(),
            allStatuses: [],
            sessions: new Map()
          });
        }
        const bucket = cohortBuckets.get(cohortKey);
        if (rec.taskId) bucket.taskIds.add(rec.taskId);
        if (rec.usedFallbackId) bucket.limitations.add('missing_attempt_id_fallback_used');
        if (Array.isArray(env.limitations)) {
          for (let l = 0; l < env.limitations.length; l += 1) {
            bucket.limitations.add(env.limitations[l]);
          }
        }
        bucket.allStatuses.push(env.status);

        if (!bucket.sessions.has(rec.sessionId)) {
          bucket.sessions.set(rec.sessionId, {
            sessionId: rec.sessionId,
            values: [],
            statuses: [],
            latestMs: rec.capturedAtMs,
            latestIso: rec.capturedAtIso
          });
        }
        const sBucket = bucket.sessions.get(rec.sessionId);
        sBucket.values.push(env.value);
        sBucket.statuses.push(env.status);
        if (rec.capturedAtMs > sBucket.latestMs) {
          sBucket.latestMs = rec.capturedAtMs;
          sBucket.latestIso = rec.capturedAtIso;
        }
      }
    }

    // Phase 4: Build sorted immutable MetricTrendSeries array
    const sortedCohortKeys = Array.from(cohortBuckets.keys()).sort();
    const series = [];

    for (let i = 0; i < sortedCohortKeys.length; i += 1) {
      const bucket = cohortBuckets.get(sortedCohortKeys[i]);
      const sessionPoints = [];
      bucket.sessions.forEach((s) => {
        let sum = 0;
        for (let k = 0; k < s.values.length; k += 1) sum += s.values[k];
        const sProv = summarizeProvenance(s.statuses);
        sessionPoints.push({
          sessionId: s.sessionId,
          capturedAt: s.latestIso,
          value: round3(sum / s.values.length),
          attemptCount: s.values.length,
          lowestTrustStatus: sProv.lowestTrustStatus
        });
      });

      sessionPoints.sort((a, b) => {
        const diff = Date.parse(a.capturedAt) - Date.parse(b.capturedAt);
        if (diff !== 0) return diff;
        return a.sessionId < b.sessionId ? -1 : (a.sessionId > b.sessionId ? 1 : 0);
      });

      const classified = classifySeriesPoints(sessionPoints, nowMs);
      const provSummary = summarizeProvenance(bucket.allStatuses);

      series.push({
        cohortKey: bucket.cohortKey,
        cohort: bucket.cohort,
        queryScope,
        appliedTaskIdFilter,
        trendClass: classified.trendClass,
        insufficiencyReasons: classified.insufficiencyReasons,
        sessionCount: sessionPoints.length,
        elapsedUtcDays: classified.elapsedUtcDays,
        latestSessionAgeDays: classified.latestSessionAgeDays,
        baselineMean: classified.baselineMean,
        recentMean: classified.recentMean,
        delta: classified.delta,
        range: classified.range,
        provenanceSummary: provSummary,
        sourceTaskIds: Array.from(bucket.taskIds).sort(),
        sessionPoints,
        limitations: Array.from(bucket.limitations).sort()
      });
    }

    return deepFreeze({
      schemaVersion: SCHEMA_VERSION,
      algorithmVersion: ALGORITHM_VERSION,
      generatedAt,
      scopeId,
      instrumentId: expectedInst,
      queryScope,
      appliedTaskIdFilter,
      status: series.length > 0 ? 'ok' : 'no_data',
      windowConfig: makeWindowConfig(),
      series,
      diagnostics: diag
    });
  }

  /**
   * Loads scoped persisted assessment state (read-only) and evaluates all cohort-wide series.
   */
  function getLongitudinalSnapshot(opts) {
    const options = opts || {};
    const expectedInst = normalizeInstrument(options.instrumentId);
    const scopeId = resolveScopeId(options);

    if (!expectedInst) {
      return evaluateLongitudinalSeries([], Object.assign({}, options, { scopeId, taskId: null }));
    }

    const store = getAssessmentStore();
    let attempts = [];
    if (store && typeof store.loadInstrumentAssessmentState === 'function') {
      const state = store.loadInstrumentAssessmentState({
        scopeId,
        user: options.user,
        instrumentId: expectedInst,
        storage: options.storage,
        registry: options.registry
      });
      if (state && Array.isArray(state.attempts)) {
        attempts = state.attempts;
      }
    }

    return evaluateLongitudinalSeries(attempts, {
      instrumentId: expectedInst,
      scopeId,
      nowMs: options.nowMs,
      requireExplicitDifficulty: options.requireExplicitDifficulty,
      allowMissingAttemptIdFallback: options.allowMissingAttemptIdFallback
    });
  }

  /**
   * Targeted single-metric trend lookup with pre-aggregation taskId isolation and
   * fail-closed cohort disambiguation.
   */
  function getMetricTrend(opts) {
    const options = opts || {};
    const nowMs = (typeof options.nowMs === 'number' && Number.isFinite(options.nowMs))
      ? options.nowMs
      : Date.now();
    const generatedAt = new Date(nowMs).toISOString();
    const expectedInst = normalizeInstrument(options.instrumentId);
    const scopeId = Array.isArray(options.records)
      ? ((typeof options.scopeId === 'string' && options.scopeId.trim()) ? options.scopeId.trim() : 'ephemeral')
      : resolveScopeId(options);
    const appliedTaskIdFilter = (typeof options.taskId === 'string' && options.taskId.trim())
      ? options.taskId.trim()
      : null;
    const queryScope = appliedTaskIdFilter ? 'task_scoped' : 'cohort_wide';
    const requestedMetricId = typeof options.metricId === 'string' ? options.metricId.trim() : '';

    if (!expectedInst) {
      const snap = evaluateLongitudinalSeries([], { instrumentId: options.instrumentId, scopeId, nowMs, taskId: appliedTaskIdFilter });
      return deepFreeze({
        schemaVersion: SCHEMA_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        generatedAt,
        scopeId,
        instrumentId: snap.instrumentId,
        queryScope,
        appliedTaskIdFilter,
        requestedMetricId,
        canonicalMetricId: null,
        trendClass: 'insufficient_evidence',
        insufficiencyReasons: ['no_matching_cohort'],
        series: null,
        ambiguousCohortKeys: [],
        diagnostics: snap.diagnostics
      });
    }

    const canonicalMetricId = resolveAliasMetricId(expectedInst, requestedMetricId);
    if (!canonicalMetricId || !isMetricSupported(expectedInst, canonicalMetricId)) {
      const emptyDiag = createDiagnostics(0);
      return deepFreeze({
        schemaVersion: SCHEMA_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        generatedAt,
        scopeId,
        instrumentId: expectedInst,
        queryScope,
        appliedTaskIdFilter,
        requestedMetricId,
        canonicalMetricId: null,
        trendClass: 'insufficient_evidence',
        insufficiencyReasons: ['unsupported_metric'],
        series: null,
        ambiguousCohortKeys: [],
        diagnostics: emptyDiag
      });
    }

    let sourceRecords = [];
    if (Array.isArray(options.records)) {
      sourceRecords = options.records;
    } else {
      const store = getAssessmentStore();
      if (store && typeof store.loadInstrumentAssessmentState === 'function') {
        const state = store.loadInstrumentAssessmentState({
          scopeId,
          user: options.user,
          instrumentId: expectedInst,
          storage: options.storage,
          registry: options.registry
        });
        if (state && Array.isArray(state.attempts)) {
          sourceRecords = state.attempts;
        }
      }
    }

    const snapshot = evaluateLongitudinalSeries(sourceRecords, {
      instrumentId: expectedInst,
      scopeId,
      nowMs,
      taskId: appliedTaskIdFilter,
      requireExplicitDifficulty: options.requireExplicitDifficulty,
      allowMissingAttemptIdFallback: options.allowMissingAttemptIdFallback
    });

    const filterEvidenceClass = (typeof options.evidenceClass === 'string' && options.evidenceClass.trim())
      ? options.evidenceClass.trim().toLowerCase()
      : null;
    const filterRubricId = (typeof options.rubricId === 'string' && options.rubricId.trim())
      ? options.rubricId.trim()
      : null;
    const filterCalibrationCohortId = (typeof options.calibrationCohortId === 'string' && options.calibrationCohortId.trim())
      ? options.calibrationCohortId.trim()
      : null;

    const matching = snapshot.series.filter((s) => {
      if (s.cohort.metricId !== canonicalMetricId) return false;
      if (filterEvidenceClass && s.cohort.evidenceClass !== filterEvidenceClass) return false;
      if (filterRubricId && s.cohort.rubricId !== filterRubricId) return false;
      if (filterCalibrationCohortId && s.cohort.calibrationCohortId !== filterCalibrationCohortId) return false;
      return true;
    });

    if (matching.length === 0) {
      return deepFreeze({
        schemaVersion: SCHEMA_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        generatedAt,
        scopeId,
        instrumentId: expectedInst,
        queryScope,
        appliedTaskIdFilter,
        requestedMetricId,
        canonicalMetricId,
        trendClass: 'insufficient_evidence',
        insufficiencyReasons: ['no_matching_cohort'],
        series: null,
        ambiguousCohortKeys: [],
        diagnostics: snapshot.diagnostics
      });
    }

    if (matching.length > 1) {
      return deepFreeze({
        schemaVersion: SCHEMA_VERSION,
        algorithmVersion: ALGORITHM_VERSION,
        generatedAt,
        scopeId,
        instrumentId: expectedInst,
        queryScope,
        appliedTaskIdFilter,
        requestedMetricId,
        canonicalMetricId,
        trendClass: 'insufficient_evidence',
        insufficiencyReasons: ['ambiguous_multiple_cohorts'],
        series: null,
        ambiguousCohortKeys: matching.map((m) => m.cohortKey),
        diagnostics: snapshot.diagnostics
      });
    }

    const matched = matching[0];
    return deepFreeze({
      schemaVersion: SCHEMA_VERSION,
      algorithmVersion: ALGORITHM_VERSION,
      generatedAt,
      scopeId,
      instrumentId: expectedInst,
      queryScope,
      appliedTaskIdFilter,
      requestedMetricId,
      canonicalMetricId,
      trendClass: matched.trendClass,
      insufficiencyReasons: matched.insufficiencyReasons,
      series: matched,
      ambiguousCohortKeys: [],
      diagnostics: snapshot.diagnostics
    });
  }

  /**
   * Static immutable contract metadata & canonical reason-code registry.
   */
  function getContractMetadata() {
    return deepFreeze({
      schemaVersion: SCHEMA_VERSION,
      algorithmVersion: ALGORITHM_VERSION,
      supportedInstruments: SUPPORTED_INSTRUMENTS.slice(),
      activeTrendClasses: ACTIVE_TREND_CLASSES.slice(),
      deferredTrendClasses: DEFERRED_TREND_CLASSES.slice(),
      defaultThresholds: Object.assign({}, DEFAULT_THRESHOLDS),
      thresholdsStatus: 'owner_approved',
      persistedDerivedCache: false,
      reasonCodes: {
        recordExclusions: RECORD_EXCLUSION_REASONS.slice(),
        metricExclusions: METRIC_EXCLUSION_REASONS.slice(),
        seriesInsufficiency: SERIES_INSUFFICIENCY_REASONS.slice()
      }
    });
  }

  const api = Object.freeze({
    getLongitudinalSnapshot,
    getMetricTrend,
    evaluateLongitudinalSeries,
    getContractMetadata
  });

  QCoach.coach.longitudinalEngine = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
