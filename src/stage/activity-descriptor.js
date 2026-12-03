/**
 * QCoach Studio — Activity Descriptor & Validation Contract (M5.5.2)
 * Defines the canonical, validated, immutable activity descriptor shape used to
 * identify, route, render, interrupt, resume, complete, and sequence activities
 * across all four activity families and all six supported instruments.
 *
 * Non-goals:
 * - Does not duplicate syllabus or songbook catalogues.
 * - Does not store large mutable learning state inside descriptors or URLs.
 * - Does not touch auth/theme preference persistence (M5.5.1 R1.1).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const SCHEMA_VERSION = '1.0.0';

  const ACTIVITY_TYPES = Object.freeze([
    'guided-lesson',
    'skill-gym',
    'song-practice',
    'assessment'
  ]);

  const CANONICAL_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const SOURCE_KINDS = Object.freeze([
    'syllabus_lesson',
    'drill_library',
    'songbook_song',
    'assessment_placement',
    'assessment_milestone',
    'assessment_jump_exam'
  ]);

  const SEQUENCE_SOURCES = Object.freeze([
    'guided_path',
    'daily_plan',
    'songbook',
    'skill_gym',
    'assessment',
    'none'
  ]);

  const ACTIVITY_TYPE_LABELS = Object.freeze({
    'guided-lesson': 'Guided Lesson',
    'skill-gym': 'Skill Gym',
    'song-practice': 'Song Practice',
    'assessment': 'Assessment'
  });

  function isNonEmptyString(val) {
    return typeof val === 'string' && val.trim().length > 0;
  }

  function normalizeActivityType(raw) {
    const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return ACTIVITY_TYPES.includes(val) ? val : null;
  }

  function normalizeInstrumentId(raw) {
    const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return CANONICAL_INSTRUMENTS.includes(val) ? val : null;
  }

  function buildActivityId(activityType, instrumentId, sourceRef) {
    const type = normalizeActivityType(activityType);
    const inst = normalizeInstrumentId(instrumentId);
    const ref = isNonEmptyString(sourceRef) ? sourceRef.trim() : '';
    if (!type || !inst || !ref) return null;
    return `${type}:${inst}:${ref}`;
  }

  function buildRendererKey(instrumentId, activityType) {
    const inst = normalizeInstrumentId(instrumentId);
    const type = normalizeActivityType(activityType);
    if (!inst || !type) return null;
    return `${inst}:${type}`;
  }

  function inferDefaultSourceKind(activityType, launchContext) {
    const lc = launchContext || {};
    if (activityType === 'guided-lesson') return 'syllabus_lesson';
    if (activityType === 'skill-gym') return 'drill_library';
    if (activityType === 'song-practice') return 'songbook_song';
    if (activityType === 'assessment') {
      if (lc.assessmentKind === 'placement') return 'assessment_placement';
      if (lc.assessmentKind === 'jump_exam') return 'assessment_jump_exam';
      return 'assessment_milestone';
    }
    return null;
  }

  function sanitizeLaunchContext(raw, activityType) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const playMode = ['chord', 'scale', 'sight_reading', 'assessment'].includes(src.playMode)
      ? src.playMode
      : null;
    return Object.freeze({
      unitNum: Number.isFinite(Number(src.unitNum)) && src.unitNum !== null ? Number(src.unitNum) : null,
      lessonIndex: Number.isFinite(Number(src.lessonIndex)) && src.lessonIndex !== null ? Number(src.lessonIndex) : null,
      drillId: isNonEmptyString(src.drillId) ? src.drillId.trim() : null,
      songId: isNonEmptyString(src.songId) ? src.songId.trim() : null,
      sectionIndex: Number.isFinite(Number(src.sectionIndex)) && src.sectionIndex !== null ? Number(src.sectionIndex) : null,
      assessmentKind: isNonEmptyString(src.assessmentKind) ? src.assessmentKind.trim() : null,
      autoRamp: Boolean(src.autoRamp),
      planId: isNonEmptyString(src.planId) ? src.planId.trim() : null,
      planBlockKey: isNonEmptyString(src.planBlockKey) ? src.planBlockKey.trim() : null,
      expectedCompletionTargetId: isNonEmptyString(src.expectedCompletionTargetId)
        ? src.expectedCompletionTargetId.trim()
        : null,
      suggestedBpm: Number.isFinite(Number(src.suggestedBpm)) && Number(src.suggestedBpm) > 0
        ? Math.round(Number(src.suggestedBpm))
        : null,
      sightReadingMode: isNonEmptyString(src.sightReadingMode) ? src.sightReadingMode.trim() : null,
      playMode: playMode || (activityType === 'assessment' ? 'assessment' : null),
      title: isNonEmptyString(src.title) ? src.title.trim() : ''
    });
  }

  function sanitizeSequenceContext(raw, activityType) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const defaultSource = activityType === 'guided-lesson'
      ? 'guided_path'
      : (activityType === 'song-practice'
        ? 'songbook'
        : (activityType === 'skill-gym' ? 'skill_gym' : 'assessment'));
    const source = SEQUENCE_SOURCES.includes(src.source) ? src.source : defaultSource;
    return Object.freeze({
      source,
      currentIndex: Number.isFinite(Number(src.currentIndex)) && src.currentIndex !== null
        ? Number(src.currentIndex)
        : null,
      planId: isNonEmptyString(src.planId) ? src.planId.trim() : null,
      planBlockKey: isNonEmptyString(src.planBlockKey) ? src.planBlockKey.trim() : null,
      setlistSongIds: Array.isArray(src.setlistSongIds)
        ? Object.freeze(src.setlistSongIds.filter(isNonEmptyString).map((s) => s.trim()))
        : null
    });
  }

  function sanitizeResumeRef(raw, instrumentId) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const scopeKey = isNonEmptyString(src.scopeKey)
      ? src.scopeKey.trim()
      : `stage_resume_v1:${instrumentId || 'unknown'}`;
    return Object.freeze({
      scopeKey,
      storageVersion: 1
    });
  }

  /**
   * Validates an activity descriptor and optionally verifies instrument/source consistency
   * against authoritative syllabus/song sources.
   */
  function validateActivityDescriptor(descriptor, opts) {
    const options = opts || {};
    const errors = [];
    let code = null;

    if (!descriptor || typeof descriptor !== 'object') {
      return { ok: false, code: 'MALFORMED_DESCRIPTOR', errors: ['Descriptor must be a non-null object'] };
    }

    if (descriptor.schemaVersion !== SCHEMA_VERSION) {
      errors.push(`Unsupported or missing schemaVersion (expected "${SCHEMA_VERSION}")`);
      code = code || 'INVALID_SCHEMA_VERSION';
    }

    const type = normalizeActivityType(descriptor.activityType);
    if (!type) {
      errors.push(`Unknown or unsupported activityType "${descriptor.activityType}"`);
      code = code || 'UNKNOWN_ACTIVITY_TYPE';
    }

    const inst = normalizeInstrumentId(descriptor.instrumentId);
    if (!inst) {
      errors.push(`Unknown or unsupported instrumentId "${descriptor.instrumentId}"`);
      code = code || 'UNKNOWN_INSTRUMENT';
    }

    if (!isNonEmptyString(descriptor.sourceRef)) {
      errors.push('Missing or empty stable sourceRef');
      code = code || 'MISSING_SOURCE_REF';
    }

    if (type && inst && isNonEmptyString(descriptor.sourceRef)) {
      const expectedId = buildActivityId(type, inst, descriptor.sourceRef);
      if (descriptor.activityId !== expectedId) {
        errors.push(`activityId "${descriptor.activityId}" does not match canonical "${expectedId}"`);
        code = code || 'ACTIVITY_ID_MISMATCH';
      }
      const expectedRenderer = buildRendererKey(inst, type);
      if (descriptor.rendererKey !== expectedRenderer) {
        errors.push(`rendererKey "${descriptor.rendererKey}" does not match "${expectedRenderer}"`);
        code = code || 'RENDERER_KEY_MISMATCH';
      }
    }

    if (descriptor.sourceKind && !SOURCE_KINDS.includes(descriptor.sourceKind)) {
      errors.push(`Unknown sourceKind "${descriptor.sourceKind}"`);
      code = code || 'UNKNOWN_SOURCE_KIND';
    }

    if (options.expectedInstrumentId) {
      const expectedInst = normalizeInstrumentId(options.expectedInstrumentId);
      if (!expectedInst || (inst && inst !== expectedInst)) {
        errors.push(`Instrument mismatch: descriptor targets "${descriptor.instrumentId}" but active/source instrument is "${options.expectedInstrumentId}"`);
        code = code || 'INSTRUMENT_MISMATCH';
      }
    }

    if (options.sourceInstrumentId) {
      const srcInst = normalizeInstrumentId(options.sourceInstrumentId);
      if (!srcInst || (inst && inst !== srcInst)) {
        errors.push(`Source instrument mismatch: source belongs to "${options.sourceInstrumentId}" but descriptor targets "${descriptor.instrumentId}"`);
        code = code || 'SOURCE_INSTRUMENT_MISMATCH';
      }
    }

    if (type === 'song-practice' && descriptor.launchContext && descriptor.launchContext.songId) {
      if (isNonEmptyString(descriptor.sourceRef) && descriptor.launchContext.songId !== descriptor.sourceRef.trim()) {
        errors.push('song-practice launchContext.songId must match sourceRef');
        code = code || 'SOURCE_MISMATCH';
      }
    }

    if ((type === 'guided-lesson' || type === 'skill-gym') && descriptor.launchContext && descriptor.launchContext.drillId) {
      if (isNonEmptyString(descriptor.sourceRef) && descriptor.launchContext.drillId !== descriptor.sourceRef.trim()) {
        errors.push('drill launchContext.drillId must match sourceRef');
        code = code || 'SOURCE_MISMATCH';
      }
    }

    if (errors.length > 0) {
      return { ok: false, code: code || 'INVALID_DESCRIPTOR', errors };
    }
    return { ok: true, code: null, errors: [] };
  }

  /**
   * Builds and validates a frozen canonical ActivityDescriptor.
   */
  function createActivityDescriptor(input, opts) {
    if (!input || typeof input !== 'object') {
      return {
        ok: false,
        code: 'MALFORMED_DESCRIPTOR',
        errors: ['Input must be a non-null object'],
        descriptor: null
      };
    }

    const type = normalizeActivityType(input.activityType);
    const inst = normalizeInstrumentId(input.instrumentId);
    const sourceRef = isNonEmptyString(input.sourceRef) ? input.sourceRef.trim() : '';

    if (!type) {
      return {
        ok: false,
        code: 'UNKNOWN_ACTIVITY_TYPE',
        errors: [`Unsupported activityType "${input.activityType}"`],
        descriptor: null
      };
    }
    if (!inst) {
      return {
        ok: false,
        code: 'UNKNOWN_INSTRUMENT',
        errors: [`Unsupported instrumentId "${input.instrumentId}"`],
        descriptor: null
      };
    }
    if (!sourceRef) {
      return {
        ok: false,
        code: 'MISSING_SOURCE_REF',
        errors: ['A non-empty stable sourceRef is required'],
        descriptor: null
      };
    }

    const launchContext = sanitizeLaunchContext(
      Object.assign(
        {},
        input.launchContext || {},
        type === 'song-practice' ? { songId: sourceRef } : {},
        (type === 'guided-lesson' || type === 'skill-gym') ? { drillId: sourceRef } : {}
      ),
      type
    );
    const sequenceContext = sanitizeSequenceContext(input.sequenceContext, type);
    const sourceKind = SOURCE_KINDS.includes(input.sourceKind)
      ? input.sourceKind
      : inferDefaultSourceKind(type, launchContext);

    const descriptor = Object.freeze({
      schemaVersion: SCHEMA_VERSION,
      activityId: input.activityId || buildActivityId(type, inst, sourceRef),
      activityType: type,
      instrumentId: inst,
      sourceRef,
      sourceKind,
      rendererKey: input.rendererKey || buildRendererKey(inst, type),
      launchContext,
      sequenceContext,
      resumeRef: sanitizeResumeRef(input.resumeRef, inst)
    });

    const validation = validateActivityDescriptor(descriptor, opts);
    if (!validation.ok) {
      return {
        ok: false,
        code: validation.code,
        errors: validation.errors,
        descriptor: null
      };
    }

    return {
      ok: true,
      code: null,
      errors: [],
      descriptor
    };
  }

  /**
   * Produces a compact, serializable identity reference suitable for local resume storage
   * without duplicating large mutable learning state.
   */
  function toCompactReference(descriptor) {
    const check = validateActivityDescriptor(descriptor);
    if (!check.ok) return null;
    return {
      schemaVersion: descriptor.schemaVersion,
      activityId: descriptor.activityId,
      activityType: descriptor.activityType,
      instrumentId: descriptor.instrumentId,
      sourceRef: descriptor.sourceRef,
      sourceKind: descriptor.sourceKind,
      rendererKey: descriptor.rendererKey,
      launchContext: Object.assign({}, descriptor.launchContext),
      sequenceContext: Object.assign({}, descriptor.sequenceContext)
    };
  }

  const activityDescriptorModule = Object.freeze({
    SCHEMA_VERSION,
    ACTIVITY_TYPES,
    CANONICAL_INSTRUMENTS,
    SOURCE_KINDS,
    SEQUENCE_SOURCES,
    ACTIVITY_TYPE_LABELS,
    buildActivityId,
    buildRendererKey,
    createActivityDescriptor,
    validateActivityDescriptor,
    toCompactReference
  });

  QCoach.activityDescriptor = activityDescriptorModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = activityDescriptorModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
