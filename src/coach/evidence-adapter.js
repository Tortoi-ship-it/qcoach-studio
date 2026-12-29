/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Read-Only Musical Evidence Adapter
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Normalizes existing assessment/practice/activity/history records into immutable
 * Coach-only evidence envelopes (schemaVersion: 1).
 * - Strictly read-only: never writes to assessment stores, scorecards, or cloud sync.
 * - Never upgrades provenance (client_reported remains client_reported; server_verified
 *   maps to verified ONLY when explicitly authoritative).
 * - Never retains raw audio buffers/samples.
 * - Downgrades malformed, stale, mismatched, or unsupported records to unassessable.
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
  const DEFAULT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days freshness default

  const ALLOWED_MODULES = Object.freeze(['assessment', 'practice', 'activity', 'history']);
  const ALLOWED_EVIDENCE_CLASSES = Object.freeze([
    'audio_independent',
    'audio_guided',
    'non_audio_task',
    'self_check',
    'unassessable'
  ]);
  const ALLOWED_STATUSES = Object.freeze([
    'verified',
    'observed',
    'client_reported',
    'heuristic',
    'unassessable'
  ]);
  const ALLOWED_CONFIDENCES = Object.freeze(['high', 'medium', 'low', 'unassessable']);

  // Generic metric aliases mapped conservatively to instrument-specific baseline dimensions
  const GENERIC_TO_INSTRUMENT_METRIC = Object.freeze({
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
      // Note: chordAccuracy is intentionally NOT mapped for Bass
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

  function mapProvenanceStatus(rawRecord) {
    if (!rawRecord || typeof rawRecord !== 'object') return 'unassessable';
    const rawVer = typeof rawRecord.verification_status === 'string'
      ? rawRecord.verification_status.trim().toLowerCase()
      : (typeof rawRecord.trustLevel === 'string' ? rawRecord.trustLevel.trim().toLowerCase() : '');
    const rawStatus = typeof rawRecord.status === 'string' ? rawRecord.status.trim().toLowerCase() : '';

    // Verified ONLY when explicitly authoritative server_verified
    if (rawVer === 'server_verified' || (rawStatus === 'verified' && rawRecord.authoritativeServerVerified === true)) {
      return 'verified';
    }
    if (rawVer === 'client_reported' || rawStatus === 'client_reported') {
      return 'client_reported';
    }
    if (rawStatus === 'observed') return 'observed';
    if (rawStatus === 'heuristic') return 'heuristic';
    if (rawStatus === 'unassessable') return 'unassessable';
    // Never upgrade unknown or bare 'verified' without authoritative flag
    if (rawStatus === 'verified') return 'client_reported';
    return 'client_reported';
  }

  function normalizeEvidenceClass(raw) {
    if (typeof raw !== 'string') return 'unassessable';
    const norm = raw.trim().toLowerCase();
    return ALLOWED_EVIDENCE_CLASSES.includes(norm) ? norm : 'unassessable';
  }

  function normalizeConfidence(raw) {
    if (typeof raw !== 'string') return 'unassessable';
    const norm = raw.trim().toLowerCase();
    return ALLOWED_CONFIDENCES.includes(norm) ? norm : 'unassessable';
  }

  function normalizeMetricRatio(rawVal) {
    if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) return null;
    if (rawVal >= 0 && rawVal <= 1) return Math.round(rawVal * 1000) / 1000;
    if (rawVal > 1 && rawVal <= 100) return Math.round((rawVal / 100) * 1000) / 1000;
    return null;
  }

  function parseIsoTimestamp(raw) {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return null;
    return new Date(ms).toISOString();
  }

  function makeStableEvidenceId(parts) {
    const joined = parts.map((p) => String(p == null ? '' : p).replace(/[^a-zA-Z0-9._:-]/g, '_')).join(':');
    return `ev_${joined}`;
  }

  /**
   * Normalizes a single metric observation into an immutable Coach evidence envelope.
   */
  function buildEvidenceEnvelope(input, opts) {
    const options = opts || {};
    const reg = getRegistry();
    const expectedInst = options.expectedInstrumentId && reg
      ? reg.normalizeInstrumentId(options.expectedInstrumentId)
      : null;
    const nowMs = typeof options.nowMs === 'number' ? options.nowMs : Date.now();
    const maxAgeMs = typeof options.maxAgeMs === 'number' ? options.maxAgeMs : DEFAULT_MAX_AGE_MS;

    const raw = (input && typeof input === 'object') ? input : {};
    const instId = reg ? reg.normalizeInstrumentId(raw.instrumentId) : null;
    const activityId = typeof raw.activityId === 'string' && raw.activityId.trim() ? raw.activityId.trim() : '';
    const rawMetricId = typeof raw.metricId === 'string' ? raw.metricId.trim() : '';
    const mappedMetricId = (instId && GENERIC_TO_INSTRUMENT_METRIC[instId] && GENERIC_TO_INSTRUMENT_METRIC[instId][rawMetricId])
      ? GENERIC_TO_INSTRUMENT_METRIC[instId][rawMetricId]
      : rawMetricId;

    const sourceModule = ALLOWED_MODULES.includes(raw.sourceModule) ? raw.sourceModule : 'practice';
    const recordId = (typeof raw.recordId === 'string' && raw.recordId.trim()) ? raw.recordId.trim() : null;
    const capturedAt = parseIsoTimestamp(raw.capturedAt || raw.completedAt || raw.timestamp);

    let value = normalizeMetricRatio(raw.value);
    let evidenceClass = normalizeEvidenceClass(raw.evidenceClass);
    let status = mapProvenanceStatus(raw);
    let confidence = normalizeConfidence(raw.confidence);
    const limitations = Array.isArray(raw.limitations)
      ? raw.limitations.filter((x) => typeof x === 'string' && x.trim()).map((x) => x.trim())
      : [];

    if (status === 'client_reported') {
      limitations.push('client-reported result; not server verified');
    }

    // Instrument mismatch check
    if (!instId || (expectedInst && instId !== expectedInst)) {
      status = 'unassessable';
      confidence = 'unassessable';
      evidenceClass = 'unassessable';
      value = null;
      limitations.push('instrument mismatch or unsupported instrument');
    }

    // Metric support check via specialist registry
    if (status !== 'unassessable' && reg && !reg.isMetricSupported(instId, mappedMetricId)) {
      status = 'unassessable';
      confidence = 'unassessable';
      evidenceClass = 'unassessable';
      value = null;
      limitations.push(`unsupported metric for ${instId}: ${rawMetricId || 'unknown'}`);
    }

    // Malformed value check
    if (status !== 'unassessable' && value === null) {
      status = 'unassessable';
      confidence = 'unassessable';
      limitations.push('missing or malformed numeric metric value');
    }

    // Stale evidence check
    if (status !== 'unassessable' && capturedAt) {
      const ageMs = nowMs - Date.parse(capturedAt);
      if (ageMs > maxAgeMs) {
        status = 'unassessable';
        confidence = 'unassessable';
        limitations.push('stale evidence beyond freshness window');
      }
    }

    // Unassessable evidenceClass downgrades status/confidence
    if (evidenceClass === 'unassessable') {
      status = 'unassessable';
      confidence = 'unassessable';
    }

    const dedupLimitations = Object.freeze(Array.from(new Set(limitations)));
    const evidenceId = (typeof raw.evidenceId === 'string' && raw.evidenceId.trim())
      ? raw.evidenceId.trim()
      : makeStableEvidenceId([instId || 'unknown', activityId || 'none', mappedMetricId || 'unknown', recordId || '0']);

    return Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      evidenceId,
      source: Object.freeze({ module: sourceModule, recordId }),
      instrumentId: instId || 'unknown',
      activityId: activityId || '',
      metricId: mappedMetricId || '',
      value,
      unit: value !== null ? 'normalized_ratio' : null,
      evidenceClass,
      status,
      confidence,
      capturedAt,
      limitations: dedupLimitations
    });
  }

  /**
   * Extracts and normalizes all metrics from an existing assessment scorecard or
   * practice completion payload without mutating the source object or retaining audio.
   */
  function normalizeFromRecord(rawRecord, opts) {
    const options = opts || {};
    if (!rawRecord || typeof rawRecord !== 'object') return Object.freeze([]);

    const sourceModule = ALLOWED_MODULES.includes(options.sourceModule)
      ? options.sourceModule
      : (rawRecord.sourceModule || (rawRecord.rubricId || rawRecord.dimensionScores ? 'assessment' : 'practice'));
    const recordId = rawRecord.recordId || rawRecord.attemptId || rawRecord.id || null;
    const instrumentId = rawRecord.instrumentId || options.expectedInstrumentId || null;
    const activityId = rawRecord.activityId || rawRecord.drillId || rawRecord.songId || options.activityId || '';
    const capturedAt = rawRecord.capturedAt || rawRecord.completedAt || rawRecord.timestamp || null;
    const baseEvidenceClass = rawRecord.evidenceClass || 'audio_guided';
    const baseConfidence = rawRecord.confidence || 'unassessable';
    const baseLimitations = Array.isArray(rawRecord.limitations) ? rawRecord.limitations.slice() : [];

    // Collect metric entries from metrics or dimensionScores (never raw audio)
    const metricBags = [];
    if (rawRecord.dimensionScores && typeof rawRecord.dimensionScores === 'object') {
      metricBags.push(rawRecord.dimensionScores);
    }
    if (rawRecord.metrics && typeof rawRecord.metrics === 'object') {
      metricBags.push(rawRecord.metrics);
    }

    const seenKeys = new Set();
    const envelopes = [];

    for (const bag of metricBags) {
      for (const k of Object.keys(bag)) {
        // Explicitly skip any raw audio or non-metric metadata keys
        if (/audio|pcm|sample|buffer|wav|blob|stream/i.test(k)) continue;
        if (seenKeys.has(k)) continue;
        seenKeys.add(k);
        const val = bag[k];
        if (typeof val !== 'number' && !(val && typeof val === 'object' && typeof val.score === 'number')) continue;
        const numVal = typeof val === 'number' ? val : val.score;
        envelopes.push(buildEvidenceEnvelope({
          sourceModule,
          recordId,
          instrumentId,
          activityId,
          metricId: k,
          value: numVal,
          evidenceClass: baseEvidenceClass,
          status: rawRecord.status,
          verification_status: rawRecord.verification_status,
          trustLevel: rawRecord.trustLevel,
          authoritativeServerVerified: rawRecord.authoritativeServerVerified,
          confidence: (val && typeof val === 'object' && val.confidence) ? val.confidence : baseConfidence,
          capturedAt,
          limitations: baseLimitations
        }, options));
      }
    }

    return Object.freeze(envelopes);
  }

  /**
   * Normalizes a mixed array of pre-built envelopes or raw assessment/practice records.
   */
  function normalizeEvidenceList(items, opts) {
    if (!Array.isArray(items) || items.length === 0) return Object.freeze([]);
    const out = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (item.schemaVersion === SCHEMA_VERSION && typeof item.metricId === 'string') {
        out.push(buildEvidenceEnvelope(item, opts));
      } else if (item.metricId && !item.metrics && !item.dimensionScores) {
        out.push(buildEvidenceEnvelope(item, opts));
      } else {
        const extracted = normalizeFromRecord(item, opts);
        for (const ev of extracted) out.push(ev);
      }
    }
    return Object.freeze(out);
  }


  const CONF_RANK = Object.freeze({ unassessable: 0, low: 1, medium: 2, high: 3 });

  function mapConfidenceToCoachCertainty(confidenceBand) {
    const c = normalizeConfidence(confidenceBand);
    if (c === 'high') return 'strong';
    if (c === 'medium') return 'moderate';
    if (c === 'low') return 'cautious';
    return 'withheld';
  }

  function getAssessmentContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') {
      try { return require('../core/assessment-contracts.js'); } catch (_) {}
    }
    return null;
  }

  /**
   * QCOACH-CORE-001: Single canonical read-only Coach Context Adapter.
   * Exposes only validated persisted evidence + orthogonal unit/drill context.
   * Never infers proficiency from navigation/access states (current, accessible_unverified,
   * default_onboarding, legacy_access, placement_access, child_drill_exception, partially_accessible).
   */
  function buildCoachContext(params) {
    const p = params || {};
    const contracts = getAssessmentContracts();
    const attempt = (p.attempt && typeof p.attempt === 'object') ? p.attempt : null;
    const unitState = (p.unitState && typeof p.unitState === 'object') ? p.unitState : null;
    const drillState = (p.drillState && typeof p.drillState === 'object') ? p.drillState : null;
    const placement = (p.placement && typeof p.placement === 'object') ? p.placement : null;

    const confidenceBand = attempt ? normalizeConfidence(attempt.confidence) : 'unassessable';
    const evidenceVersionStatus = (attempt && contracts && typeof contracts.classifyEvidenceVersion === 'function')
      ? contracts.classifyEvidenceVersion(attempt, { instrumentId: p.instrumentId, retiredRubricVersions: p.retiredRubricVersions })
      : 'legacy_unversioned';

    const unitAccessEligible = unitState ? Boolean(unitState.unitAccessEligible) : false;
    const unitPartialAccess = unitState ? Boolean(unitState.unitPartialAccess) : false;
    const unitAccessSource = unitState && typeof unitState.unitAccessSource === 'string' ? unitState.unitAccessSource : 'none';
    const unitProgressionStatus = unitState && typeof unitState.unitProgressionStatus === 'string' ? unitState.unitProgressionStatus : 'locked';

    const drillAccessEligible = drillState ? Boolean(drillState.drillAccessEligible) : false;
    const drillAccessSource = drillState && typeof drillState.drillAccessSource === 'string' ? drillState.drillAccessSource : 'locked';
    const bonusPrereqScope = (drillState && drillState.bonusPrereqScope) || null;

    // Non-inference guard: evaluative proficiency claims require current_versioned + rank >= medium
    const isCurrentVersioned = evidenceVersionStatus === 'current_versioned';
    const meetsConf = CONF_RANK[confidenceBand] >= CONF_RANK.medium;
    const coachCertainty = isCurrentVersioned
      ? mapConfidenceToCoachCertainty(confidenceBand)
      : 'withheld';

    const _r9Contracts = getAssessmentContracts();
    const _r9Qual = (_r9Contracts && typeof _r9Contracts.deriveTrustedAttemptQualification === 'function' && attempt)
      ? _r9Contracts.deriveTrustedAttemptQualification(attempt, { expectedInstrumentId: p.instrumentId || (attempt && attempt.instrumentId) })
      : { qualifies: false, competencyRejected: true, reason: 'qualification_authority_unavailable' };
    const canClaimVerifiedProficiency = Boolean(
      isCurrentVersioned &&
      meetsConf &&
      attempt &&
      attempt.evidenceClass === 'audio_independent' &&
      _r9Qual && _r9Qual.qualifies === true
    );
    const canClaimUnitVerified = Boolean(unitProgressionStatus === 'verified');

    const placementContext = (placement && placement.placementStatus && placement.placementStatus !== 'not_started')
      ? Object.freeze({
          startingGrade: Number(placement.startingGrade) || 1,
          startingLevel: String(placement.startingLevel || 'Novice'),
          placementStatus: String(placement.placementStatus),
          isIndependentMastery: false
        })
      : null;

    const rawGaps = Array.isArray(p.openCompetencyGaps) ? p.openCompetencyGaps.slice(0, 3) : [];
    const limitations = Array.isArray(p.limitations) ? p.limitations.slice() : [];
    if (!isCurrentVersioned) {
      limitations.push(`evidence_version_status:${evidenceVersionStatus}`);
    }

    return Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      instrumentId: p.instrumentId || (attempt && attempt.instrumentId) || 'unknown',
      activityId: p.activityId || (attempt && attempt.taskId) || '',
      confidenceBand,
      coachCertainty,
      evidenceVersionStatus,
      unitAccessEligible,
      unitPartialAccess,
      unitAccessSource,
      unitProgressionStatus,
      drillAccessEligible,
      drillAccessSource,
      bonusPrereqScope,
      placementContext,
      openCompetencyGaps: Object.freeze(rawGaps),
      longitudinalTrend: p.longitudinalTrend || null,
      canClaimVerifiedProficiency,
      canClaimUnitVerified,
      limitations: Object.freeze(Array.from(new Set(limitations)))
    });
  }

  const evidenceAdapter = Object.freeze({
    SCHEMA_VERSION,
    DEFAULT_MAX_AGE_MS,
    ALLOWED_MODULES,
    ALLOWED_EVIDENCE_CLASSES,
    ALLOWED_STATUSES,
    ALLOWED_CONFIDENCES,
    mapProvenanceStatus,
    buildEvidenceEnvelope,
    normalizeFromRecord,
    normalizeEvidenceList,
    CONF_RANK,
    normalizeConfidence,
    mapConfidenceToCoachCertainty,
    buildCoachContext
  });

  QCoach.coach.evidenceAdapter = evidenceAdapter;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = evidenceAdapter;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
