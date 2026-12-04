/**
 * QCoach Studio — M5.6 Virtual Coach Foundation: Six-Instrument Specialist Registry
 * Proposed workstream: M5.6 Virtual Coach Foundation (no milestone renumbering).
 *
 * Declares six internal instrument capability providers under the single QCoach
 * teacher identity. Specialists are internal domain declarations only — never
 * separate learner-facing personas. Every supported metric maps directly to
 * existing baseline fields in src/core/assessment-contracts.js.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});
  QCoach.coach = QCoach.coach || {};

  const REGISTRY_VERSION = '1.0.0';
  const SUPPORTED_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const ACCEPTED_EVIDENCE_STATUSES = Object.freeze([
    'verified',
    'observed',
    'client_reported',
    'heuristic'
  ]);

  const ACCEPTED_EVIDENCE_CLASSES = Object.freeze([
    'audio_independent',
    'audio_guided',
    'non_audio_task',
    'self_check'
  ]);

  const CONFIDENCE_RANK = Object.freeze({
    unassessable: 0,
    low: 1,
    medium: 2,
    high: 3
  });

  // Physical-technique patterns that microphone-only evidence can NEVER prove
  const PROHIBITED_PHYSICAL_CLAIM_PATTERNS = Object.freeze([
    /\bposture\b/i,
    /\bfinger\s+placement\b/i,
    /\bhand\s+shape\b/i,
    /\bthumb\s+position\b/i,
    /\bpick\s+grip\b/i,
    /\bwrist\s+angle\b/i,
    /\bbellows\s+(technique|pressure|control)\b/i,
    /\bbreath\s+technique\b/i,
    /\bembouchure\b/i,
    /\btongue\s+blocking\b/i,
    /\bstring[- ]muting\s+hand\b/i
  ]);

  // Longitudinal / single-attempt overclaim patterns owned by future M5.8
  const PROHIBITED_LONGITUDINAL_CLAIM_PATTERNS = Object.freeze([
    /\bsustained\s+improvement\b/i,
    /\bplateau(ed|ing)?\b/i,
    /\blong[- ]term\s+retention\b/i,
    /\bmastery\s+(confirmed|achieved|proven)\b/i,
    /\bgrade\s+passed\b/i
  ]);

  const SPECIALISTS = Object.freeze({
    ukulele: Object.freeze({
      instrumentId: 'ukulele',
      displayName: 'Ukulele',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'strum', unitNoun: 'chord shape' }),
      supportedMetrics: Object.freeze({
        chord_accuracy: Object.freeze({
          label: 'chord accuracy',
          sourceFields: Object.freeze(['metrics.chord_accuracy', 'dimensionScores.chord_accuracy', 'metrics.chordAccuracy']),
          unit: 'normalized_ratio'
        }),
        strum_rhythm: Object.freeze({
          label: 'strumming rhythm',
          sourceFields: Object.freeze(['metrics.strum_rhythm', 'dimensionScores.strum_rhythm', 'metrics.rhythmAccuracy']),
          unit: 'normalized_ratio'
        }),
        single_note_pitch: Object.freeze({
          label: 'single-note pitch',
          sourceFields: Object.freeze(['metrics.single_note_pitch', 'dimensionScores.single_note_pitch', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        fluency: Object.freeze({
          label: 'transition continuity',
          sourceFields: Object.freeze(['metrics.fluency', 'dimensionScores.fluency']),
          unit: 'normalized_ratio'
        })
      }),
      unsupportedMetrics: Object.freeze(['posture', 'finger_placement', 'hand_shape', 'wrist_angle', 'polyphonic_voicing_grip']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Microphone-only outputs cannot verify posture, finger placement, hand shape, or strumming wrist angle.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported Ukulele metric has medium or high confidence.'
    }),

    guitar: Object.freeze({
      instrumentId: 'guitar',
      displayName: 'Guitar',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'strum', unitNoun: 'chord voicing' }),
      supportedMetrics: Object.freeze({
        chord_voicing_accuracy: Object.freeze({
          label: 'chord voicing accuracy',
          sourceFields: Object.freeze(['metrics.chord_voicing_accuracy', 'dimensionScores.chord_voicing_accuracy', 'metrics.chordAccuracy']),
          unit: 'normalized_ratio'
        }),
        strum_pick_rhythm: Object.freeze({
          label: 'strumming and picking rhythm',
          sourceFields: Object.freeze(['metrics.strum_pick_rhythm', 'dimensionScores.strum_pick_rhythm', 'metrics.rhythmAccuracy']),
          unit: 'normalized_ratio'
        }),
        melody_single_note: Object.freeze({
          label: 'single-note melody pitch',
          sourceFields: Object.freeze(['metrics.melody_single_note', 'dimensionScores.melody_single_note', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        fluency: Object.freeze({
          label: 'transition fluency',
          sourceFields: Object.freeze(['metrics.fluency', 'dimensionScores.fluency']),
          unit: 'normalized_ratio'
        })
      }),
      unsupportedMetrics: Object.freeze(['posture', 'pick_grip', 'finger_placement', 'hand_shape', 'wrist_angle']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Microphone-only outputs cannot verify pick grip, finger placement, hand shape, wrist angle, or posture.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported Guitar metric has medium or high confidence.'
    }),

    piano: Object.freeze({
      instrumentId: 'piano',
      displayName: 'Piano',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'play', unitNoun: 'key pattern' }),
      supportedMetrics: Object.freeze({
        note_melody_accuracy: Object.freeze({
          label: 'note and melody accuracy',
          sourceFields: Object.freeze(['metrics.note_melody_accuracy', 'dimensionScores.note_melody_accuracy', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        chord_voicing_accuracy: Object.freeze({
          label: 'chord harmony accuracy',
          sourceFields: Object.freeze(['metrics.chord_voicing_accuracy', 'dimensionScores.chord_voicing_accuracy', 'metrics.chordAccuracy']),
          unit: 'normalized_ratio'
        }),
        onset_timing: Object.freeze({
          label: 'onset timing and rhythm',
          sourceFields: Object.freeze(['metrics.onset_timing', 'dimensionScores.onset_timing', 'metrics.timingAccuracy', 'metrics.rhythmAccuracy']),
          unit: 'normalized_ratio'
        }),
        fluency: Object.freeze({
          label: 'phrase continuity',
          sourceFields: Object.freeze(['metrics.fluency', 'dimensionScores.fluency']),
          unit: 'normalized_ratio'
        })
      }),
      unsupportedMetrics: Object.freeze(['posture', 'hand_shape', 'finger_placement', 'pedal_depth', 'wrist_angle']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Audio outputs cannot verify posture, hand shape, wrist alignment, or finger curvature.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported Piano metric has medium or high confidence.'
    }),

    bass: Object.freeze({
      instrumentId: 'bass',
      displayName: 'Bass',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'pluck', unitNoun: 'bassline' }),
      supportedMetrics: Object.freeze({
        low_freq_pitch_accuracy: Object.freeze({
          label: 'low-frequency pitch accuracy',
          sourceFields: Object.freeze(['metrics.low_freq_pitch_accuracy', 'dimensionScores.low_freq_pitch_accuracy', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        root_fifth_octave_pattern: Object.freeze({
          label: 'root-fifth-octave pattern accuracy',
          sourceFields: Object.freeze(['metrics.root_fifth_octave_pattern', 'dimensionScores.root_fifth_octave_pattern']),
          unit: 'normalized_ratio'
        }),
        pluck_onset_timing: Object.freeze({
          label: 'pocket timing',
          sourceFields: Object.freeze(['metrics.pluck_onset_timing', 'dimensionScores.pluck_onset_timing', 'metrics.timingAccuracy', 'metrics.rhythmAccuracy']),
          unit: 'normalized_ratio'
        }),
        note_duration_control: Object.freeze({
          label: 'note duration control',
          sourceFields: Object.freeze(['metrics.note_duration_control', 'dimensionScores.note_duration_control']),
          unit: 'normalized_ratio'
        })
      }),
      // Bass explicitly prohibits polyphonic chord assessment per assessment-contracts.js
      unsupportedMetrics: Object.freeze(['chord_accuracy', 'chord_voicing_accuracy', 'polyphonic_chord', 'posture', 'string_muting_hand', 'finger_placement']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Bass is assessed monophonically; polyphonic chord assessment is never claimed for Bass.',
        'Microphone audio cannot prove string-muting hand placement, finger placement, or posture.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported monophonic Bass metric has medium or high confidence.'
    }),

    harmonica: Object.freeze({
      instrumentId: 'harmonica',
      displayName: 'Harmonica',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'play', unitNoun: 'note phrase' }),
      supportedMetrics: Object.freeze({
        single_note_pitch: Object.freeze({
          label: 'single-note pitch purity',
          sourceFields: Object.freeze(['metrics.single_note_pitch', 'dimensionScores.single_note_pitch', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        melodic_sequence: Object.freeze({
          label: 'note-to-note melody transitions',
          sourceFields: Object.freeze(['metrics.melodic_sequence', 'dimensionScores.melodic_sequence']),
          unit: 'normalized_ratio'
        }),
        rhythm_timing: Object.freeze({
          label: 'rhythm and onset timing',
          sourceFields: Object.freeze(['metrics.rhythm_timing', 'dimensionScores.rhythm_timing', 'metrics.timingAccuracy', 'metrics.rhythmAccuracy']),
          unit: 'normalized_ratio'
        }),
        breath_sustain: Object.freeze({
          label: 'sustained note steadiness',
          sourceFields: Object.freeze(['metrics.breath_sustain', 'dimensionScores.breath_sustain']),
          unit: 'normalized_ratio'
        })
      }),
      unsupportedMetrics: Object.freeze(['breath_technique', 'embouchure', 'tongue_blocking', 'blow_vs_draw_proof', 'posture']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Pitch alone cannot prove exact hole selection, blow vs. draw direction, embouchure, or breath technique.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported Harmonica metric has medium or high confidence.'
    }),

    harmonium: Object.freeze({
      instrumentId: 'harmonium',
      displayName: 'Harmonium',
      version: '1.0.0',
      vocabulary: Object.freeze({ actionVerb: 'play', unitNoun: 'swar or chord phrase' }),
      supportedMetrics: Object.freeze({
        note_melody_accuracy: Object.freeze({
          label: 'melody pitch accuracy',
          sourceFields: Object.freeze(['metrics.note_melody_accuracy', 'dimensionScores.note_melody_accuracy', 'metrics.pitchAccuracy']),
          unit: 'normalized_ratio'
        }),
        chord_harmony_accuracy: Object.freeze({
          label: 'chord and drone harmony',
          sourceFields: Object.freeze(['metrics.chord_harmony_accuracy', 'dimensionScores.chord_harmony_accuracy', 'metrics.chordAccuracy']),
          unit: 'normalized_ratio'
        }),
        rhythm_sustain: Object.freeze({
          label: 'rhythm and reed sustain continuity',
          sourceFields: Object.freeze(['metrics.rhythm_sustain', 'dimensionScores.rhythm_sustain', 'metrics.rhythmAccuracy', 'metrics.timingAccuracy']),
          unit: 'normalized_ratio'
        })
      }),
      unsupportedMetrics: Object.freeze(['bellows_technique', 'bellows_pressure', 'posture', 'finger_placement', 'hand_shape']),
      acceptedEvidenceStatuses: ACCEPTED_EVIDENCE_STATUSES,
      acceptedEvidenceClasses: ACCEPTED_EVIDENCE_CLASSES,
      requiredInputFields: Object.freeze(['instrumentId', 'activityId', 'metricId', 'value', 'status', 'confidence']),
      minConfidence: 'medium',
      activityCompatibility: Object.freeze(['guided_lesson', 'skill_gym', 'song', 'assessment', 'weak_spot_drill']),
      limitations: Object.freeze([
        'Audio outputs cannot verify bellows technique, bellows pressure, finger placement, or posture.'
      ]),
      insufficientEvidenceRule: 'Return insufficient_evidence when no supported Harmonium metric has medium or high confidence.'
    })
  });

  function normalizeInstrumentId(id) {
    if (typeof id !== 'string') return null;
    const norm = id.trim().toLowerCase();
    return SUPPORTED_INSTRUMENTS.includes(norm) ? norm : null;
  }

  function getSpecialist(instrumentId) {
    const norm = normalizeInstrumentId(instrumentId);
    return norm ? SPECIALISTS[norm] : null;
  }

  function listSpecialists() {
    return SUPPORTED_INSTRUMENTS.map((id) => SPECIALISTS[id]);
  }

  function isMetricSupported(instrumentId, metricId) {
    const spec = getSpecialist(instrumentId);
    if (!spec || typeof metricId !== 'string') return false;
    const key = metricId.trim();
    if (!key) return false;
    if (spec.unsupportedMetrics.includes(key)) return false;
    return Object.prototype.hasOwnProperty.call(spec.supportedMetrics, key);
  }

  function getMetricSpec(instrumentId, metricId) {
    if (!isMetricSupported(instrumentId, metricId)) return null;
    return getSpecialist(instrumentId).supportedMetrics[metricId.trim()];
  }

  function isEvidenceUsable(instrumentId, envelope) {
    const spec = getSpecialist(instrumentId);
    if (!spec || !envelope || typeof envelope !== 'object') {
      return { usable: false, reason: 'missing_specialist_or_envelope' };
    }
    if (normalizeInstrumentId(envelope.instrumentId) !== spec.instrumentId) {
      return { usable: false, reason: 'instrument_mismatch' };
    }
    if (!isMetricSupported(spec.instrumentId, envelope.metricId)) {
      return { usable: false, reason: 'unsupported_metric' };
    }
    if (!spec.acceptedEvidenceStatuses.includes(envelope.status)) {
      return { usable: false, reason: 'unassessable_status' };
    }
    if (!spec.acceptedEvidenceClasses.includes(envelope.evidenceClass)) {
      return { usable: false, reason: 'unassessable_evidence_class' };
    }
    const minRank = CONFIDENCE_RANK[spec.minConfidence] || 2;
    const rank = CONFIDENCE_RANK[envelope.confidence] || 0;
    if (rank < minRank) {
      return { usable: false, reason: 'insufficient_confidence' };
    }
    if (typeof envelope.value !== 'number' || !Number.isFinite(envelope.value)) {
      return { usable: false, reason: 'invalid_metric_value' };
    }
    return { usable: true, reason: 'ok' };
  }

  function containsProhibitedPhysicalClaim(text) {
    if (typeof text !== 'string' || !text) return false;
    return PROHIBITED_PHYSICAL_CLAIM_PATTERNS.some((re) => re.test(text));
  }

  function containsProhibitedLongitudinalClaim(text) {
    if (typeof text !== 'string' || !text) return false;
    return PROHIBITED_LONGITUDINAL_CLAIM_PATTERNS.some((re) => re.test(text));
  }

  const specialistRegistry = Object.freeze({
    REGISTRY_VERSION,
    SUPPORTED_INSTRUMENTS,
    ACCEPTED_EVIDENCE_STATUSES,
    ACCEPTED_EVIDENCE_CLASSES,
    CONFIDENCE_RANK,
    PROHIBITED_PHYSICAL_CLAIM_PATTERNS,
    PROHIBITED_LONGITUDINAL_CLAIM_PATTERNS,
    SPECIALISTS,
    normalizeInstrumentId,
    getSpecialist,
    listSpecialists,
    isMetricSupported,
    getMetricSpec,
    isEvidenceUsable,
    containsProhibitedPhysicalClaim,
    containsProhibitedLongitudinalClaim
  });

  QCoach.coach.specialistRegistry = specialistRegistry;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = specialistRegistry;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
