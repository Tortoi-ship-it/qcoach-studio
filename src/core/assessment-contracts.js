/**
 * QCoach Studio — M3.2.1.2 Music Assessment & Competency Contracts
 *
 * Updates in M3.2.1:
 * - WP B (A15–A20): Explicit `VERIFIED_SEQUENCE_TARGETS` for authoritative syllabus scale
 *   drills (`melody_sequence` with ordered notes + octaves); drills without a verified
 *   sequence set `sequenceMetadataAvailable: false` and stay formative (never single-tonic).
 * - WP C (A21–A26): Multi-chord drills set `taskType: 'chord_progression'` with ordered
 *   `expectedProgression` preserving repetitions; one-chord drills stay single-chord; Bass
 *   is never treated as polyphonic chord progression.
 * - WP A (A02): Exports machine-readable `REAL_PROHIBITED_CONTROL_INVENTORY` and
 *   `REAL_PERMITTED_CONTROL_INVENTORY` matching actual `index.html` DOM IDs.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const ASSESSMENT_SCHEMA_VERSION = 1;
  const ASSESSMENT_ENGINE_VERSION = 'm3.2.1-1.2.1';

  const SUPPORTED_INSTRUMENTS = Object.freeze([
    'ukulele',
    'guitar',
    'piano',
    'bass',
    'harmonica',
    'harmonium'
  ]);

  const QCOACH_LEVELS = Object.freeze([
    Object.freeze({ grade: 1, label: 'Novice',            fullLabel: 'Grade 1 · Novice',            unit: 1 }),
    Object.freeze({ grade: 2, label: 'Apprentice',        fullLabel: 'Grade 2 · Apprentice',        unit: 2 }),
    Object.freeze({ grade: 3, label: 'Rhythm Player',     fullLabel: 'Grade 3 · Rhythm Player',     unit: 3 }),
    Object.freeze({ grade: 4, label: 'Groove Specialist', fullLabel: 'Grade 4 · Groove Specialist', unit: 4 }),
    Object.freeze({ grade: 5, label: 'Band Player',       fullLabel: 'Grade 5 · Band Player',       unit: 5 }),
    Object.freeze({ grade: 6, label: 'Worship Leader',    fullLabel: 'Grade 6 · Worship Leader',    unit: 6 }),
    Object.freeze({ grade: 7, label: 'Worship Arranger',  fullLabel: 'Grade 7 · Worship Arranger',  unit: 7 }),
    Object.freeze({ grade: 8, label: 'Maestro',           fullLabel: 'Grade 8 · Maestro',           unit: 8 })
  ]);

  const QCOACH_LEVEL_LABELS = Object.freeze(QCOACH_LEVELS.map((l) => l.label));

  const CONFIDENCE_STATES = Object.freeze({
    HIGH: 'high',
    MEDIUM: 'medium',
    LOW: 'low',
    UNASSESSABLE: 'unassessable'
  });

  // QCOACH-CORE-001 (CORE-P0-01): Canonical ordinal confidence rank map & fail-closed helpers
  const CONF_RANK = Object.freeze({
    unassessable: 0,
    low: 1,
    medium: 2,
    high: 3
  });

  function normalizeConfidence(raw) {
    if (typeof raw !== 'string') return CONFIDENCE_STATES.UNASSESSABLE;
    const norm = raw.trim().toLowerCase();
    return Object.prototype.hasOwnProperty.call(CONF_RANK, norm) ? norm : CONFIDENCE_STATES.UNASSESSABLE;
  }

  function meetsConfidenceThreshold(rawConfidence, requiredConfidence) {
    const actual = normalizeConfidence(rawConfidence);
    const required = normalizeConfidence(requiredConfidence);
    if (required === CONFIDENCE_STATES.UNASSESSABLE) return false;
    return CONF_RANK[actual] >= CONF_RANK[required];
  }

  // QCOACH-CORE-001 (CORE-P0-02): Canonical rubric version authority & read-time classification
  const ACTIVE_RUBRIC_VERSION = 'v1';
  const RETIRED_RUBRIC_VERSIONS = Object.freeze({});

  const EVIDENCE_VERSION_STATUSES = Object.freeze({
    CURRENT_VERSIONED: 'current_versioned',
    RETIRED_VERSIONED: 'retired_versioned',
    LEGACY_UNVERSIONED: 'legacy_unversioned',
    UNKNOWN_RUBRIC_VERSION: 'unknown_rubric_version'
  });

  // QCOACH-CORE-001 (CORE-P0-04B..04D): Canonical orthogonal access/progression enums
  const UNIT_ACCESS_SOURCES = Object.freeze({
    VERIFIED_PROGRESSION: 'verified_progression',
    LEGACY_ACCESS: 'legacy_access',
    PLACEMENT_ACCESS: 'placement_access',
    DEFAULT_ONBOARDING: 'default_onboarding',
    CHILD_DRILL_EXCEPTION: 'child_drill_exception',
    NONE: 'none'
  });

  const UNIT_PROGRESSION_STATUSES = Object.freeze({
    VERIFIED: 'verified',
    CURRENT: 'current',
    ACCESSIBLE_UNVERIFIED: 'accessible_unverified',
    PARTIALLY_ACCESSIBLE: 'partially_accessible',
    LOCKED: 'locked'
  });

  const DRILL_ACCESS_SOURCES = Object.freeze({
    UNIT_FLOOR: 'unit_floor',
    LEGACY_DRILL_CONTINUITY: 'legacy_drill_continuity',
    LINEAR_PREREQ: 'linear_prereq',
    BONUS_PREREQ: 'bonus_prereq',
    LOCKED: 'locked'
  });

  const COACH_CERTAINTY_LEVELS = Object.freeze({
    STRONG: 'strong',
    MODERATE: 'moderate',
    CAUTIOUS: 'cautious',
    WITHHELD: 'withheld'
  });

  const EVIDENCE_CLASSES = Object.freeze({
    AUDIO_INDEPENDENT: 'audio_independent',
    AUDIO_GUIDED: 'audio_guided',
    NON_AUDIO_TASK: 'non_audio_task',
    SELF_CHECK: 'self_check',
    UNASSESSABLE: 'unassessable'
  });

  const COMPETENCY_STATES = Object.freeze({
    NOT_STARTED: 'not_started',
    PROVISIONAL_PLACEMENT: 'provisional_placement',
    PRACTISED: 'practised',
    INDEPENDENTLY_DEMONSTRATED: 'independently_demonstrated',
    MASTERY_CONFIRMED: 'mastery_confirmed',
    RETENTION_PENDING: 'retention_pending',
    RETENTION_CONFIRMED: 'retention_confirmed',
    NEEDS_REVIEW: 'needs_review',
    UNASSESSABLE: 'unassessable'
  });

  const PLACEMENT_STATUSES = Object.freeze({
    NOT_STARTED: 'not_started',
    PROVISIONAL: 'provisional',
    SUPPORTED: 'supported',
    NEEDS_RECALIBRATION: 'needs_recalibration'
  });

  const PLACEMENT_ROUTES = Object.freeze({
    BEGINNER_DIRECT: 'beginner_direct',
    EXPERIENCED_ACCELERATED: 'experienced_accelerated',
    UNSURE_ADAPTIVE: 'unsure_adaptive',
    RECALIBRATION: 'recalibration'
  });

  const PROHIBITED_INDEPENDENT_ASSISTANCE = Object.freeze([
    'hints',
    'displayedSolutions',
    'liveCorrectnessFeedback',
    'slowedPlayback',
    'backingAccompaniment',
    'waitMode',
    'autoSlowdown'
  ]);

  // WP A (A02): Authoritative machine-readable inventory of ACTUAL `index.html` DOM assistance controls
  const REAL_PROHIBITED_CONTROL_INVENTORY = Object.freeze([
    Object.freeze({ id: 'btnToggleWaitMode',            aidFlag: 'waitMode',             stateKey: 'waitModeEnabled',          category: 'Wait Mode' }),
    Object.freeze({ id: 'btnWaitModeSkip',              aidFlag: 'waitMode',             stateKey: 'waitModeEnabled',          category: 'Wait Mode Skip' }),
    Object.freeze({ id: 'btnDrillWeakSpotsWait',        aidFlag: 'waitMode',             stateKey: 'waitModeEnabled',          category: 'Weak-Spot Wait Mode' }),
    Object.freeze({ id: 'btnToggleAutoSlowdownSetting', aidFlag: 'autoSlowdown',         stateKey: 'autoSlowdownEnabled',      category: 'Auto-Slowdown Setting' }),
    Object.freeze({ id: 'btnCoachDiagSlowdown',         aidFlag: 'slowedPlayback',       stateKey: 'autoSlowdownEnabled',      category: 'Coach Slowdown' }),
    Object.freeze({ id: 'btnBpmMinus',                  aidFlag: 'slowedPlayback',       stateKey: null,                       category: 'Tempo Reduction Mid-Attempt' }),
    Object.freeze({ id: 'btnToggleStageYouTube',        aidFlag: 'backingAccompaniment', stateKey: 'ytSyncEnabled',            category: 'YouTube Stage Sync' }),
    Object.freeze({ id: 'btnStageVoiceCoach',           aidFlag: 'hints',                stateKey: 'ttsEnabled',               category: 'Voice Coach TTS' }),
    Object.freeze({ id: 'btnStageTtsLyrics',            aidFlag: 'hints',                stateKey: 'ttsSingLyricsEnabled',     category: 'TTS Sung Lyrics' }),
    Object.freeze({ id: 'btnToggleNextDiagram',         aidFlag: 'displayedSolutions',   stateKey: 'showNextFretboardDiagram', category: 'Next Fretboard/Diagram Reveal' }),
    Object.freeze({ id: 'btnToggleChordChangeCue',      aidFlag: 'hints',                stateKey: 'chordChangeCueEnabled',    category: 'Chord-Change Audio Cue' }),
    Object.freeze({ id: 'btnAuditionNowChord',          aidFlag: 'displayedSolutions',   stateKey: null,                       category: 'Audition Current Chord Solution' }),
    Object.freeze({ id: 'btnAuditionNextChord',         aidFlag: 'displayedSolutions',   stateKey: null,                       category: 'Audition Next Chord Solution' }),
    Object.freeze({ id: 'btnMuteMusic',                 aidFlag: 'backingAccompaniment', stateKey: 'musicMuted',               category: 'Backing Music Track' }),
    Object.freeze({ id: 'btnMuteVocal',                 aidFlag: 'backingAccompaniment', stateKey: 'vocalMuted',               category: 'Backing Vocal Track' })
  ]);

  const REAL_PERMITTED_CONTROL_INVENTORY = Object.freeze([
    Object.freeze({ id: 'btnMuteBeat', stateKey: 'beatMuted', category: 'Metronome / Pulse (Permitted — does not reveal correctness or supply answer)' })
  ]);

  const TRANSFERABLE_CONCEPTS = Object.freeze([
    'pulse_and_meter',
    'rhythm_reading',
    'chord_harmony_basics',
    'diatonic_keys_and_intervals',
    'song_form_and_chart_reading'
  ]);

  const INSTRUMENT_COMPETENCY_BLUEPRINTS = Object.freeze({
    ukulele: Object.freeze({
      instrumentId: 'ukulele',
      displayName: 'Concert Ukulele',
      pitchRangeHz: Object.freeze({ minHz: 145, maxHz: 720 }),
      primarySignalModes: Object.freeze(['chord_chroma', 'monophonic_pitch', 'rhythm_onset']),
      dimensions: Object.freeze([
        Object.freeze({ id: 'chord_accuracy', label: 'Chord Recognition & Changes', observableViaAudio: true, transferable: false, weight: 0.28, description: 'Clean harmonic match on open, minor, 7th, and movable chord transitions.' }),
        Object.freeze({ id: 'strum_rhythm', label: 'Strumming Pattern & Beat Alignment', observableViaAudio: true, transferable: false, weight: 0.24, description: 'Steady strum onsets aligned to the pulse across quarter, 8th, and island patterns.' }),
        Object.freeze({ id: 'single_note_pitch', label: 'Single-Note & Melody Pitch', observableViaAudio: true, transferable: false, weight: 0.16, description: 'Accurate pitch tracking for scale runs and picking melodies (High-G or Low-G).' }),
        Object.freeze({ id: 'fluency', label: 'Continuity & Transition Fluency', observableViaAudio: true, transferable: false, weight: 0.16, description: 'Sustained playing across bars without repeated stops.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Musical Understanding & Theory', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Chord families, keys, meter, and song structure (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Microphone audio cannot verify left-hand finger placement or barre pressure.',
        'Microphone audio cannot verify palm muting, chucking hand motion, or posture.'
      ])
    }),
    guitar: Object.freeze({
      instrumentId: 'guitar',
      displayName: 'Acoustic Guitar',
      pitchRangeHz: Object.freeze({ minHz: 70, maxHz: 1100 }),
      primarySignalModes: Object.freeze(['chord_chroma', 'monophonic_pitch', 'rhythm_onset']),
      supportsCapoAndVoicings: true,
      dimensions: Object.freeze([
        Object.freeze({ id: 'chord_voicing_accuracy', label: 'Chord Voicings & Transitions', observableViaAudio: true, transferable: false, weight: 0.26, description: 'Pitch-class chord accuracy accounting for capo offset and alternate voicings.' }),
        Object.freeze({ id: 'strum_pick_rhythm', label: 'Strumming & Picking Rhythm', observableViaAudio: true, transferable: false, weight: 0.24, description: 'Beat alignment across strumming grooves and arpeggiated picking patterns.' }),
        Object.freeze({ id: 'melody_single_note', label: 'Single-Note & String-Range Melody', observableViaAudio: true, transferable: false, weight: 0.18, description: 'Accurate single-note intonation across 6-string range (E2–E4+).' }),
        Object.freeze({ id: 'fluency', label: 'Transition Fluency & Continuity', observableViaAudio: true, transferable: false, weight: 0.16, description: 'Clean bar-to-bar changes without breaking pulse.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Musical Understanding & Capo/Key Theory', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Chord progressions, transposition, and song form (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Chord recognition does not prove specific left-hand fingering or thumb position.',
        'Microphone audio cannot verify pick grip, strumming wrist angle, or posture.'
      ])
    }),
    piano: Object.freeze({
      instrumentId: 'piano',
      displayName: 'Piano / Keyboard',
      pitchRangeHz: Object.freeze({ minHz: 60, maxHz: 2100 }),
      primarySignalModes: Object.freeze(['chord_chroma', 'monophonic_pitch', 'rhythm_onset', 'optional_web_midi']),
      midiOptionalNoPaidDependency: true,
      dimensions: Object.freeze([
        Object.freeze({ id: 'note_melody_accuracy', label: 'Note & Melody Accuracy', observableViaAudio: true, transferable: false, weight: 0.24, description: 'Accurate pitch execution of scales, lead lines, and melodies.' }),
        Object.freeze({ id: 'chord_voicing_accuracy', label: 'Chord & Two-Hand Harmony', observableViaAudio: true, transferable: false, weight: 0.24, description: 'Harmonic pitch-class accuracy for triads, inversions, and supported two-hand tasks.' }),
        Object.freeze({ id: 'onset_timing', label: 'Onset Timing & Rhythm', observableViaAudio: true, transferable: false, weight: 0.20, description: 'Consistent note onset alignment against pulse and tempo.' }),
        Object.freeze({ id: 'fluency', label: 'Continuity & Voicing Fluency', observableViaAudio: true, transferable: false, weight: 0.16, description: 'Smooth phrase continuity across measure transitions.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Musical Understanding & Staff Reading', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Grand staff, key signatures, intervals, and chord theory (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Microphone audio cannot verify fingering numbers or finger independence.',
        'Microphone audio cannot prove sustain pedal technique or wrist posture.'
      ])
    }),
    bass: Object.freeze({
      instrumentId: 'bass',
      displayName: '4-String Bass',
      pitchRangeHz: Object.freeze({ minHz: 36, maxHz: 420 }),
      primarySignalModes: Object.freeze(['low_freq_monophonic_pitch', 'rhythm_onset', 'note_duration']),
      requiresDedicatedLowFreqWindow: true,
      minWindowSamplesAt44k: 4096,
      dimensions: Object.freeze([
        Object.freeze({ id: 'low_freq_pitch_accuracy', label: 'Low-Frequency Monophonic Pitch', observableViaAudio: true, transferable: false, weight: 0.28, description: 'Dedicated low-fundamental pitch accuracy (E1 41.2 Hz through G2 98 Hz and upper neck).' }),
        Object.freeze({ id: 'root_fifth_octave_pattern', label: 'Root, Fifth & Octave Patterns', observableViaAudio: true, transferable: false, weight: 0.20, description: 'Accurate execution of root-fifth-octave bassline sequences.' }),
        Object.freeze({ id: 'pluck_onset_timing', label: 'Plucking Onset & Pocket Timing', observableViaAudio: true, transferable: false, weight: 0.22, description: 'Tight rhythmic onset alignment in the pocket.' }),
        Object.freeze({ id: 'note_duration_control', label: 'Note Duration & Sustain Control', observableViaAudio: true, transferable: false, weight: 0.14, description: 'Consistent note length and rest separation where signal SNR permits.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Harmonic & Bass-Clef Understanding', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Root movement, bass clef, and groove structure (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Microphone audio cannot verify alternating plucking fingers (index/middle) or fretting hand posture.',
        'Microphone audio cannot prove string-muting hand placement; generic chord detection is not used for bass.'
      ])
    }),
    harmonica: Object.freeze({
      instrumentId: 'harmonica',
      displayName: 'Diatonic Harmonica (Key of C)',
      pitchRangeHz: Object.freeze({ minHz: 240, maxHz: 2200 }),
      primarySignalModes: Object.freeze(['monophonic_pitch', 'rhythm_onset', 'breath_sustain']),
      dimensions: Object.freeze([
        Object.freeze({ id: 'single_note_pitch', label: 'Single-Note Pitch Purity', observableViaAudio: true, transferable: false, weight: 0.28, description: 'Clean isolated single-note pitch without adjacent-hole bleed.' }),
        Object.freeze({ id: 'melodic_sequence', label: 'Melodic Sequence Accuracy', observableViaAudio: true, transferable: false, weight: 0.22, description: 'Accurate note-to-note melody transitions across diatonic scale tones.' }),
        Object.freeze({ id: 'rhythm_timing', label: 'Breath Onset & Timing', observableViaAudio: true, transferable: false, weight: 0.20, description: 'Steady breath onset alignment to pulse.' }),
        Object.freeze({ id: 'breath_sustain', label: 'Breath Sustain Stability', observableViaAudio: true, transferable: false, weight: 0.14, description: 'Pitch and amplitude steadiness on sustained notes where signal permits.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Musical Understanding & Phrasing', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Scale degrees, melodic phrasing, and song form (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Pitch alone cannot prove exact hole selection or whether a note was played blow vs draw.',
        'Microphone audio cannot verify tongue-blocking, lip-pursing embouchure, or diaphragm posture.'
      ])
    }),
    harmonium: Object.freeze({
      instrumentId: 'harmonium',
      displayName: 'Harmonium',
      pitchRangeHz: Object.freeze({ minHz: 110, maxHz: 1800 }),
      primarySignalModes: Object.freeze(['monophonic_pitch', 'chord_chroma', 'rhythm_onset', 'reed_sustain']),
      supportsSargamAndWestern: true,
      dimensions: Object.freeze([
        Object.freeze({ id: 'note_melody_accuracy', label: 'Note & Sargam/Western Melody', observableViaAudio: true, transferable: false, weight: 0.26, description: 'Pitch accuracy for melodies mapped to Western notes or movable-Sa Sargam.' }),
        Object.freeze({ id: 'chord_harmony_accuracy', label: 'Reed Chord & Drone Harmony', observableViaAudio: true, transferable: false, weight: 0.22, description: 'Clean triad and drone harmony detection.' }),
        Object.freeze({ id: 'rhythm_sustain', label: 'Rhythm & Reed Sustain Continuity', observableViaAudio: true, transferable: false, weight: 0.20, description: 'Onset timing and steady reed sustain during worship/bhajan accompaniment.' }),
        Object.freeze({ id: 'notation_sargam_western', label: 'Sargam & Western Notation Fluency', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Reading and mapping movable-Sa Sargam and Western pitch names.' }),
        Object.freeze({ id: 'musical_understanding', label: 'Musical Understanding & Worship Accompaniment', observableViaAudio: false, transferable: true, weight: 0.16, description: 'Key centers, thaat/scale structure, and chord transitions (transferable hypothesis).' })
      ]),
      nonClaims: Object.freeze([
        'Microphone audio cannot verify right-hand fingering patterns.',
        'Microphone audio cannot verify left-hand bellows pumping technique or air-valve posture.'
      ])
    })
  });

  // WP B (A15): Verified instrument-specific ordered scale targets keyed strictly by authoritative drill ID
  const VERIFIED_SEQUENCE_TARGETS = Object.freeze({
    ukulele: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'])
    }),
    guitar: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'])
    }),
    piano: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'])
    }),
    bass: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C2', 'D2', 'E2', 'F2', 'G2', 'A2', 'B2', 'C3'])
    }),
    harmonica: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'])
    }),
    harmonium: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'])
    })
  });

  const TASK_ASSESSMENT_RUBRICS = Object.freeze({
    ukulele: Object.freeze({
      chord_progression: Object.freeze({
        rubricId: 'uke_chord_progression_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'ukulele',
        taskType: 'chord_and_rhythm',
        passScore: 72,
        minConfidence: 'medium',
        pitchCentsTolerance: 22,
        timingToleranceMs: 120,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['chord_accuracy', 'strum_rhythm']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=72% chroma+beat match) for open/movable ukulele chords pending physical-instrument validation.'
      }),
      single_note_melody: Object.freeze({
        rubricId: 'uke_single_note_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'ukulele',
        taskType: 'melody_sequence',
        passScore: 78,
        minConfidence: 'medium',
        pitchCentsTolerance: 20,
        timingToleranceMs: 110,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['single_note_pitch', 'fluency']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=78% within 20 cents) for monophonic ukulele melodies pending physical-instrument validation.'
      })
    }),
    guitar: Object.freeze({
      chord_progression: Object.freeze({
        rubricId: 'gtr_chord_voicing_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'guitar',
        taskType: 'chord_and_rhythm',
        passScore: 72,
        minConfidence: 'medium',
        pitchCentsTolerance: 22,
        timingToleranceMs: 120,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['chord_voicing_accuracy', 'strum_pick_rhythm']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=72% chroma+rhythm match, capo-aware) for 6-string guitar voicings pending device validation.'
      }),
      single_note_melody: Object.freeze({
        rubricId: 'gtr_single_note_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'guitar',
        taskType: 'melody_sequence',
        passScore: 78,
        minConfidence: 'medium',
        pitchCentsTolerance: 20,
        timingToleranceMs: 110,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['melody_single_note', 'fluency']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=78%) for single-note guitar lines pending device validation.'
      })
    }),
    piano: Object.freeze({
      chord_progression: Object.freeze({
        rubricId: 'pno_triads_harmony_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'piano',
        taskType: 'chord_and_rhythm',
        passScore: 78,
        minConfidence: 'medium',
        pitchCentsTolerance: 16,
        timingToleranceMs: 105,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['chord_voicing_accuracy', 'onset_timing']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=78% triad+onset match) for fixed-pitch keyboard harmony pending device validation.'
      }),
      single_note_melody: Object.freeze({
        rubricId: 'pno_melody_onset_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'piano',
        taskType: 'melody_sequence',
        passScore: 80,
        minConfidence: 'medium',
        pitchCentsTolerance: 16,
        timingToleranceMs: 100,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['note_melody_accuracy', 'onset_timing']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=80% pitch+onset precision) for monophonic piano melodies pending device validation.'
      })
    }),
    bass: Object.freeze({
      root_pocket: Object.freeze({
        rubricId: 'bss_low_root_pocket_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'bass',
        taskType: 'monophonic_note',
        passScore: 74,
        minConfidence: 'medium',
        pitchCentsTolerance: 24,
        timingToleranceMs: 110,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['low_freq_pitch_accuracy', 'pluck_onset_timing', 'note_duration_control']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=74% YIN low-fundamental + pocket timing) for bass root grooves pending device validation.'
      }),
      pattern_groove: Object.freeze({
        rubricId: 'bss_root_fifth_octave_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'bass',
        taskType: 'melody_sequence',
        passScore: 76,
        minConfidence: 'medium',
        pitchCentsTolerance: 24,
        timingToleranceMs: 105,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['root_fifth_octave_pattern', 'pluck_onset_timing']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=76%) for bass root-fifth-octave/scale patterns pending device validation.'
      })
    }),
    harmonica: Object.freeze({
      single_note_purity: Object.freeze({
        rubricId: 'hca_single_note_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'harmonica',
        taskType: 'monophonic_note',
        passScore: 74,
        minConfidence: 'medium',
        pitchCentsTolerance: 24,
        timingToleranceMs: 120,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['single_note_pitch', 'rhythm_timing']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=74% within 24 cents) for diatonic single-note pitch pending physical validation.'
      }),
      melody_sustain: Object.freeze({
        rubricId: 'hca_melody_sustain_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'harmonica',
        taskType: 'melody_sequence',
        passScore: 72,
        minConfidence: 'medium',
        pitchCentsTolerance: 26,
        timingToleranceMs: 125,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['melodic_sequence', 'breath_sustain']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=72%) for sustained harmonica phrasing pending physical validation.'
      })
    }),
    harmonium: Object.freeze({
      reed_chords: Object.freeze({
        rubricId: 'hrm_reed_chords_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'harmonium',
        taskType: 'chord_and_rhythm',
        passScore: 74,
        minConfidence: 'medium',
        pitchCentsTolerance: 20,
        timingToleranceMs: 120,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['chord_harmony_accuracy', 'rhythm_sustain']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=74% chroma+sustain) for multi-reed harmonium chords pending physical validation.'
      }),
      sargam_melody: Object.freeze({
        rubricId: 'hrm_sargam_melody_v1',
        rubricVersion: ACTIVE_RUBRIC_VERSION,
        instrumentId: 'harmonium',
        taskType: 'melody_sequence',
        passScore: 76,
        minConfidence: 'medium',
        pitchCentsTolerance: 20,
        timingToleranceMs: 115,
        calibrationStatus: 'provisional_heuristic',
        dimensions: Object.freeze(['note_melody_accuracy', 'rhythm_sustain']),
        qualifiesForMastery: true,
        rationale: 'Provisional heuristic threshold (>=76%) for single-reed Sargam/Western melodies pending physical validation.'
      })
    })
  });

  const BASS_ROOT_NOTE_MAP = Object.freeze({
    E: 'E1', F: 'F1', 'F#': 'F#1', Gb: 'F#1', G: 'G1', 'G#': 'G#1', Ab: 'G#1',
    A: 'A1', Bb: 'Bb1', 'A#': 'Bb1', B: 'B1',
    C: 'C2', 'C#': 'C#2', Db: 'C#2', D: 'D2', 'D#': 'D#2', Eb: 'D#2'
  });

  function isValidInstrumentId(id) {
    return typeof id === 'string' && SUPPORTED_INSTRUMENTS.includes(id.trim().toLowerCase());
  }

  function getLevelByGrade(grade) {
    const g = Math.max(1, Math.min(8, Math.round(Number(grade) || 1)));
    return QCOACH_LEVELS[g - 1];
  }

  function getLevelByLabel(label) {
    if (typeof label !== 'string') return null;
    const norm = label.trim().toLowerCase();
    return QCOACH_LEVELS.find((l) => l.label.toLowerCase() === norm || l.fullLabel.toLowerCase() === norm) || null;
  }

  function getInstrumentBlueprint(instrumentId) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    return INSTRUMENT_COMPETENCY_BLUEPRINTS[id] || null;
  }

  function resolveTaskRubric(instrumentId, drillOrTask) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const instRubrics = TASK_ASSESSMENT_RUBRICS[id];
    if (!instRubrics || !drillOrTask || typeof drillOrTask !== 'object') return null;

    if (drillOrTask.uncalibrated === true || drillOrTask.sightReadingMode === true) {
      return null;
    }
    if (drillOrTask.rubricKey && instRubrics[drillOrTask.rubricKey]) {
      return instRubrics[drillOrTask.rubricKey];
    }

    const isMelody = drillOrTask.playMode === 'scale' ||
      drillOrTask.taskType === 'melody' ||
      drillOrTask.taskType === 'melody_sequence' ||
      drillOrTask.taskType === 'monophonic_note' ||
      ['arp4', 'trv4', 'arp3', 'arp6'].includes(drillOrTask.strumCode);

    if (id === 'bass') {
      return isMelody ? instRubrics.pattern_groove : instRubrics.root_pocket;
    }
    if (id === 'harmonica') {
      return (drillOrTask.taskType === 'melody' || drillOrTask.taskType === 'melody_sequence' || drillOrTask.playMode === 'scale' || drillOrTask.sustainRequired)
        ? instRubrics.melody_sustain
        : instRubrics.single_note_purity;
    }
    if (id === 'harmonium') {
      return isMelody ? instRubrics.sargam_melody : instRubrics.reed_chords;
    }
    return isMelody ? instRubrics.single_note_melody : instRubrics.chord_progression;
  }

  const SUPPORTED_CHORD_QUALITIES = Object.freeze([
    '', 'maj', 'm', 'min', '7', 'maj7', 'm7', '6', 'm6', 'sus4', 'sus2', '5', 'dim', 'add9'
  ]);

  const ENHARMONIC_ROOT_ALIASES = Object.freeze({
    Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', 'A#': 'Bb'
  });

  const CANONICAL_PITCH_CLASSES = Object.freeze([
    'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'
  ]);

  // Instrument-specific supported polyphonic chord vocabularies (M3.2.1.2):
  // - Ukulele, Guitar, Piano, Harmonium: all 19 verified syllabus chords + E, C7 distractors.
  // - Harmonica: strictly limited to native 10-hole C diatonic blow/draw chord capability.
  // - Bass: empty (monophonic instrument; never routed to generic polyphonic chord matching).
  const POLYPHONIC_SYLLABUS_CHORDS = Object.freeze([
    'C', 'G', 'Am', 'F', 'D', 'Em', 'Dm', 'A', 'E',
    'G7', 'C7', 'D7', 'E7', 'A7',
    'Bm', 'Bb',
    'Cmaj7', 'Fmaj7', 'G6', 'Am7', 'Dm7'
  ]);

  const INSTRUMENT_CHORD_VOCABULARIES = Object.freeze({
    ukulele: POLYPHONIC_SYLLABUS_CHORDS,
    guitar: POLYPHONIC_SYLLABUS_CHORDS,
    piano: POLYPHONIC_SYLLABUS_CHORDS,
    harmonium: POLYPHONIC_SYLLABUS_CHORDS,
    harmonica: Object.freeze(['C', 'G', 'G7', 'Dm', 'F', 'Am', 'Em']),
    bass: Object.freeze([])
  });

  function canonicalizeChordSymbol(chordName) {
    if (!chordName || typeof chordName !== 'string') return null;
    const trimmed = chordName.trim();
    if (!trimmed || trimmed.includes('/')) {
      // Slash chords not silently stripped; only simple base chord symbols supported unless explicitly mapped
      if (trimmed.includes('/')) return null;
      return null;
    }
    const m = trimmed.match(/^([A-Ga-g])([#b]?)(.*)$/);
    if (!m) return null;
    const rawRoot = m[1].toUpperCase() + (m[2] || '');
    const canonRoot = ENHARMONIC_ROOT_ALIASES[rawRoot] || rawRoot;
    if (!CANONICAL_PITCH_CLASSES.includes(canonRoot)) return null;
    const qualRaw = (m[3] || '').trim();
    if (!SUPPORTED_CHORD_QUALITIES.includes(qualRaw)) return null;
    const canonQual = qualRaw === 'maj' ? '' : (qualRaw === 'min' ? 'm' : qualRaw);
    return canonRoot + canonQual;
  }

  /**
   * Builds a non-biased, instrument-specific, task-bound candidate chord vocabulary.
   * - Includes every supported expected chord from the task plus plausible instrument distractors.
   * - Never returns a target-only list (< 2 candidates) for polyphonic classification.
   * - Flags any unknown/unsupported chord symbol rather than silently simplifying it.
   */
  function buildCandidateChordVocabulary(instrumentId, expectedChordsList, opts) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const o = opts || {};
    const taskId = o.taskId || null;
    const taskType = o.taskType || null;
    const instVocab = INSTRUMENT_CHORD_VOCABULARIES[id] || [];

    if (id === 'bass' || !instVocab.length || taskType === 'monophonic_note' || taskType === 'melody' || taskType === 'melody_sequence') {
      return {
        instrumentId: id,
        taskId,
        supported: false,
        candidateChords: [],
        expectedChords: [],
        unsupportedChords: [],
        coverageComplete: false,
        provenance: 'non_polyphonic_task_or_instrument'
      };
    }

    const rawExpected = Array.isArray(expectedChordsList) ? expectedChordsList.filter(Boolean) : [];
    const expectedUnique = Array.from(new Set(rawExpected));
    const unsupportedChords = [];
    const supportedExpected = [];

    expectedUnique.forEach((ch) => {
      const canon = canonicalizeChordSymbol(ch);
      if (!canon || !instVocab.includes(canon)) {
        unsupportedChords.push(ch);
      } else {
        supportedExpected.push(ch);
      }
    });

    // Preserve exact task chord labels + full instrument-specific distractor set (avoiding enharmonic duplicates)
    const candidateSet = [];
    const seenCanon = new Set();
    const pushIfNew = (label) => {
      const c = canonicalizeChordSymbol(label);
      if (!c || seenCanon.has(c)) return;
      seenCanon.add(c);
      candidateSet.push(label);
    };

    supportedExpected.forEach(pushIfNew);
    instVocab.forEach(pushIfNew);

    const coverageComplete = expectedUnique.length > 0 && unsupportedChords.length === 0 && candidateSet.length >= 2;
    return {
      instrumentId: id,
      taskId,
      supported: true,
      candidateChords: candidateSet,
      expectedChords: expectedUnique,
      unsupportedChords,
      coverageComplete,
      provenance: 'instrument_blueprint_and_drill_metadata'
    };
  }

  const PROGRESSION_TIMING_TOLERANCES = Object.freeze({
    calibrationStatus: 'provisional_heuristic',
    note: 'Provisional heuristic tolerances pending a labelled real-instrument/device corpus study; not empirically calibrated.',
    minDurationRatio: 0.65,
    maxDurationRatio: 1.65,
    sameChordRearticulationRatio: 0.78,
    sameChordRearticulationRatio68: 0.85,
    minRearticulationAbsoluteMs: 350,
    maxExtraUnmatchedEvents: 0
  });

  function parseMeterMetadata(meterValue) {
    if (typeof meterValue !== 'string') return null;
    const m = meterValue.trim();
    if (m === '4/4') return { meter: '4/4', beatsPerBar: 4, beatUnit: 4, defaultSubdivision: 2 };
    if (m === '3/4') return { meter: '3/4', beatsPerBar: 3, beatUnit: 4, defaultSubdivision: 2 };
    if (m === '6/8') return { meter: '6/8', beatsPerBar: 6, beatUnit: 8, defaultSubdivision: 1 };
    if (m === '2/4') return { meter: '2/4', beatsPerBar: 2, beatUnit: 4, defaultSubdivision: 2 };
    return null;
  }

  function resolveSubdivisionFromStrumCode(strumCode) {
    if (typeof strumCode !== 'string' || !strumCode.trim()) return null;
    const code = strumCode.trim().toLowerCase();
    if (code.endsWith('6')) return 1;
    return 2;
  }

  function buildExpectedBeatGridMs(drill) {
    if (!drill || typeof drill !== 'object') return [];
    const bpm = Number(drill.bpm);
    if (!Number.isFinite(bpm) || bpm < 30 || bpm > 260) return [];
    const meterInfo = parseMeterMetadata(drill.meter);
    if (!meterInfo && !drill.splitBar && typeof drill.beatsPerBar !== 'number') return [];
    const beatsPerBar = drill.splitBar ? 2 : (typeof drill.beatsPerBar === 'number' && drill.beatsPerBar > 0 ? drill.beatsPerBar : meterInfo.beatsPerBar);
    const bars = Array.isArray(drill.chords) && drill.chords.length ? Math.min(drill.chords.length, 8) : 4;
    const beatMs = 60000 / bpm;
    const totalBeats = Math.min(32, bars * beatsPerBar);
    const grid = [];
    for (let i = 0; i < totalBeats; i++) grid.push(Math.round(i * beatMs));
    return grid;
  }

  /**
   * M3.2.1.1 Progression Target Builder:
   * Preserves every chord occurrence in order (including adjacent duplicates), derives bar/segment
   * duration strictly from explicit drill metadata (never invented from unique chords or prose),
   * and attaches explicit timingProvenance and provisional_heuristic tolerances.
   */
  function buildExpectedProgressionTarget(drill, chordsOverride) {
    const d = drill && typeof drill === 'object' ? drill : {};
    const bpmRaw = Number(d.bpm);
    const bpm = (Number.isFinite(bpmRaw) && bpmRaw >= 30 && bpmRaw <= 260) ? bpmRaw : null;
    const meterInfo = parseMeterMetadata(d.meter);
    const explicitSubdivision = (typeof d.subdivision === 'number' && d.subdivision > 0) ? d.subdivision : null;
    const strumSubdivision = resolveSubdivisionFromStrumCode(d.strumCode);
    const subdivision = explicitSubdivision !== null ? explicitSubdivision : (strumSubdivision !== null ? strumSubdivision : (meterInfo ? meterInfo.defaultSubdivision : null));
    const hasExplicitBarsArray = Array.isArray(d.bars) && d.bars.length >= 2;
    const rawChords = Array.isArray(chordsOverride)
      ? chordsOverride.filter(Boolean)
      : (hasExplicitBarsArray
        ? d.bars.map((b) => (b && typeof b === 'object' ? b.chord : b)).filter(Boolean)
        : (Array.isArray(d.chords) ? d.chords.filter(Boolean) : []));

    const hasAdjacentRepeats = rawChords.some((ch, idx) => idx > 0 && ch === rawChords[idx - 1]);
    const explicitSegDur = (typeof d.expectedSegmentDurationMs === 'number' && d.expectedSegmentDurationMs > 0)
      ? Math.round(d.expectedSegmentDurationMs)
      : ((typeof d.expectedDurationMs === 'number' && d.expectedDurationMs > 0) ? Math.round(d.expectedDurationMs) : null);
    const explicitBeatsPerSeg = (typeof d.beatsPerSegment === 'number' && d.beatsPerSegment > 0)
      ? d.beatsPerSegment
      : ((typeof d.beatsPerBar === 'number' && d.beatsPerBar > 0) ? d.beatsPerBar : null);
    const hasExplicitBarStructure = Boolean(
      hasExplicitBarsArray ||
      d.strumCode ||
      d.splitBar === true ||
      explicitBeatsPerSeg !== null ||
      explicitSegDur !== null ||
      d.barLevelRepetition === true
    );
    const durationEnforced = Boolean(hasAdjacentRepeats || hasExplicitBarStructure || d.enforceDuration === true);

    const canDeriveBeats = Boolean(
      explicitBeatsPerSeg !== null ||
      (d.splitBar === true && meterInfo) ||
      (meterInfo && (hasExplicitBarStructure || hasAdjacentRepeats))
    );
    const defaultBeatsPerSegment = canDeriveBeats
      ? (explicitBeatsPerSeg !== null ? explicitBeatsPerSeg : (d.splitBar ? 2 : meterInfo.beatsPerBar))
      : null;

    const occurrences = rawChords.map((ch, idx) => {
      const barObj = hasExplicitBarsArray && d.bars[idx] && typeof d.bars[idx] === 'object' ? d.bars[idx] : null;
      const barIndex = barObj && typeof barObj.barIndex === 'number'
        ? barObj.barIndex
        : (d.splitBar ? Math.floor(idx / 2) : idx);
      const segmentId = barObj && barObj.segmentId
        ? String(barObj.segmentId)
        : (d.splitBar ? `bar_${Math.floor(idx / 2) + 1}_${idx % 2 === 0 ? 'a' : 'b'}` : `bar_${idx + 1}`);
      const beats = barObj && typeof barObj.beats === 'number' && barObj.beats > 0
        ? barObj.beats
        : defaultBeatsPerSegment;
      let expectedDurationMs = null;
      if (barObj && typeof barObj.expectedDurationMs === 'number' && barObj.expectedDurationMs > 0) {
        expectedDurationMs = Math.round(barObj.expectedDurationMs);
      } else if (barObj && typeof barObj.durationMs === 'number' && barObj.durationMs > 0) {
        expectedDurationMs = Math.round(barObj.durationMs);
      } else if (explicitSegDur !== null) {
        expectedDurationMs = explicitSegDur;
      } else if (bpm !== null && beats !== null && (hasExplicitBarStructure || hasAdjacentRepeats)) {
        expectedDurationMs = Math.round(beats * (60000 / bpm));
      }
      return {
        occurrenceIndex: idx,
        barIndex,
        segmentId,
        chord: ch,
        isRepeatedFromPrevious: idx > 0 && ch === rawChords[idx - 1],
        beats,
        expectedDurationMs
      };
    });

    const durationMetadataAvailable = occurrences.length >= 2 &&
      occurrences.every((o) => typeof o.expectedDurationMs === 'number' && o.expectedDurationMs > 0);

    const timingProvenance = {
      meter: meterInfo ? 'drill_metadata' : 'unavailable',
      bpm: bpm !== null ? 'drill_metadata' : 'unavailable',
      subdivision: explicitSubdivision !== null ? 'drill_metadata'
        : (strumSubdivision !== null ? 'derived_from_strum_code'
          : (meterInfo ? 'derived_from_meter' : 'unavailable')),
      barStructure: hasExplicitBarsArray ? 'drill_bars_metadata'
        : (hasExplicitBarStructure ? 'drill_metadata'
          : (hasAdjacentRepeats && meterInfo && bpm !== null ? 'drill_chords_bar_order' : 'unavailable')),
      segmentDuration: durationMetadataAvailable
        ? ((hasExplicitBarsArray || explicitSegDur !== null) ? 'drill_metadata' : 'derived_from_drill_metadata')
        : 'unavailable'
    };

    return {
      occurrences,
      totalOccurrences: occurrences.length,
      hasAdjacentRepeats,
      durationEnforced,
      durationMetadataAvailable,
      meter: meterInfo ? meterInfo.meter : null,
      bpm,
      subdivision,
      beatsPerSegment: defaultBeatsPerSegment,
      strumCode: d.strumCode || null,
      splitBar: Boolean(d.splitBar),
      timingProvenance,
      tolerances: Object.assign({}, PROGRESSION_TIMING_TOLERANCES)
    };
  }

  /**
   * M3.2.1 Normalizer (WP B & WP C):
   * - Scale/melody drills map to `melody_sequence` with explicit ordered `expectedSequence`
   *   ONLY from drill metadata or `VERIFIED_SEQUENCE_TARGETS` (never single-tonic fallback!).
   * - Multi-chord drills (2+ distinct chords in `chords`) map to `chord_progression` with
   *   ordered `expectedProgression` preserving repetitions; one-chord drills stay single-chord.
   * - Bass is NEVER treated as a polyphonic chord progression.
   */
  function normalizeDrillToTaskSpec(instrumentId, drillMeta, context) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : 'ukulele';
    const bp = getInstrumentBlueprint(id);
    const d = drillMeta && typeof drillMeta === 'object' ? drillMeta : {};
    const ctx = context && typeof context === 'object' ? context : {};
    const rubric = resolveTaskRubric(id, d);
    const chords = Array.isArray(d.chords) ? d.chords.filter(Boolean) : [];
    const uniqueChords = Array.from(new Set(chords));
    const expectedBeatsMs = Array.isArray(d.expectedBeatsMs) && d.expectedBeatsMs.length
      ? d.expectedBeatsMs.slice()
      : buildExpectedBeatGridMs(d);

    const isScaleOrSequence = d.playMode === 'scale' || d.taskType === 'melody_sequence' || Array.isArray(d.expectedSequence);
    let taskType = d.taskType || null;
    let expectedChord = d.expectedChord || null;
    let expectedProgression = null;
    let expectedNote = d.expectedNote || null;
    let expectedHz = Number(d.expectedHz) || null;
    let expectedSequence = Array.isArray(d.expectedSequence) && d.expectedSequence.length >= 2 ? d.expectedSequence.slice() : null;
    let pitchMetadataAvailable = true;
    let sequenceMetadataAvailable = true;
    const metadataNotes = [];

    // 1. Scale / Melody Sequence tasks (WP B — A15, A20)
    if (isScaleOrSequence) {
      taskType = 'melody_sequence';
      expectedChord = null;
      expectedProgression = null;
      if (!expectedSequence) {
        const verifiedMap = VERIFIED_SEQUENCE_TARGETS[id] || {};
        if (d.id && verifiedMap[d.id]) {
          expectedSequence = verifiedMap[d.id].slice();
        }
      }
      if (!expectedSequence || expectedSequence.length < 2) {
        sequenceMetadataAvailable = false;
        pitchMetadataAvailable = false;
        expectedNote = null; // NEVER fall back to single-tonic evaluation for a scale/sequence drill!
        metadataNotes.push(`${id} scale/melody drill lacks a verified ordered target sequence; marked formative/unassessable for mastery.`);
      } else {
        // Expose first note only as reference metadata; evaluator uses `expectedSequence`
        expectedNote = expectedSequence[0];
      }
    } else if (id === 'bass') {
      // Bass is NEVER a generic polyphonic chord progression (A26)
      taskType = 'monophonic_note';
      expectedChord = null;
      expectedProgression = null;
      if (!expectedNote && !expectedHz) {
        if (uniqueChords.length === 1) {
          const rootMatch = String(uniqueChords[0]).match(/^([A-G][#b]?)/);
          if (rootMatch && BASS_ROOT_NOTE_MAP[rootMatch[1]]) {
            expectedNote = BASS_ROOT_NOTE_MAP[rootMatch[1]];
          }
        }
      }
      if (!expectedNote && !expectedHz) {
        pitchMetadataAvailable = false;
        metadataNotes.push('Multi-chord or unannotated bass drill has no single unambiguous target pitch; marked formative/unmeasured.');
      }
    } else if (id === 'harmonica') {
      const titleLower = String(d.title || '').toLowerCase();
      const isBlowChordDrill = titleLower.includes('chord') || titleLower.includes('+4+5+6') || titleLower.includes('-2-3-4');
      if (isBlowChordDrill && chords.length >= 1) {
        if (uniqueChords.length >= 2) {
          taskType = 'chord_progression';
          expectedProgression = chords.slice();
          expectedChord = chords[0];
        } else {
          taskType = 'chord_and_rhythm';
          expectedChord = chords[0];
        }
      } else {
        taskType = 'monophonic_note';
        if (!expectedNote && !expectedHz) {
          pitchMetadataAvailable = false;
          metadataNotes.push('Harmonica single-note drill lacks explicit target pitch metadata; marked formative/unmeasured.');
        }
      }
    } else {
      // Ukulele, Guitar, Piano, Harmonium chord tasks (WP C — A21..A25)
      if (d.taskType === 'melody' || d.taskType === 'monophonic_note') {
        taskType = d.taskType;
        if (!expectedNote && !expectedHz) pitchMetadataAvailable = false;
      } else if (uniqueChords.length >= 2) {
        // Multi-chord progression preserving order & meaningful repetitions (NEVER first-chord-only!)
        taskType = 'chord_progression';
        expectedProgression = chords.slice();
        expectedChord = chords[0];
      } else {
        // Single-chord mastery drill (A25)
        taskType = 'chord_and_rhythm';
        expectedChord = expectedChord || chords[0] || null;
        if (!expectedChord) pitchMetadataAvailable = false;
      }
    }

    const meterInfo = parseMeterMetadata(d.meter);
    const bpmNum = Number(d.bpm);
    const validBpm = (Number.isFinite(bpmNum) && bpmNum >= 30 && bpmNum <= 260) ? bpmNum : null;
    const expectedProgressionTarget = (taskType === 'chord_progression' && Array.isArray(expectedProgression) && expectedProgression.length >= 2)
      ? buildExpectedProgressionTarget(d, expectedProgression)
      : null;

    let durationMetadataAvailable = expectedBeatsMs.length > 0;
    if (expectedProgressionTarget) {
      durationMetadataAvailable = expectedProgressionTarget.durationMetadataAvailable;
      if (expectedProgressionTarget.durationEnforced && !expectedProgressionTarget.durationMetadataAvailable) {
        metadataNotes.push(`${id} chord progression requires bar/duration evidence but lacks authoritative meter/tempo/duration metadata; marked formative/unassessable for mastery.`);
      }
    }

    const resolvedTaskId = d.id || d.taskId || `${id}-task`;
    const isPolyphonicChordTask = (taskType === 'chord_progression' || taskType === 'chord_and_rhythm' || taskType === 'chord') && id !== 'bass';
    const taskChordTargets = taskType === 'chord_progression' && Array.isArray(expectedProgression)
      ? expectedProgression
      : (expectedChord ? [expectedChord] : chords);
    const candidateVocabulary = isPolyphonicChordTask
      ? buildCandidateChordVocabulary(id, taskChordTargets, { taskId: resolvedTaskId, taskType })
      : buildCandidateChordVocabulary(id, [], { taskId: resolvedTaskId, taskType });

    const unsupportedChords = candidateVocabulary.unsupportedChords || [];
    const candidateCoverageComplete = isPolyphonicChordTask ? Boolean(candidateVocabulary.coverageComplete) : true;
    if (isPolyphonicChordTask && unsupportedChords.length > 0) {
      metadataNotes.push(`${id} drill contains unsupported chord symbol(s) (${unsupportedChords.join(', ')}); marked formative/unassessable for mastery.`);
    }

    const masteryDurationOk = !expectedProgressionTarget || !expectedProgressionTarget.durationEnforced || expectedProgressionTarget.durationMetadataAvailable;

    return {
      taskId: resolvedTaskId,
      title: d.title || d.id || 'Practice Drill',
      instrumentId: id,
      taskType,
      expectedChord,
      expectedChords: chords,
      expectedProgression,
      expectedProgressionTarget,
      candidateChords: candidateVocabulary.candidateChords,
      candidateVocabulary,
      unsupportedChords,
      candidateCoverageComplete,
      expectedNote,
      expectedHz,
      expectedSequence,
      pitchMetadataAvailable,
      sequenceMetadataAvailable,
      durationMetadataAvailable,
      metadataNotes,
      bpm: validBpm,
      meter: meterInfo ? meterInfo.meter : null,
      strumCode: d.strumCode || null,
      splitBar: Boolean(d.splitBar),
      expectedBeatsMs,
      pitchRangeHz: bp ? bp.pitchRangeHz : { minHz: 60, maxHz: 1800 },
      capoFret: id === 'guitar' ? (Number(ctx.capoFret || d.capoFret) || 0) : 0,
      tuning: id === 'guitar' ? (ctx.tuning || d.tuning || 'standard') : undefined,
      notationMode: id === 'harmonium' ? (ctx.notationMode || d.notationMode || 'sargam_western') : undefined,
      rubric,
      rubricKey: rubric ? rubric.rubricId : null,
      qualifiesForMastery: Boolean(rubric && rubric.qualifiesForMastery && pitchMetadataAvailable && sequenceMetadataAvailable && masteryDurationOk && candidateCoverageComplete)
    };
  }

  function createEmptyCompetencyProfile(instrumentId) {
    const bp = getInstrumentBlueprint(instrumentId);
    if (!bp) return null;
    const dimensions = {};
    bp.dimensions.forEach((d) => {
      dimensions[d.id] = {
        id: d.id,
        label: d.label,
        state: COMPETENCY_STATES.NOT_STARTED,
        latestScore: null,
        latestConfidence: CONFIDENCE_STATES.UNASSESSABLE,
        evidenceClass: null,
        evidenceCount: 0,
        independentCount: 0,
        updatedAt: null
      };
    });
    return {
      schemaVersion: ASSESSMENT_SCHEMA_VERSION,
      instrumentId: bp.instrumentId,
      dimensions,
      strengths: [],
      gaps: [],
      updatedAt: null
    };
  }

  function findCanonicalRubricById(rubricId, instrumentId) {
    if (typeof rubricId !== 'string' || !rubricId.trim()) return null;
    const targetId = rubricId.trim();
    const instList = instrumentId && TASK_ASSESSMENT_RUBRICS[String(instrumentId).trim().toLowerCase()]
      ? [String(instrumentId).trim().toLowerCase()]
      : SUPPORTED_INSTRUMENTS;
    for (let i = 0; i < instList.length; i++) {
      const byInst = TASK_ASSESSMENT_RUBRICS[instList[i]];
      if (!byInst) continue;
      const keys = Object.keys(byInst);
      for (let j = 0; j < keys.length; j++) {
        if (byInst[keys[j]] && byInst[keys[j]].rubricId === targetId) {
          return byInst[keys[j]];
        }
      }
    }
    return null;
  }

  /**
   * QCOACH-CORE-001 (CORE-P0-02): Pure read-time evidence version classifier.
   * Never mutates or backfills stored records. Requires BOTH canonical rubricId
   * AND explicit active rubricVersion ('v1') AND valid confidence enum for current_versioned.
   */
  function classifyEvidenceVersion(record, opts) {
    if (!record || typeof record !== 'object') {
      return EVIDENCE_VERSION_STATUSES.LEGACY_UNVERSIONED;
    }
    const o = opts || {};
    const instId = o.instrumentId || record.instrumentId || null;
    const rawRubricId = typeof record.rubricId === 'string' ? record.rubricId.trim() : '';
    const canonicalRubric = rawRubricId ? findCanonicalRubricById(rawRubricId, instId) : null;
    if (!canonicalRubric) {
      return EVIDENCE_VERSION_STATUSES.LEGACY_UNVERSIONED;
    }
    const rawVersion = typeof record.rubricVersion === 'string' ? record.rubricVersion.trim() : '';
    if (!rawVersion) {
      return EVIDENCE_VERSION_STATUSES.LEGACY_UNVERSIONED;
    }
    const activeVersion = canonicalRubric.rubricVersion || ACTIVE_RUBRIC_VERSION;
    const retiredMap = (o.retiredRubricVersions && typeof o.retiredRubricVersions === 'object')
      ? o.retiredRubricVersions
      : RETIRED_RUBRIC_VERSIONS;
    const retiredList = Array.isArray(retiredMap[canonicalRubric.rubricId]) ? retiredMap[canonicalRubric.rubricId] : [];
    if (rawVersion === activeVersion) {
      // Valid confidence enum required for current_versioned
      const rawConf = typeof record.confidence === 'string' ? record.confidence.trim().toLowerCase() : '';
      if (!Object.prototype.hasOwnProperty.call(CONF_RANK, rawConf)) {
        return EVIDENCE_VERSION_STATUSES.LEGACY_UNVERSIONED;
      }
      return EVIDENCE_VERSION_STATUSES.CURRENT_VERSIONED;
    }
    if (retiredList.includes(rawVersion)) {
      return EVIDENCE_VERSION_STATUSES.RETIRED_VERSIONED;
    }
    return EVIDENCE_VERSION_STATUSES.UNKNOWN_RUBRIC_VERSION;
  }

  function validateAttemptEvidence(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Attempt record must be an object'] };
    }
    if (!record.attemptId || typeof record.attemptId !== 'string') errors.push('Missing attemptId');
    if (!isValidInstrumentId(record.instrumentId)) errors.push('Invalid instrumentId');
    if (!record.taskId || typeof record.taskId !== 'string') errors.push('Missing taskId');
    if (!Object.values(EVIDENCE_CLASSES).includes(record.evidenceClass)) errors.push('Invalid evidenceClass');
    if (!Object.values(CONFIDENCE_STATES).includes(record.confidence)) errors.push('Invalid confidence state');
    if (record.verification_status !== 'client_reported') {
      errors.push('Client attempts must carry verification_status="client_reported"');
    }
    if (record.score !== null && (typeof record.score !== 'number' || record.score < 0 || record.score > 100)) {
      errors.push('Score must be null or 0..100');
    }
    if (!record.recordedAt || Number.isNaN(Date.parse(record.recordedAt))) {
      errors.push('Missing or invalid ISO recordedAt timestamp');
    }
    if (!record.assistanceUsed || typeof record.assistanceUsed !== 'object') {
      errors.push('Missing assistanceUsed provenance object');
    }
    if (record.rawAudioRetained === true || record.rawAudioUploaded === true) {
      errors.push('Privacy violation: raw audio upload/retention is forbidden by default');
    }
    return { valid: errors.length === 0, errors };
  }

  function validatePlacementRecord(record) {
    const errors = [];
    if (!record || typeof record !== 'object') {
      return { valid: false, errors: ['Placement record must be an object'] };
    }
    if (!isValidInstrumentId(record.instrumentId)) errors.push('Invalid instrumentId');
    if (!QCOACH_LEVEL_LABELS.includes(record.startingLevel)) errors.push('startingLevel must be one of the 8 exact QCoach labels');
    if (!Object.values(PLACEMENT_STATUSES).includes(record.placementStatus)) errors.push('Invalid placementStatus');
    if (!Object.values(CONFIDENCE_STATES).includes(record.placementConfidence)) errors.push('Invalid placementConfidence');
    if (!record.placementVersion) errors.push('Missing placementVersion');
    if (!record.updatedAt || Number.isNaN(Date.parse(record.updatedAt))) errors.push('Invalid updatedAt');
    if (record.blocksGuidedPath === true) errors.push('Placement must never block Guided Path');
    return { valid: errors.length === 0, errors };
  }

  const assessmentContracts = Object.freeze({
    ASSESSMENT_SCHEMA_VERSION,
    ASSESSMENT_ENGINE_VERSION,
    SUPPORTED_INSTRUMENTS,
    QCOACH_LEVELS,
    QCOACH_LEVEL_LABELS,
    CONFIDENCE_STATES,
    CONF_RANK,
    normalizeConfidence,
    meetsConfidenceThreshold,
    ACTIVE_RUBRIC_VERSION,
    RETIRED_RUBRIC_VERSIONS,
    EVIDENCE_VERSION_STATUSES,
    UNIT_ACCESS_SOURCES,
    UNIT_PROGRESSION_STATUSES,
    DRILL_ACCESS_SOURCES,
    COACH_CERTAINTY_LEVELS,
    findCanonicalRubricById,
    classifyEvidenceVersion,
    EVIDENCE_CLASSES,
    COMPETENCY_STATES,
    PLACEMENT_STATUSES,
    PLACEMENT_ROUTES,
    PROHIBITED_INDEPENDENT_ASSISTANCE,
    REAL_PROHIBITED_CONTROL_INVENTORY,
    REAL_PERMITTED_CONTROL_INVENTORY,
    TRANSFERABLE_CONCEPTS,
    INSTRUMENT_COMPETENCY_BLUEPRINTS,
    VERIFIED_SEQUENCE_TARGETS,
    TASK_ASSESSMENT_RUBRICS,
    BASS_ROOT_NOTE_MAP,
    isValidInstrumentId,
    getLevelByGrade,
    getLevelByLabel,
    getInstrumentBlueprint,
    SUPPORTED_CHORD_QUALITIES,
    INSTRUMENT_CHORD_VOCABULARIES,
    canonicalizeChordSymbol,
    buildCandidateChordVocabulary,
    PROGRESSION_TIMING_TOLERANCES,
    parseMeterMetadata,
    resolveTaskRubric,
    buildExpectedBeatGridMs,
    buildExpectedProgressionTarget,
    normalizeDrillToTaskSpec,
    createEmptyCompetencyProfile,
    validateAttemptEvidence,
    validatePlacementRecord
  });

  QCoach.assessmentContracts = assessmentContracts;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = assessmentContracts;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
