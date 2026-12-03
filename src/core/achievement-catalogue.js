/**
 * QCoach Studio — M5 Achievement Catalogue, Configuration & Trust Contracts
 *
 * Owner-approved M5 Gamification & Motivation scope (02 December 2026):
 * - HYBRID trust/persistence architecture:
 *     guest_local | client_reported | server_validated_activity | server_verified
 * - Configurable 5 percentage-point initial improvement threshold (2+ baseline, 2+ subsequent)
 * - 3 / 7 / 14 qualifying local-calendar practice-day milestones (consecutive vs total distinguished)
 * - All five Charter outcome families:
 *     1. improvement (Improvement-based rewards)
 *     2. personal_best (Context-specific personal bests)
 *     3. musical_milestone (M3/M4-grounded musical milestones)
 *     4. practice_consistency (Local-calendar practice consistency)
 *     5. abuse_resistant_rules (Validation, deduplication, provenance, trust guardrails)
 * - Equal six-instrument parity grounded in existing assessment contracts and syllabi.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  function getAssessmentContracts() {
    if (QCoach.assessmentContracts) return QCoach.assessmentContracts;
    if (typeof require === 'function') return require('./assessment-contracts.js');
    return null;
  }

  function getConfig() {
    if (QCoach.config) return QCoach.config;
    if (typeof require === 'function') return require('./config.js');
    return null;
  }

  const SUPPORTED_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const M5_CONFIG = Object.freeze({
    engineVersion: 'm5.0.4',
    catalogueVersion: '2026-12-02.v1',
    // Owner-approved initial configurable improvement threshold (5 percentage points)
    improvementThresholdPct: 5,
    improvementMinBaselineObs: 2,
    improvementMinSubsequentObs: 2,
    improvementMaxPrimaryRegressionPct: 0,
    // Owner-approved initial consistency milestones (3, 7, 14 qualifying local calendar days)
    consistencyMilestonesDays: Object.freeze([3, 7, 14]),
    // Anti-abuse & payload bounds
    maxClockSkewFutureMs: 15 * 60 * 1000, // 15 minutes future clock-skew tolerance
    maxEventAgeDays: 30,
    maxEventPayloadBytes: 4096,
    maxEventsPerMinute: 30,
    maxStoredEventsPerInstrument: 300,
    maxOutboxSize: 200,
    maxRetryAttempts: 6,
    baseRetryBackoffMs: 2000,
    maxRetryBackoffMs: 60000
  });

  // =========================================================================
  // NORMATIVE TRUST CLASSES & PROVENANCE LABELS (§5.1)
  // =========================================================================

  const TRUST_CLASSES = Object.freeze({
    GUEST_LOCAL: 'guest_local',
    CLIENT_REPORTED: 'client_reported',
    SERVER_VALIDATED_ACTIVITY: 'server_validated_activity',
    SERVER_VERIFIED: 'server_verified'
  });

  const TRUST_CLASS_LIST = Object.freeze([
    TRUST_CLASSES.GUEST_LOCAL,
    TRUST_CLASSES.CLIENT_REPORTED,
    TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
    TRUST_CLASSES.SERVER_VERIFIED
  ]);

  const TRUST_RANK = Object.freeze({
    guest_local: 1,
    client_reported: 2,
    server_validated_activity: 3,
    server_verified: 4
  });

  /**
   * Concise, non-misleading UI metadata for every trust class.
   * Explicitly distinguishes activity record integrity from verified musical skill.
   */
  const TRUST_DISPLAY = Object.freeze({
    guest_local: Object.freeze({
      code: 'guest_local',
      label: 'On this device',
      icon: '📱',
      description: 'Saved locally in guest mode on this device. Not synced or server-verified.',
      isVerifiedPerformance: false
    }),
    client_reported: Object.freeze({
      code: 'client_reported',
      label: 'Synced (self-reported)',
      icon: '☁️',
      description: 'Synced to your account from browser-reported practice evidence. Performance is not independently server-verified.',
      isVerifiedPerformance: false
    }),
    server_validated_activity: Object.freeze({
      code: 'server_validated_activity',
      label: 'Server-validated activity',
      icon: '✓',
      description: 'Activity record ownership, schema, deduplication and rules were validated by the server. This validates activity integrity, not physical musical performance.',
      isVerifiedPerformance: false
    }),
    server_verified: Object.freeze({
      code: 'server_verified',
      label: 'Server-verified performance',
      icon: '★',
      description: 'Reserved exclusively for an independent trusted server assessment process.',
      isVerifiedPerformance: true
    })
  });

  function isValidTrustClass(trustClass) {
    return typeof trustClass === 'string' && TRUST_CLASS_LIST.includes(trustClass);
  }

  function getTrustRank(trustClass) {
    return Object.prototype.hasOwnProperty.call(TRUST_RANK, trustClass) ? TRUST_RANK[trustClass] : 0;
  }

  function getTrustDisplay(trustClass) {
    return TRUST_DISPLAY[trustClass] || TRUST_DISPLAY.guest_local;
  }

  /**
   * Enforces normative trust-class transition rules (§5.1, §5.2, §5.4, §16.2):
   * - No browser/client or guest-import path may ever produce 'server_verified'.
   * - Guest import may only map 'guest_local' -> 'client_reported' (never 'server_validated_activity' or 'server_verified').
   * - Only an authoritative backend validator may produce 'server_validated_activity'.
   */
  function isAllowedTrustTransition(fromTrust, toTrust, context) {
    const ctx = String(context || 'client');
    if (!isValidTrustClass(toTrust)) return false;
    if (fromTrust && !isValidTrustClass(fromTrust)) return false;

    // Never allow client, guest, or import flows to mint server_verified
    if (toTrust === TRUST_CLASSES.SERVER_VERIFIED) {
      return ctx === 'trusted_assessment_service';
    }

    if (ctx === 'guest_local') {
      return toTrust === TRUST_CLASSES.GUEST_LOCAL;
    }

    if (ctx === 'guest_import') {
      // Guest import preserves guest origin and represents at most client_reported
      return toTrust === TRUST_CLASSES.CLIENT_REPORTED;
    }

    if (ctx === 'client_sync' || ctx === 'client') {
      return toTrust === TRUST_CLASSES.CLIENT_REPORTED || toTrust === TRUST_CLASSES.GUEST_LOCAL;
    }

    if (ctx === 'server_activity_validator') {
      // Server validator can record client_reported (for browser performance scores) or server_validated_activity (for activity/consistency rules)
      return toTrust === TRUST_CLASSES.CLIENT_REPORTED || toTrust === TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY;
    }

    return false;
  }

  // =========================================================================
  // EVENT ALLOWLIST & ANTI-ABUSE EXCLUSION LIST (§8)
  // =========================================================================

  const ALLOWED_QUALIFYING_EVENT_TYPES = Object.freeze([
    'drill_complete',
    'song_complete',
    'assessment_attempt',
    'plan_block_complete',
    'unit_complete',
    'm3_independent_demo',
    'm3_mastery_confirmed',
    'm3_retention_confirmed'
  ]);

  const REJECTED_NON_QUALIFYING_EVENT_TYPES = Object.freeze([
    'app_open',
    'dashboard_view',
    'lesson_open',
    'drill_launch',
    'song_loaded',
    'click',
    'elapsed_time',
    'tab_switch',
    'view_open',
    'page_load'
  ]);

  const OUTCOME_FAMILIES = Object.freeze({
    IMPROVEMENT: 'improvement',
    PERSONAL_BEST: 'personal_best',
    MUSICAL_MILESTONE: 'musical_milestone',
    PRACTICE_CONSISTENCY: 'practice_consistency'
  });

  // =========================================================================
  // VERSIONED DATA-DRIVEN ACHIEVEMENT CATALOGUE (§7)
  // =========================================================================

  const ACHIEVEMENT_DEFINITIONS = Object.freeze([
    // 1. Improvement-based rewards
    Object.freeze({
      id: 'clear_improvement',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.IMPROVEMENT,
      title: 'Clear Improvement',
      scope: 'instrument_context',
      cardinality: 'once_per_context',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        minBaselineObs: M5_CONFIG.improvementMinBaselineObs,
        minSubsequentObs: M5_CONFIG.improvementMinSubsequentObs,
        minGainPct: M5_CONFIG.improvementThresholdPct,
        requireComparableContext: true,
        requireReliableM3Evidence: true
      }),
      explanationTemplate: 'Improved robust score by +{delta} percentage points ({baseline}% to {subsequent}%) across {evidenceCount} comparable reliable runs on {instrumentLabel} ({contextLabel}).'
    }),

    // 2. Context-specific personal bests
    Object.freeze({
      id: 'personal_best_score',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PERSONAL_BEST,
      title: 'New Personal Best (Score)',
      scope: 'instrument_task_rubric_metric',
      cardinality: 'updatable_best',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        requireReliableM3Evidence: true,
        requireComparableContext: true
      }),
      explanationTemplate: 'Reached a new reliable personal best of {value}% on {instrumentLabel} ({taskLabel}, {dimensionLabel}).'
    }),
    Object.freeze({
      id: 'personal_best_tempo',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PERSONAL_BEST,
      title: 'New Personal Best (Tempo)',
      scope: 'instrument_task_rubric_metric',
      cardinality: 'updatable_best',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        requireReliableM3Evidence: true,
        requireTimingMetadata: true
      }),
      explanationTemplate: 'Reached a new clean tempo best of {value} BPM on {instrumentLabel} ({taskLabel}).'
    }),
    Object.freeze({
      id: 'personal_best_song',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PERSONAL_BEST,
      title: 'New Personal Best (Song)',
      scope: 'instrument_song_metric',
      cardinality: 'updatable_best',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        requireComparableSongMetadata: true
      }),
      explanationTemplate: 'Reached a new song personal best of {value}% on {instrumentLabel} ({songTitle}).'
    }),

    // 3. Musical milestones (grounded in M3 read-only & M4 exact completion)
    Object.freeze({
      id: 'first_independent_demo',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Independent Demonstration',
      scope: 'instrument_task',
      cardinality: 'once_per_context',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        source: 'm3_read_only',
        requireQualifyingIndependentDemo: true
      }),
      explanationTemplate: 'Completed a qualifying independent demonstration on {instrumentLabel} ({taskLabel}) with assistance disabled.'
    }),
    Object.freeze({
      id: 'repeated_independent_demo',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Consistent Independent Skill',
      scope: 'instrument_bundle',
      cardinality: 'once_per_context',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        source: 'm3_read_only',
        minDistinctSessions: 2
      }),
      explanationTemplate: 'Demonstrated {taskLabel} independently across {sessionCount} separate practice sessions on {instrumentLabel}.'
    }),
    Object.freeze({
      id: 'mastery_confirmed',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Mastery Confirmed',
      scope: 'instrument_bundle',
      cardinality: 'once_per_context',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        source: 'm3_read_only',
        requiredState: 'mastery_confirmed'
      }),
      explanationTemplate: 'M3 competency evaluation confirmed mastery for {taskLabel} on {instrumentLabel}.'
    }),
    Object.freeze({
      id: 'skill_retained',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Skill Retained',
      scope: 'instrument_bundle',
      cardinality: 'once_per_context',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        source: 'm3_read_only',
        requiredState: 'retention_confirmed'
      }),
      explanationTemplate: 'M3 retention check confirmed long-term recall for {taskLabel} on {instrumentLabel}.'
    }),
    Object.freeze({
      id: 'plan_block_completed',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Plan Block Completed',
      scope: 'instrument_plan_day_block',
      cardinality: 'once_per_day_block',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        source: 'm4_exact_completion_matcher'
      }),
      explanationTemplate: 'Completed personalised practice block "{blockLabel}" on {instrumentLabel} ({localDate}).'
    }),
    Object.freeze({
      id: 'unit_completed',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.MUSICAL_MILESTONE,
      title: 'Unit Completed',
      scope: 'instrument_unit',
      cardinality: 'once_per_unit',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.CLIENT_REPORTED,
      evidenceRequirements: Object.freeze({
        source: 'curriculum_authority'
      }),
      explanationTemplate: 'Passed all guided lessons in Unit {unitNumber} ({unitTitle}) on {instrumentLabel}.'
    }),

    // 4. Practice consistency milestones — Consecutive local calendar days (3 / 7 / 14)
    Object.freeze({
      id: 'streak_3_days',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: '3-Day Practice Streak',
      measureType: 'consecutive_days',
      thresholdDays: 3,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'consecutive_local_days',
        minDays: 3
      }),
      explanationTemplate: 'Completed qualifying practice on 3 consecutive local calendar days.'
    }),
    Object.freeze({
      id: 'streak_7_days',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: '7-Day Practice Streak',
      measureType: 'consecutive_days',
      thresholdDays: 7,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'consecutive_local_days',
        minDays: 7
      }),
      explanationTemplate: 'Completed qualifying practice on 7 consecutive local calendar days.'
    }),
    Object.freeze({
      id: 'streak_14_days',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: '14-Day Practice Streak',
      measureType: 'consecutive_days',
      thresholdDays: 14,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'consecutive_local_days',
        minDays: 14
      }),
      explanationTemplate: 'Completed qualifying practice on 14 consecutive local calendar days.'
    }),

    // 4b. Practice consistency milestones — Total qualifying local calendar days (3 / 7 / 14)
    Object.freeze({
      id: 'total_days_3',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: 'Practised 3 Days',
      measureType: 'total_qualifying_days',
      thresholdDays: 3,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'total_qualifying_local_days',
        minDays: 3
      }),
      explanationTemplate: 'Completed qualifying practice on 3 distinct local calendar days.'
    }),
    Object.freeze({
      id: 'total_days_7',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: 'Practised 7 Days',
      measureType: 'total_qualifying_days',
      thresholdDays: 7,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'total_qualifying_local_days',
        minDays: 7
      }),
      explanationTemplate: 'Completed qualifying practice on 7 distinct local calendar days.'
    }),
    Object.freeze({
      id: 'total_days_14',
      definitionVersion: '1.0.0',
      family: OUTCOME_FAMILIES.PRACTICE_CONSISTENCY,
      title: 'Practised 14 Days',
      measureType: 'total_qualifying_days',
      thresholdDays: 14,
      scope: 'account',
      cardinality: 'once_per_definition',
      maxTrustFromBrowserPerformance: TRUST_CLASSES.SERVER_VALIDATED_ACTIVITY,
      evidenceRequirements: Object.freeze({
        measureType: 'total_qualifying_local_days',
        minDays: 14
      }),
      explanationTemplate: 'Completed qualifying practice on 14 distinct local calendar days.'
    })
  ]);

  const DEFINITIONS_BY_ID = Object.freeze(
    ACHIEVEMENT_DEFINITIONS.reduce((acc, def) => {
      acc[def.id] = def;
      return acc;
    }, {})
  );

  function getDefinition(id) {
    return (typeof id === 'string' && Object.prototype.hasOwnProperty.call(DEFINITIONS_BY_ID, id))
      ? DEFINITIONS_BY_ID[id]
      : null;
  }

  function listDefinitions(filter) {
    const f = filter || {};
    return ACHIEVEMENT_DEFINITIONS.filter((d) => {
      if (f.family && d.family !== f.family) return false;
      if (f.scope && d.scope !== f.scope) return false;
      return true;
    });
  }

  function isValidInstrumentId(instrumentId) {
    if (typeof instrumentId !== 'string') return false;
    const norm = instrumentId.trim().toLowerCase();
    const cfg = getConfig();
    const supported = (cfg && cfg.APP_META && cfg.APP_META.supportedInstruments) || SUPPORTED_INSTRUMENTS;
    return supported.includes(norm);
  }

  /**
   * Resolves instrument-appropriate dimensions, display name, and song-comparability
   * guardrails directly from M3 assessment contracts.
   * Prevents inferring Bass basslines or Harmonica single-note/hole-selection from chord-only songs.
   */
  function getInstrumentAchievementProfile(instrumentId) {
    const norm = String(instrumentId || '').trim().toLowerCase();
    if (!isValidInstrumentId(norm)) return null;
    const contracts = getAssessmentContracts();
    const bp = contracts && typeof contracts.getInstrumentBlueprint === 'function'
      ? contracts.getInstrumentBlueprint(norm)
      : null;
    const rubricsMap = contracts && contracts.TASK_ASSESSMENT_RUBRICS
      ? contracts.TASK_ASSESSMENT_RUBRICS[norm]
      : null;

    const dimensions = bp && Array.isArray(bp.dimensions)
      ? bp.dimensions.map((d) => ({
          id: d.id,
          label: d.label,
          observableViaAudio: Boolean(d.observableViaAudio),
          transferable: Boolean(d.transferable)
        }))
      : [];

    const rubrics = rubricsMap
      ? Object.values(rubricsMap).map((r) => ({
          rubricId: r.rubricId,
          taskType: r.taskType,
          dimensions: Array.isArray(r.dimensions) ? r.dimensions.slice() : []
        }))
      : [];

    const supportsChordChartSongComparison = (
      norm === 'ukulele' || norm === 'guitar' || norm === 'piano' || norm === 'harmonium'
    );

    return Object.freeze({
      instrumentId: norm,
      displayName: (bp && bp.displayName) || norm,
      dimensions: Object.freeze(dimensions),
      rubrics: Object.freeze(rubrics),
      supportsChordChartSongComparison,
      nonClaims: (bp && Array.isArray(bp.nonClaims)) ? bp.nonClaims.slice() : []
    });
  }

  /**
   * Validates the schema and version metadata of an achievement definition.
   */
  function validateAchievementDefinition(def) {
    const errors = [];
    if (!def || typeof def !== 'object') {
      return { valid: false, errors: ['Definition must be an object'] };
    }
    if (typeof def.id !== 'string' || !/^[a-z0-9_]+$/.test(def.id)) {
      errors.push('Invalid definition id');
    }
    if (typeof def.definitionVersion !== 'string' || !/^\d+\.\d+\.\d+$/.test(def.definitionVersion)) {
      errors.push('Invalid semver definitionVersion');
    }
    if (!Object.values(OUTCOME_FAMILIES).includes(def.family)) {
      errors.push('Invalid outcome family');
    }
    if (typeof def.title !== 'string' || !def.title.trim()) {
      errors.push('Missing title');
    }
    if (typeof def.scope !== 'string' || !def.scope.trim()) {
      errors.push('Missing scope');
    }
    if (typeof def.cardinality !== 'string' || !def.cardinality.trim()) {
      errors.push('Missing cardinality');
    }
    if (typeof def.explanationTemplate !== 'string' || !def.explanationTemplate.trim()) {
      errors.push('Missing explanationTemplate');
    }
    if (!def.evidenceRequirements || typeof def.evidenceRequirements !== 'object') {
      errors.push('Missing evidenceRequirements');
    }
    return { valid: errors.length === 0, errors };
  }

  const catalogueModule = Object.freeze({
    SUPPORTED_INSTRUMENTS,
    M5_CONFIG,
    TRUST_CLASSES,
    TRUST_CLASS_LIST,
    TRUST_RANK,
    TRUST_DISPLAY,
    ALLOWED_QUALIFYING_EVENT_TYPES,
    REJECTED_NON_QUALIFYING_EVENT_TYPES,
    OUTCOME_FAMILIES,
    ACHIEVEMENT_DEFINITIONS,
    DEFINITIONS_BY_ID,
    isValidTrustClass,
    getTrustRank,
    getTrustDisplay,
    isAllowedTrustTransition,
    isValidInstrumentId,
    getDefinition,
    listDefinitions,
    getInstrumentAchievementProfile,
    validateAchievementDefinition
  });

  QCoach.achievementCatalogue = catalogueModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = catalogueModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
