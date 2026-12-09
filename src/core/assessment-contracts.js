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

  // WP B (A15) & M3.3B (B3 / GAP-04): Verified instrument-specific ordered scale/melody targets
  const VERIFIED_SEQUENCE_TARGETS = Object.freeze({
    ukulele: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']),
      'drill-sc-pent': Object.freeze(['C4', 'D4', 'E4', 'G4', 'A4', 'C5']),
      'drill-sc-melodic-fill': Object.freeze(['C4', 'E4', 'F4', 'G4', 'A4', 'G4', 'E4', 'C4']),
      'drill-sc-chord-melody': Object.freeze(['C4', 'E4', 'G4', 'A4', 'F4', 'G4', 'B4', 'C5']),
      'drill-sc-arp6-master': Object.freeze(['G4', 'B4', 'D5', 'E5', 'D5', 'B4', 'A4', 'G4'])
    }),
    guitar: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4']),
      'drill-sc-pent': Object.freeze(['C3', 'D3', 'E3', 'G3', 'A3', 'C4']),
      'drill-sc-melodic-fill': Object.freeze(['C3', 'E3', 'F3', 'G3', 'A3', 'G3', 'E3', 'C3']),
      'drill-sc-chord-melody': Object.freeze(['C3', 'E3', 'G3', 'A3', 'F3', 'G3', 'B3', 'C4']),
      'drill-sc-arp6-master': Object.freeze(['G3', 'B3', 'D4', 'E4', 'G4', 'E4', 'D4', 'G3'])
    }),
    piano: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']),
      'drill-sc-pent': Object.freeze(['C4', 'D4', 'E4', 'G4', 'A4', 'C5']),
      'drill-sc-melodic-fill': Object.freeze(['C4', 'E4', 'F4', 'G4', 'A4', 'G4', 'E4', 'C4']),
      'drill-sc-chord-melody': Object.freeze(['C4', 'E4', 'G4', 'A4', 'F4', 'G4', 'B4', 'C5']),
      'drill-sc-arp6-master': Object.freeze(['G4', 'B4', 'D5', 'E5', 'G5', 'E5', 'D5', 'G4'])
    }),
    bass: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C2', 'D2', 'E2', 'F2', 'G2', 'A2', 'B2', 'C3']),
      'drill-sc-pent': Object.freeze(['C2', 'D2', 'E2', 'G2', 'A2', 'C3']),
      'drill-sc-melodic-fill': Object.freeze(['C2', 'E2', 'F2', 'G2', 'A2', 'G2', 'E2', 'C2']),
      'drill-sc-chord-melody': Object.freeze(['C2', 'E2', 'G2', 'A2', 'F2', 'G2', 'B2', 'C3']),
      'drill-sc-arp6-master': Object.freeze(['G1', 'B1', 'D2', 'E2', 'G2', 'E2', 'D2', 'G1'])
    }),
    harmonica: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6']),
      'drill-sc-pent': Object.freeze(['C5', 'D5', 'E5', 'G5', 'A5', 'C6']),
      'drill-sc-melodic-fill': Object.freeze(['C5', 'E5', 'F5', 'G5', 'A5', 'G5', 'E5', 'C5']),
      'drill-sc-chord-melody': Object.freeze(['C5', 'E5', 'G5', 'A5', 'F5', 'G5', 'B5', 'C6']),
      'drill-sc-arp6-master': Object.freeze(['G4', 'B4', 'D5', 'E5', 'G5', 'E5', 'D5', 'G4'])
    }),
    harmonium: Object.freeze({
      'drill-sc-cmaj': Object.freeze(['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5']),
      'drill-sc-pent': Object.freeze(['C4', 'D4', 'E4', 'G4', 'A4', 'C5']),
      'drill-sc-melodic-fill': Object.freeze(['C4', 'E4', 'F4', 'G4', 'A4', 'G4', 'E4', 'C4']),
      'drill-sc-chord-melody': Object.freeze(['C4', 'E4', 'G4', 'A4', 'F4', 'G4', 'B4', 'C5']),
      'drill-sc-arp6-master': Object.freeze(['G4', 'B4', 'D5', 'E5', 'G5', 'E5', 'D5', 'G4'])
    })
  });

  // M3.3C (C1 / DEC-M3-01): Policy-local difficulty bands mapped deterministically to existing QCoach units/levels
  // (No new user-facing level labels introduced.)
  const ADAPTIVE_DIFFICULTY_BANDS = Object.freeze({
    foundation: Object.freeze({ bandId: 'foundation', units: Object.freeze([1, 2]), levels: Object.freeze(['Novice', 'Apprentice']), guidanceScaleNote: 'Foundational single-position / open-chord / steady-pulse scope.' }),
    developing: Object.freeze({ bandId: 'developing', units: Object.freeze([3, 4]), levels: Object.freeze(['Rhythm Player', 'Groove Specialist']), guidanceScaleNote: 'Multi-chord / compound-meter / pentatonic scope.' }),
    proficient: Object.freeze({ bandId: 'proficient', units: Object.freeze([5, 6]), levels: Object.freeze(['Band Player', 'Worship Leader']), guidanceScaleNote: 'Barre/sharp-flat keys, arpeggios, transposition and band-pocket scope.' }),
    advanced:   Object.freeze({ bandId: 'advanced',   units: Object.freeze([7, 8]), levels: Object.freeze(['Worship Arranger', 'Maestro']), guidanceScaleNote: 'Extended voicings, modulation, chord-melody and concert-grade scope.' })
  });

  // M3.3B/C (DEC-M3-01): Deterministic adaptive pool sizing policy across (taskType, instrumentId, difficultyBand)
  const ADAPTIVE_POOL_SIZING_POLICY = Object.freeze({
    policyVersion: 'm3.3c-v2',
    universalFixedMinimum: false,
    dimensions: Object.freeze(['taskType', 'instrumentId', 'difficultyBand']),
    antiRepetitionScope: 'formal_assessment_and_m3_mastery_only',
    freePracticeUnrestricted: true,
    equivalenceCriteria: Object.freeze([
      'same_competency_intent',
      'comparable_difficulty_band',
      'valid_instrument_modality',
      'compatible_target_and_rubric'
    ]),
    difficultyBands: ADAPTIVE_DIFFICULTY_BANDS,
    byTaskType: Object.freeze({
      canonical_scale_or_technical: Object.freeze({ guidanceMin: 1, guidanceMax: 2, rationale: 'Canonical scales have one primary target plus optional equivalent octave/rhythm variant; padding creates superficial variety.' }),
      chord_or_rhythm_competency: Object.freeze({ guidanceMin: 2, guidanceMax: 3, rationale: '2–3 equivalent progression/groove variations prevent single-item memorization while preserving difficulty bands.' }),
      milestone_capstone: Object.freeze({ guidanceMin: 3, guidanceMax: 5, rationale: '3–5 rights-cleared, instrument-adapted songs (M6.8/M6.9) or original QCoach etudes for formal unit exams with persisted no-repeat rotation.' })
    }),
    instrumentConstraints: Object.freeze({
      ukulele: Object.freeze({ polyphonicChords: true, monophonicPitch: true, nativeChordVocabCount: 21, arrangementNote: 'Chord-chart and monophonic scale targets supported.' }),
      guitar: Object.freeze({ polyphonicChords: true, monophonicPitch: true, nativeChordVocabCount: 21, capoAware: true, arrangementNote: 'Chord-chart (capo-aware) and monophonic scale targets supported.' }),
      piano: Object.freeze({ polyphonicChords: true, monophonicPitch: true, nativeChordVocabCount: 21, arrangementNote: 'Chord-chart/melody drill targets supported; two-hand song arrangements require explicit arrangement metadata.' }),
      bass: Object.freeze({ polyphonicChords: false, monophonicPitch: true, nativeChordVocabCount: 0, arrangementNote: 'Strictly monophonic low-register pitch/groove targets (36–420 Hz); never polyphonic chord matching.' }),
      harmonica: Object.freeze({ polyphonicChords: true, monophonicPitch: true, nativeChordVocabCount: 7, diatonicBounded: true, arrangementNote: 'Strictly bounded to native C-diatonic single-note/melody and 7 native blow/draw chords; non-diatonic chromatic tasks fail closed.' }),
      harmonium: Object.freeze({ polyphonicChords: true, monophonicPitch: true, nativeChordVocabCount: 21, arrangementNote: 'Reed chord and Sargam/Western melody drill targets supported; song arrangements require explicit arrangement metadata.' })
    })
  });

  function normalizeDifficultyBand(input) {
    if (typeof input === 'number' && Number.isFinite(input)) {
      const u = Math.round(input);
      if (u >= 1 && u <= 2) return 'foundation';
      if (u >= 3 && u <= 4) return 'developing';
      if (u >= 5 && u <= 6) return 'proficient';
      if (u >= 7 && u <= 8) return 'advanced';
      return null;
    }
    if (typeof input !== 'string' || !input.trim()) return null;
    const norm = input.trim().toLowerCase();
    if (Object.prototype.hasOwnProperty.call(ADAPTIVE_DIFFICULTY_BANDS, norm)) return norm;
    const lv = getLevelByLabel(input);
    if (lv) return normalizeDifficultyBand(lv.unit);
    return null;
  }

  function mapTaskTypeToPolicyClass(rawTaskType) {
    if (typeof rawTaskType !== 'string' || !rawTaskType.trim()) return null;
    const t = rawTaskType.trim().toLowerCase();
    if (['canonical_scale_or_technical', 'scale', 'melody_sequence', 'technical', 'monophonic_note'].includes(t)) {
      return 'canonical_scale_or_technical';
    }
    if (['chord_or_rhythm_competency', 'chord_progression', 'chord_and_rhythm', 'chord', 'rhythm'].includes(t)) {
      return 'chord_or_rhythm_competency';
    }
    if (['milestone_capstone', 'milestone', 'song_capstone', 'capstone'].includes(t)) {
      return 'milestone_capstone';
    }
    return null;
  }

  const EQUIVALENCE_REJECTION_REASONS = Object.freeze({
    REQUESTED_TASK_TYPE_MISMATCH: 'requested_task_type_mismatch',
    COMPETENCY_INTENT_MISMATCH: 'competency_intent_mismatch',
    RUBRIC_INCOMPATIBLE: 'rubric_incompatible',
    TARGET_TYPE_MISMATCH: 'target_type_mismatch',
    RESPONSE_TYPE_MISMATCH: 'response_type_mismatch',
    DIFFICULTY_METADATA_MISSING: 'difficulty_metadata_missing',
    DIFFICULTY_METADATA_INVALID: 'difficulty_metadata_invalid',
    DIFFICULTY_BAND_MISMATCH: 'difficulty_band_mismatch',
    INSTRUMENT_MODALITY_UNSUPPORTED: 'instrument_modality_unsupported',
    SONG_CAPSTONE_INACTIVE: 'song_capstone_adapter_inactive_pending_m6_8_m6_9'
  });

  // M3.3C.1-R1 (R1): Explicit deterministic compatibility mapping from requested taskType
  // to allowed normalized candidate spec.taskType values.
  // - Narrow concrete requests ('chord_progression', 'chord_and_rhythm', 'melody_sequence', 'monophonic_note')
  //   match ONLY their exact normalized target type ('scale' is an existing repo alias for 'melody_sequence').
  // - Broad policy-class requests ('chord_or_rhythm_competency', 'canonical_scale_or_technical', 'milestone_capstone')
  //   allow their documented target types at the requested-type gate; anchor locking still forbids mixing target types.
  const REQUESTED_TASK_TYPE_COMPATIBILITY = Object.freeze({
    chord_progression: Object.freeze(['chord_progression']),
    chord_and_rhythm: Object.freeze(['chord_and_rhythm']),
    melody_sequence: Object.freeze(['melody_sequence']),
    scale: Object.freeze(['melody_sequence']),
    monophonic_note: Object.freeze(['monophonic_note']),
    chord_or_rhythm_competency: Object.freeze(['chord_progression', 'chord_and_rhythm']),
    chord: Object.freeze(['chord_progression', 'chord_and_rhythm']),
    rhythm: Object.freeze(['chord_progression', 'chord_and_rhythm']),
    canonical_scale_or_technical: Object.freeze(['melody_sequence', 'monophonic_note']),
    technical: Object.freeze(['melody_sequence', 'monophonic_note']),
    milestone_capstone: Object.freeze(['chord_progression', 'chord_and_rhythm', 'melody_sequence', 'monophonic_note']),
    milestone: Object.freeze(['chord_progression', 'chord_and_rhythm', 'melody_sequence', 'monophonic_note']),
    capstone: Object.freeze(['chord_progression', 'chord_and_rhythm', 'melody_sequence', 'monophonic_note']),
    song_capstone: Object.freeze(['chord_progression', 'chord_and_rhythm', 'melody_sequence', 'monophonic_note'])
  });

  function isCandidateCompatibleWithRequestedTaskType(requestedTaskTypeLower, candidateSpecTaskType) {
    const allowed = REQUESTED_TASK_TYPE_COMPATIBILITY[requestedTaskTypeLower];
    if (!Array.isArray(allowed) || !candidateSpecTaskType) return false;
    return allowed.includes(String(candidateSpecTaskType).trim().toLowerCase());
  }

  function deriveResponseTypeFromTaskSpec(spec, item) {
    if (item && typeof item.responseType === 'string' && item.responseType.trim()) {
      return item.responseType.trim().toLowerCase();
    }
    if (!spec) return null;
    if (spec.taskType === 'chord_progression' || spec.taskType === 'chord_and_rhythm') return 'polyphonic_chord_audio';
    if (spec.taskType === 'melody_sequence') return 'monophonic_pitch_sequence_audio';
    if (spec.taskType === 'monophonic_note') return 'monophonic_single_pitch_audio';
    if (spec.taskType === 'non_audio_notation') return 'non_audio_notation';
    return null;
  }

  /**
   * M3.3C.1: Derives a deterministic equivalence signature reusing existing repo rubric,
   * dimension, and target-type identifiers (no invented competency taxonomy).
   */
  function deriveItemEquivalenceSignature(instrumentId, item, normalizedSpec, difficultyBand) {
    const spec = normalizedSpec || normalizeDrillToTaskSpec(instrumentId, item);
    const rubricId = (item && typeof item.rubricId === 'string' && item.rubricId.trim())
      ? item.rubricId.trim()
      : (spec && spec.rubric ? spec.rubric.rubricId : null);
    let competencyIntent = null;
    if (item && typeof item.competencyIntent === 'string' && item.competencyIntent.trim()) {
      competencyIntent = item.competencyIntent.trim().toLowerCase();
    } else if (item && typeof item.competencyId === 'string' && item.competencyId.trim()) {
      competencyIntent = item.competencyId.trim().toLowerCase();
    } else if (spec && spec.rubric && Array.isArray(spec.rubric.dimensions) && spec.rubric.dimensions.length) {
      competencyIntent = spec.rubric.dimensions.slice().sort().join('+');
    }
    const targetType = (spec && spec.taskType) ? String(spec.taskType).toLowerCase() : null;
    const responseType = deriveResponseTypeFromTaskSpec(spec, item);
    const band = difficultyBand || null;
    return {
      instrumentId,
      competencyIntent,
      rubricId,
      targetType,
      responseType,
      difficultyBand: band,
      equivalenceKey: `${instrumentId}|${competencyIntent || ''}|${rubricId || ''}|${targetType || ''}|${responseType || ''}|${band || ''}`
    };
  }

  /**
   * Pure deterministic DEC-M3-01 resolver across (taskType, instrumentId, difficultyBand).
   * - Never pads a pool with unsupported or irrelevant items.
   * - Fails closed (poolStatus: 'insufficient') on empty/unsupported/uncleared pools.
   * - Enforces Bass monophonic-only, Harmonica C-diatonic bounds, and inactive song capstones.
   */
  function resolveAdaptivePoolPolicy(params) {
    const p = params || {};
    const instId = typeof p.instrumentId === 'string' ? p.instrumentId.trim().toLowerCase() : '';
    const policyClass = mapTaskTypeToPolicyClass(p.taskType);
    const diffBand = normalizeDifficultyBand(p.difficultyBand !== undefined ? p.difficultyBand : p.level);
    const reasonCodes = [];

    if (!isValidInstrumentId(instId)) {
      return {
        policyVersion: ADAPTIVE_POOL_SIZING_POLICY.policyVersion,
        policyClass,
        instrumentId: instId || null,
        instrumentCapabilityProfile: null,
        difficultyBand: diffBand,
        eligibleItemCount: 0,
        acceptedItemIds: [],
        rejectedItems: [],
        equivalenceCriteria: ADAPTIVE_POOL_SIZING_POLICY.equivalenceCriteria,
        guidanceRange: null,
        universalFixedMinimum: false,
        poolStatus: 'insufficient',
        reasonCodes: ['invalid_instrument_id'],
        antiRepetitionScope: ADAPTIVE_POOL_SIZING_POLICY.antiRepetitionScope,
        freePracticeUnrestricted: true
      };
    }
    if (!policyClass) {
      return {
        policyVersion: ADAPTIVE_POOL_SIZING_POLICY.policyVersion,
        policyClass: null,
        instrumentId: instId,
        instrumentCapabilityProfile: ADAPTIVE_POOL_SIZING_POLICY.instrumentConstraints[instId],
        difficultyBand: diffBand,
        eligibleItemCount: 0,
        acceptedItemIds: [],
        rejectedItems: [],
        equivalenceCriteria: ADAPTIVE_POOL_SIZING_POLICY.equivalenceCriteria,
        guidanceRange: null,
        universalFixedMinimum: false,
        poolStatus: 'insufficient',
        reasonCodes: ['unsupported_task_type'],
        antiRepetitionScope: ADAPTIVE_POOL_SIZING_POLICY.antiRepetitionScope,
        freePracticeUnrestricted: true
      };
    }
    if (!diffBand) {
      return {
        policyVersion: ADAPTIVE_POOL_SIZING_POLICY.policyVersion,
        policyClass,
        instrumentId: instId,
        instrumentCapabilityProfile: ADAPTIVE_POOL_SIZING_POLICY.instrumentConstraints[instId],
        difficultyBand: null,
        eligibleItemCount: 0,
        acceptedItemIds: [],
        rejectedItems: [],
        equivalenceCriteria: ADAPTIVE_POOL_SIZING_POLICY.equivalenceCriteria,
        guidanceRange: null,
        universalFixedMinimum: false,
        poolStatus: 'insufficient',
        reasonCodes: ['invalid_or_missing_difficulty_band'],
        antiRepetitionScope: ADAPTIVE_POOL_SIZING_POLICY.antiRepetitionScope,
        freePracticeUnrestricted: true
      };
    }

    const cap = ADAPTIVE_POOL_SIZING_POLICY.instrumentConstraints[instId];
    const baseRule = ADAPTIVE_POOL_SIZING_POLICY.byTaskType[policyClass];
    const rawTaskLower = String(p.taskType || '').trim().toLowerCase();

    // Instrument-specific modality gate: Bass NEVER resolves polyphonic chord pools
    if (instId === 'bass' && ['chord_progression', 'chord_and_rhythm', 'chord', 'chord_or_rhythm_competency'].includes(rawTaskLower)) {
      return {
        policyVersion: ADAPTIVE_POOL_SIZING_POLICY.policyVersion,
        policyClass,
        instrumentId: instId,
        instrumentCapabilityProfile: cap,
        difficultyBand: diffBand,
        eligibleItemCount: 0,
        acceptedItemIds: [],
        rejectedItems: (Array.isArray(p.eligibleItems) ? p.eligibleItems : []).map((it, idx) => ({
          id: (it && (it.id || it.taskId)) || `item_${idx}`,
          reason: 'bass_monophonic_only_no_polyphonic_chords'
        })),
        equivalenceCriteria: ADAPTIVE_POOL_SIZING_POLICY.equivalenceCriteria,
        guidanceRange: { min: baseRule.guidanceMin, max: baseRule.guidanceMax, isGuidanceOnly: true },
        universalFixedMinimum: false,
        poolStatus: 'insufficient',
        reasonCodes: ['bass_monophonic_only_no_polyphonic_chords'],
        antiRepetitionScope: ADAPTIVE_POOL_SIZING_POLICY.antiRepetitionScope,
        freePracticeUnrestricted: true
      };
    }

    // Difficulty-calibrated guidance (foundation/canonical stays compact; no universal 5-item minimum)
    let guidanceMin = baseRule.guidanceMin;
    let guidanceMax = baseRule.guidanceMax;
    if (policyClass === 'chord_or_rhythm_competency' && diffBand === 'foundation') {
      guidanceMin = 2;
      guidanceMax = 2;
    } else if (policyClass === 'milestone_capstone' && (instId === 'harmonica' && (diffBand === 'proficient' || diffBand === 'advanced'))) {
      // C-diatonic harmonica has narrower native repertoire at higher difficulty bands
      guidanceMin = 1;
      guidanceMax = 3;
      reasonCodes.push('harmonica_diatonic_band_adjustment');
    }

    // M3.3C.1: Executable competency-equivalence enforcement
    const inputItems = Array.isArray(p.eligibleItems) ? p.eligibleItems : [];
    const acceptedItemIds = [];
    const rejectedItems = [];

    // Explicit caller anchor overrides (optional; otherwise anchored deterministically on first valid item)
    let anchor = {
      competencyIntent: (typeof p.competencyIntent === 'string' && p.competencyIntent.trim()) ? p.competencyIntent.trim().toLowerCase() : null,
      rubricId: (typeof p.rubricId === 'string' && p.rubricId.trim()) ? p.rubricId.trim() : null,
      targetType: (typeof p.targetType === 'string' && p.targetType.trim()) ? p.targetType.trim().toLowerCase() : null,
      responseType: (typeof p.responseType === 'string' && p.responseType.trim()) ? p.responseType.trim().toLowerCase() : null,
      difficultyBand: diffBand
    };
    let anchorLocked = Boolean(anchor.competencyIntent || anchor.rubricId || anchor.targetType || anchor.responseType);

    for (let i = 0; i < inputItems.length; i++) {
      const it = inputItems[i];
      if (!it || typeof it !== 'object') {
        rejectedItems.push({ id: `item_${i}`, reason: 'malformed_item' });
        continue;
      }
      const itemId = String(it.id || it.taskId || `item_${i}`);

      // 1. Rights-dependent song capstones remain inactive pending M6.8/M6.9
      const isSongCapstone = Boolean(it.isSongCapstone || it.songKey || it.assessmentSource === 'legacy_song_milestone');
      if (isSongCapstone && !FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT.active) {
        rejectedItems.push({ id: itemId, reason: 'song_capstone_adapter_inactive_pending_m6_8_m6_9' });
        continue;
      }

      // 2. R2: Candidate difficulty MUST come from authoritative candidate metadata (NEVER borrow requested diffBand)
      const hasDiffBand = it.difficultyBand !== undefined && it.difficultyBand !== null && it.difficultyBand !== '';
      const hasUnit = it.unit !== undefined && it.unit !== null && it.unit !== '';
      const hasLevel = it.level !== undefined && it.level !== null && it.level !== '';
      if (!hasDiffBand && !hasUnit && !hasLevel) {
        rejectedItems.push({ id: itemId, reason: EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_MISSING });
        continue;
      }
      const rawItemDiff = hasDiffBand ? it.difficultyBand : (hasUnit ? it.unit : it.level);
      const itemBand = normalizeDifficultyBand(rawItemDiff);
      if (!itemBand) {
        rejectedItems.push({ id: itemId, reason: EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_INVALID });
        continue;
      }
      if (itemBand !== diffBand) {
        rejectedItems.push({ id: itemId, reason: EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_BAND_MISMATCH });
        continue;
      }

      // 3. Normalize via authoritative contract & enforce instrument modality
      const spec = normalizeDrillToTaskSpec(instId, it);
      if (instId === 'bass' && (spec.candidateChords && spec.candidateChords.length > 0 || it.forcePolyphonicChord === true)) {
        rejectedItems.push({ id: itemId, reason: EQUIVALENCE_REJECTION_REASONS.INSTRUMENT_MODALITY_UNSUPPORTED });
        continue;
      }
      if (!spec.qualifiesForMastery) {
        const modReason = spec.nonQualifyingReason || EQUIVALENCE_REJECTION_REASONS.INSTRUMENT_MODALITY_UNSUPPORTED;
        rejectedItems.push({ id: itemId, reason: modReason });
        continue;
      }

      // 3b. R1: Enforce requested task-type compatibility BEFORE anchor selection or acceptance
      // (Explicit caller anchor fields cannot bypass requested-task-type compatibility.)
      if (!isCandidateCompatibleWithRequestedTaskType(rawTaskLower, spec.taskType)) {
        rejectedItems.push({ id: itemId, reason: EQUIVALENCE_REJECTION_REASONS.REQUESTED_TASK_TYPE_MISMATCH });
        continue;
      }

      // 4. Derive canonical equivalence signature reusing existing repo rubric/dimension/target IDs
      const sig = deriveItemEquivalenceSignature(instId, it, spec, itemBand);
      if (!sig.competencyIntent || !sig.rubricId || !sig.targetType || !sig.responseType) {
        rejectedItems.push({ id: itemId, reason: 'incomplete_equivalence_metadata' });
        continue;
      }

      // Lock anchor on first valid item if caller did not pre-specify all anchor fields
      if (!anchorLocked) {
        anchor = {
          competencyIntent: sig.competencyIntent,
          rubricId: sig.rubricId,
          targetType: sig.targetType,
          responseType: sig.responseType,
          difficultyBand: diffBand
        };
        anchorLocked = true;
      } else {
        // Fill any unspecified anchor fields from first matching item only after checking specified fields
        if (anchor.competencyIntent && sig.competencyIntent !== anchor.competencyIntent) {
          rejectedItems.push({ id: itemId, reason: 'competency_intent_mismatch' });
          continue;
        }
        if (anchor.rubricId && sig.rubricId !== anchor.rubricId) {
          rejectedItems.push({ id: itemId, reason: 'rubric_incompatible' });
          continue;
        }
        if (anchor.targetType && sig.targetType !== anchor.targetType) {
          rejectedItems.push({ id: itemId, reason: 'target_type_mismatch' });
          continue;
        }
        if (anchor.responseType && sig.responseType !== anchor.responseType) {
          rejectedItems.push({ id: itemId, reason: 'response_type_mismatch' });
          continue;
        }
        if (!anchor.competencyIntent) anchor.competencyIntent = sig.competencyIntent;
        if (!anchor.rubricId) anchor.rubricId = sig.rubricId;
        if (!anchor.targetType) anchor.targetType = sig.targetType;
        if (!anchor.responseType) anchor.responseType = sig.responseType;
      }

      acceptedItemIds.push(itemId);
    }

    const equivalenceAnchor = anchorLocked
      ? {
          equivalenceKey: `${instId}|${anchor.competencyIntent || '*'}|${anchor.rubricId || '*'}|${anchor.targetType || '*'}|${anchor.responseType || '*'}|${diffBand}`,
          competencyIntent: anchor.competencyIntent,
          rubricId: anchor.rubricId,
          targetType: anchor.targetType,
          responseType: anchor.responseType,
          difficultyBand: diffBand
        }
      : null;

    const count = acceptedItemIds.length;
    let poolStatus = 'insufficient';
    if (count === 0) {
      poolStatus = 'insufficient';
      reasonCodes.push('no_valid_eligible_items');
      if (rejectedItems.some((r) => r.reason === 'song_capstone_adapter_inactive_pending_m6_8_m6_9')) {
        reasonCodes.push('rights_cleared_song_capstones_inactive');
      }
      if (rejectedItems.some((r) => r.reason === 'competency_intent_mismatch')) {
        reasonCodes.push('competency_intent_mismatch');
      }
      if (rejectedItems.some((r) => r.reason === 'rubric_incompatible')) {
        reasonCodes.push('rubric_incompatible');
      }
      const orderedAgg = [
        EQUIVALENCE_REJECTION_REASONS.REQUESTED_TASK_TYPE_MISMATCH,
        EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_MISSING,
        EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_METADATA_INVALID,
        EQUIVALENCE_REJECTION_REASONS.DIFFICULTY_BAND_MISMATCH,
        EQUIVALENCE_REJECTION_REASONS.INSTRUMENT_MODALITY_UNSUPPORTED,
        EQUIVALENCE_REJECTION_REASONS.TARGET_TYPE_MISMATCH,
        EQUIVALENCE_REJECTION_REASONS.RESPONSE_TYPE_MISMATCH
      ];
      orderedAgg.forEach((rc) => {
        if (rejectedItems.some((r) => r.reason === rc) && !reasonCodes.includes(rc)) {
          reasonCodes.push(rc);
        }
      });
    } else if (count < guidanceMin) {
      poolStatus = 'limited_but_valid';
      reasonCodes.push('below_guidance_range_not_padded');
    } else {
      poolStatus = 'sufficient';
      reasonCodes.push('meets_guidance_range');
    }

    const dedupReasonCodes = Array.from(new Set(reasonCodes));

    return {
      policyVersion: 'm3.3c.1-r1-v4',
      policyClass,
      instrumentId: instId,
      instrumentCapabilityProfile: cap,
      difficultyBand: diffBand,
      difficultyBandMeta: ADAPTIVE_DIFFICULTY_BANDS[diffBand],
      equivalenceAnchor,
      eligibleItemCount: count,
      acceptedItemIds,
      rejectedItems,
      equivalenceCriteria: ADAPTIVE_POOL_SIZING_POLICY.equivalenceCriteria,
      guidanceRange: { min: guidanceMin, max: guidanceMax, isGuidanceOnly: true },
      universalFixedMinimum: false,
      poolStatus,
      reasonCodes: dedupReasonCodes,
      antiRepetitionScope: ADAPTIVE_POOL_SIZING_POLICY.antiRepetitionScope,
      freePracticeUnrestricted: true
    };
  }

  // M3.3B (B6 / DEC-M3-06): Explicit instrumentApplicability enum (taxonomy only, never implies rights clearance)
  const INSTRUMENT_APPLICABILITY_STATUSES = Object.freeze({
    CHORD_CHART_SUPPORTED: 'chord_chart_supported',
    ADAPTABLE_UNARRANGED: 'adaptable_unarranged',
    NOT_CURRENTLY_SUPPORTED: 'not_currently_supported'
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

  // M3.3A (A1): Supported sight-reading string modes & strict classifier
  const SUPPORTED_SIGHT_READING_MODES = Object.freeze(['staff', 'symbols']);

  function classifySightReadingMode(raw) {
    if (raw === undefined || raw === null || raw === false || raw === '') {
      return { isSightReading: false, supported: false, mode: null, malformed: false };
    }
    if (typeof raw === 'string') {
      const norm = raw.trim().toLowerCase();
      if (SUPPORTED_SIGHT_READING_MODES.includes(norm)) {
        return { isSightReading: true, supported: true, mode: norm, malformed: false };
      }
      return { isSightReading: true, supported: false, mode: null, malformed: true };
    }
    // Boolean true or any non-string value is treated as sight-reading but unsupported/malformed for string-mode routing
    return { isSightReading: true, supported: false, mode: null, malformed: true };
  }

  // M3.3A (A5 / DEC-M3-05): Bounded non-audio notation/theory allowlist & rubrics
  // Strictly separate from audio_independent; NEVER counts toward audio mastery or retention.
  const NON_AUDIO_TASK_ALLOWLIST = Object.freeze({
    staff: Object.freeze({
      rubricId: 'non_audio_notation_staff_v1',
      rubricVersion: ACTIVE_RUBRIC_VERSION,
      evidenceClass: EVIDENCE_CLASSES.NON_AUDIO_TASK,
      taskCategory: 'notation_staff_reading',
      passScore: 80,
      dimensions: Object.freeze(['musical_understanding']),
      countsForAudioMastery: false,
      countsForAudioRetention: false,
      provesInstrumentPerformance: false,
      rationale: 'Deterministic non-audio staff notation reading check; does not prove instrument playing proficiency.'
    }),
    symbols: Object.freeze({
      rubricId: 'non_audio_notation_symbols_v1',
      rubricVersion: ACTIVE_RUBRIC_VERSION,
      evidenceClass: EVIDENCE_CLASSES.NON_AUDIO_TASK,
      taskCategory: 'notation_symbols_theory',
      passScore: 80,
      dimensions: Object.freeze(['musical_understanding']),
      countsForAudioMastery: false,
      countsForAudioRetention: false,
      provesInstrumentPerformance: false,
      rationale: 'Deterministic non-audio music symbols/key-signature theory check; does not prove instrument playing proficiency.'
    }),
    music_theory_quiz: Object.freeze({
      rubricId: 'non_audio_theory_quiz_v1',
      rubricVersion: ACTIVE_RUBRIC_VERSION,
      evidenceClass: EVIDENCE_CLASSES.NON_AUDIO_TASK,
      taskCategory: 'music_theory_quiz',
      passScore: 80,
      dimensions: Object.freeze(['musical_understanding']),
      countsForAudioMastery: false,
      countsForAudioRetention: false,
      provesInstrumentPerformance: false,
      rationale: 'Deterministic non-audio music theory check; does not prove instrument playing proficiency.'
    })
  });

  function resolveNonAudioTaskRubric(instrumentId, drillOrTask) {
    if (!drillOrTask || typeof drillOrTask !== 'object') return null;
    if (drillOrTask.uncalibrated === true) return null;
    const sr = classifySightReadingMode(drillOrTask.sightReadingMode);
    if (sr.isSightReading) {
      if (!sr.supported) return null; // Fail closed on malformed/boolean sightReadingMode
      return NON_AUDIO_TASK_ALLOWLIST[sr.mode] || null;
    }
    if (typeof drillOrTask.nonAudioTaskType === 'string') {
      const key = drillOrTask.nonAudioTaskType.trim().toLowerCase();
      if (Object.prototype.hasOwnProperty.call(NON_AUDIO_TASK_ALLOWLIST, key)) {
        return NON_AUDIO_TASK_ALLOWLIST[key];
      }
      return null;
    }
    return null;
  }

  // M3.3A (A2 / DEC-M3-02): Original QCoach milestone assessment exercises (rights-free)
  // Song-based milestone capstones remain fail-closed pending M6.8/M6.9 rights clearance & arrangements.
  const ORIGINAL_MILESTONE_ASSESSMENT_TASKS = Object.freeze({
    ukulele: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-uke-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: Open Worship Cadence (C–Am–F–G)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'Am', 'Am', 'F', 'F', 'G', 'C'], meter: '4/4', strumCode: 'dn4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-uke-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: 3/4 Waltz Cadence (C–G–F–C)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'G', 'G', 'F', 'F', 'G', 'C'], meter: '3/4', strumCode: 'wlz3', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-uke-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Minor & Key of G Flow', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G', 'D', 'Em', 'C', 'Dm', 'Em', 'G7', 'C'], meter: '4/4', strumCode: 'bal4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-uke-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Dadra Groove Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'F', 'G', 'Am', 'F', 'G', 'C'], meter: '6/8', strumCode: 'rol6', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-uke-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Key of D Barre Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'D'], meter: '4/4', strumCode: 'flk4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-uke-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: Multi-Key Transposition Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'G', 'D', 'Em', 'C'], meter: '4/4', strumCode: 'isl4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-uke-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: 3/4 Dynamic Arranger Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'C'], meter: '3/4', strumCode: 'rif3', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-uke-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Extended Voicing & Modulation Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6', 'D', 'A7', 'D', 'G'], meter: '4/4', strumCode: 'bal4', bpm: 84 })
    }),
    guitar: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-gtr-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: Open Guitar Cadence (Em–G–C–D)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['Em', 'Em', 'G', 'G', 'C', 'C', 'D', 'G'], meter: '4/4', strumCode: 'dn4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-gtr-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: 3/4 Acoustic Waltz (G–C–D–G)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G', 'G', 'C', 'C', 'D', 'D', 'C', 'G'], meter: '3/4', strumCode: 'wlz3', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-gtr-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Keys of G & D Island Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G', 'D', 'Em', 'C', 'D', 'A', 'G7', 'C'], meter: '4/4', strumCode: 'isl4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-gtr-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Barre-Ready Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'F', 'G', 'Am', 'F', 'G', 'C', 'C'], meter: '6/8', strumCode: 'rol6', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-gtr-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Key of D Barre Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['D', 'A', 'Bm', 'G', 'D', 'A', 'Bm', 'D'], meter: '4/4', strumCode: 'flk4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-gtr-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: 3-Key Acoustic Transposition', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'G', 'D', 'Em', 'C'], meter: '4/4', strumCode: 'isl4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-gtr-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: 3/4 Concert Arranger Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'C'], meter: '3/4', strumCode: 'rif3', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-gtr-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Extended Voicing & Modulation', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6', 'D', 'A7', 'D', 'G'], meter: '4/4', strumCode: 'bal4', bpm: 84 })
    }),
    piano: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-pno-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: White-Key Triad Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'Am', 'Am', 'F', 'F', 'G', 'C'], meter: '4/4', strumCode: 'dn4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-pno-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: 3/4 Close-Position Voice-Leading', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'G', 'G', 'F', 'F', 'G', 'C'], meter: '3/4', strumCode: 'wlz3', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-pno-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Sharp Keys & Minor Triads', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G', 'D', 'Em', 'C', 'Dm', 'Em', 'G7', 'C'], meter: '4/4', strumCode: 'bal4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-pno-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Dominant Turnaround', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G7', 'C', 'E7', 'Am', 'F', 'G', 'C', 'C'], meter: '6/8', strumCode: 'rol6', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-pno-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Flat & Sharp Key Comping', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['D', 'A', 'Bm', 'G', 'Bb', 'F', 'C', 'F'], meter: '4/4', strumCode: 'flk4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-pno-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: Live 3-Key Cadence Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'G', 'D', 'Em', 'C'], meter: '4/4', strumCode: 'isl4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-pno-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: 3/4 Worship Arranger Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'C'], meter: '3/4', strumCode: 'rif3', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-pno-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Extended Voicing & Modulation', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6', 'D', 'A7', 'D', 'G'], meter: '4/4', strumCode: 'bal4', bpm: 84 })
    }),
    bass: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-bss-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: Open Root Pocket (C2–A1–F1–G1)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C2', 'A1', 'F1', 'G1', 'C2'], meter: '4/4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-bss-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: Root–Fifth Walk (C2–G1–F1–C2)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C2', 'G1', 'F1', 'G1', 'C2'], meter: '3/4', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-bss-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Key of G Monophonic Bassline', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['G1', 'D2', 'E1', 'C2', 'G1'], meter: '4/4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-bss-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Pocket Bassline', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C2', 'F1', 'G1', 'A1', 'F1', 'G1', 'C2'], meter: '6/8', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-bss-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Key of D Box-Shape Bassline', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['D2', 'A1', 'B1', 'G1', 'D2'], meter: '4/4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-bss-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: Walking Passing-Tone Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['G1', 'A1', 'B1', 'C2', 'D2', 'E2', 'D2', 'G1'], meter: '4/4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-bss-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: Upper-Register Melodic Bass Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C2', 'E2', 'G2', 'A2', 'G2', 'F2', 'D2', 'C2'], meter: '3/4', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-bss-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Maestro Modulating Bassline', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C2', 'G1', 'A1', 'D2', 'A1', 'D2', 'G1', 'C2'], meter: '4/4', bpm: 84 })
    }),
    harmonica: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-hca-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: Diatonic Middle-Octave Purity (C5–D5–E5–G5)', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'D5', 'E5', 'G5', 'C5'], meter: '4/4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-hca-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: 3/4 Diatonic Hymn Phrase', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'E5', 'G5', 'F5', 'E5', 'D5', 'C5'], meter: '3/4', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-hca-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Pentatonic Worship Melody', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'D5', 'E5', 'G5', 'A5', 'G5', 'E5', 'C5'], meter: '4/4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-hca-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Diatonic Breath Phrase', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'E5', 'F5', 'G5', 'A5', 'G5', 'C5'], meter: '6/8', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-hca-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Upper-Register Diatonic Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['G5', 'A5', 'B5', 'C6', 'B5', 'A5', 'G5'], meter: '4/4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-hca-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: Diatonic Arpeggio Flow', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'E5', 'G5', 'C6', 'G5', 'E5', 'C5'], meter: '4/4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-hca-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: 3/4 Lyrical Diatonic Fill', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'], meter: '3/4', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-hca-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Full-Octave Diatonic Capstone', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', playMode: 'scale', expectedSequence: ['C5', 'E5', 'G5', 'A5', 'C6', 'B5', 'A5', 'G5', 'E5', 'C5'], meter: '4/4', bpm: 84 })
    }),
    harmonium: Object.freeze({
      'mile-1': Object.freeze({ id: 'orig-hrm-mile-1', milestoneId: 'mile-1', unit: 1, level: 'Novice', title: 'Unit 1 Original Etude: Open Reed Worship Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'Am', 'Am', 'F', 'F', 'G', 'C'], meter: '4/4', strumCode: 'dn4', bpm: 72 }),
      'mile-2': Object.freeze({ id: 'orig-hrm-mile-2', milestoneId: 'mile-2', unit: 2, level: 'Apprentice', title: 'Unit 2 Original Etude: 3/4 Hymn Voice-Leading', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'G', 'G', 'F', 'F', 'G', 'C'], meter: '3/4', strumCode: 'wlz3', bpm: 74 }),
      'mile-3': Object.freeze({ id: 'orig-hrm-mile-3', milestoneId: 'mile-3', unit: 3, level: 'Rhythm Player', title: 'Unit 3 Original Etude: Minor Bhajan & Sharp Keys', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['G', 'D', 'Em', 'C', 'Dm', 'Em', 'G7', 'C'], meter: '4/4', strumCode: 'bal4', bpm: 76 }),
      'mile-4': Object.freeze({ id: 'orig-hrm-mile-4', milestoneId: 'mile-4', unit: 4, level: 'Groove Specialist', title: 'Unit 4 Original Etude: 6/8 Dadra Bhajan Comping', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'C', 'F', 'G', 'Am', 'F', 'G', 'C'], meter: '6/8', strumCode: 'rol6', bpm: 80 }),
      'mile-5': Object.freeze({ id: 'orig-hrm-mile-5', milestoneId: 'mile-5', unit: 5, level: 'Band Player', title: 'Unit 5 Original Etude: Flat & Sharp Reed Cadence', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['D', 'A', 'Bm', 'G', 'Bb', 'F', 'C', 'F'], meter: '4/4', strumCode: 'flk4', bpm: 80 }),
      'mile-6': Object.freeze({ id: 'orig-hrm-mile-6', milestoneId: 'mile-6', unit: 6, level: 'Worship Leader', title: 'Unit 6 Original Etude: 3-Key Accompaniment Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'G', 'D', 'Em', 'C'], meter: '4/4', strumCode: 'isl4', bpm: 82 }),
      'mile-7': Object.freeze({ id: 'orig-hrm-mile-7', milestoneId: 'mile-7', unit: 7, level: 'Worship Arranger', title: 'Unit 7 Original Etude: 3/4 Bhajan Arranger Study', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['C', 'G', 'Am', 'F', 'Dm', 'Em', 'G7', 'C'], meter: '3/4', strumCode: 'rif3', bpm: 78 }),
      'mile-8': Object.freeze({ id: 'orig-hrm-mile-8', milestoneId: 'mile-8', unit: 8, level: 'Maestro', title: 'Unit 8 Original Etude: Extended Reed Voicing & Modulation', assessmentSource: 'qcoach_original_exercise', rightsStatus: 'qcoach_original', chords: ['Cmaj7', 'Am7', 'Fmaj7', 'G6', 'D', 'A7', 'D', 'G'], meter: '4/4', strumCode: 'bal4', bpm: 84 })
    })
  });

  function getOriginalMilestoneTask(instrumentId, milestoneId) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const map = ORIGINAL_MILESTONE_ASSESSMENT_TASKS[id];
    if (!map || !milestoneId) return null;
    return map[String(milestoneId).trim()] || null;
  }

  // Documented future adapter stub for M6.8/M6.9 — INACTIVE / fail-closed in M3.3
  const FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT = Object.freeze({
    contractVersion: 'm3.3a-stub-v1',
    active: false,
    requiredClearanceGate: 'M6.8_M6.9',
    evaluate: function () {
      return {
        eligible: false,
        reason: 'song_capstone_adapter_inactive_pending_m6_8_m6_9'
      };
    }
  });

  // M3.3A (A3): Competency task-diversity policy
  function getCompetencyDiversityPolicy(bundleId, instrumentId) {
    const canon = findCanonicalRubricById(bundleId, instrumentId);
    if (!canon) {
      return {
        bundleId: bundleId || null,
        isBroadRubricBundle: false,
        minDistinctTasksForMastery: 1,
        requiredDimensions: []
      };
    }
    return {
      bundleId: canon.rubricId,
      isBroadRubricBundle: true,
      minDistinctTasksForMastery: 2,
      requiredDimensions: Array.isArray(canon.dimensions) ? canon.dimensions.slice() : []
    };
  }

  function isTaskRelevantToCompetencyBundle(bundleId, attempt, instrumentId) {
    if (!attempt || typeof attempt !== 'object') return { relevant: false, reason: 'missing_attempt' };
    const canon = findCanonicalRubricById(bundleId, instrumentId || attempt.instrumentId);
    if (!canon) {
      // Non-rubric custom/unit bundle: accept when bundleId matches or no mismatch exists
      return { relevant: true, reason: 'custom_bundle' };
    }
    if (attempt.evidenceClass === EVIDENCE_CLASSES.NON_AUDIO_TASK || attempt.evidenceClass === EVIDENCE_CLASSES.SELF_CHECK) {
      return { relevant: false, reason: 'non_audio_cannot_satisfy_audio_bundle' };
    }
    if (attempt.rubricId && attempt.rubricId !== canon.rubricId) {
      return { relevant: false, reason: 'rubric_mismatch_for_bundle' };
    }
    const reqDims = Array.isArray(canon.dimensions) ? canon.dimensions : [];
    const attDims = Array.isArray(attempt.dimensions) ? attempt.dimensions : [];
    if (attDims.length > 0 && reqDims.length > 0) {
      const overlaps = attDims.some((d) => reqDims.includes(d));
      if (!overlaps) {
        return { relevant: false, reason: 'dimension_mismatch_for_bundle' };
      }
    }
    return { relevant: true, reason: 'competency_matched' };
  }

  // M3.3A (A6 / GAP-12): Deterministic rubric-aligned reporting thresholds (read-only reporting; thresholds unchanged)
  function resolveDimensionReportingThresholds(instrumentId, dimId, opts) {
    const o = opts || {};
    if (typeof o.latestPassScore === 'number' && Number.isFinite(o.latestPassScore)) {
      return {
        strengthThreshold: o.latestPassScore,
        gapThreshold: Math.max(0, o.latestPassScore - 10),
        source: 'attempt_rubric_pass_score'
      };
    }
    if (o.latestRubricId) {
      const r = findCanonicalRubricById(o.latestRubricId, instrumentId);
      if (r && typeof r.passScore === 'number') {
        return {
          strengthThreshold: r.passScore,
          gapThreshold: Math.max(0, r.passScore - 10),
          source: 'rubric_id_lookup'
        };
      }
    }
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const instRubrics = TASK_ASSESSMENT_RUBRICS[id];
    if (instRubrics && dimId) {
      const matching = Object.values(instRubrics).filter((r) =>
        r && Array.isArray(r.dimensions) && r.dimensions.includes(dimId) && typeof r.passScore === 'number'
      );
      if (matching.length > 0) {
        // Conservative deterministic aggregation when multiple rubrics map to the same dimension
        const passScore = Math.max(...matching.map((r) => r.passScore));
        return {
          strengthThreshold: passScore,
          gapThreshold: Math.max(0, passScore - 10),
          source: matching.length === 1 ? 'single_dimension_rubric' : 'multi_rubric_conservative_max'
        };
      }
    }
    return {
      strengthThreshold: null,
      gapThreshold: null,
      source: 'no_audio_rubric_for_dimension'
    };
  }

  function resolveTaskRubric(instrumentId, drillOrTask) {
    const id = typeof instrumentId === 'string' ? instrumentId.trim().toLowerCase() : '';
    const instRubrics = TASK_ASSESSMENT_RUBRICS[id];
    if (!instRubrics || !drillOrTask || typeof drillOrTask !== 'object') return null;

    if (drillOrTask.uncalibrated === true) {
      return null;
    }
    // M3.3A (A1 / GAP-05): Any sightReadingMode (valid string, boolean true, or malformed) NEVER resolves to an audio chord/melody rubric
    const sr = classifySightReadingMode(drillOrTask.sightReadingMode);
    if (sr.isSightReading) {
      return null;
    }
    if (typeof drillOrTask.nonAudioTaskType === 'string' && drillOrTask.nonAudioTaskType.trim()) {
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

    // M3.3A (A1 & A5): Sight-reading / bounded non-audio tasks never fall through into audio chord/melody mastery
    const srInfo = classifySightReadingMode(d.sightReadingMode);
    const nonAudioRubric = resolveNonAudioTaskRubric(id, d);
    if (srInfo.isSightReading || (typeof d.nonAudioTaskType === 'string' && d.nonAudioTaskType.trim())) {
      const resolvedTaskId = d.id || d.taskId || `${id}-non-audio-task`;
      const isSupported = Boolean(nonAudioRubric && (!srInfo.isSightReading || srInfo.supported));
      const notes = [];
      if (srInfo.malformed) {
        notes.push(`Unsupported or malformed sightReadingMode (${JSON.stringify(d.sightReadingMode)}); failed closed safely.`);
      } else if (isSupported) {
        notes.push(`Bounded non-audio notation/theory task (${nonAudioRubric.rubricId}); separate from audio_independent mastery.`);
      } else {
        notes.push('Unsupported non-audio task type; failed closed.');
      }
      return {
        taskId: resolvedTaskId,
        title: d.title || d.id || 'Notation / Theory Task',
        instrumentId: id,
        taskType: isSupported ? 'non_audio_notation' : 'unassessable_non_audio',
        sightReadingMode: srInfo.mode,
        sightReadingMalformed: srInfo.malformed,
        expectedChord: null,
        expectedChords: [],
        expectedProgression: null,
        expectedProgressionTarget: null,
        candidateChords: [],
        candidateVocabulary: buildCandidateChordVocabulary(id, [], { taskId: resolvedTaskId, taskType: 'non_audio_notation' }),
        unsupportedChords: [],
        candidateCoverageComplete: false,
        expectedNote: null,
        expectedHz: null,
        expectedSequence: null,
        pitchMetadataAvailable: false,
        sequenceMetadataAvailable: false,
        durationMetadataAvailable: false,
        metadataNotes: notes,
        bpm: null,
        meter: null,
        strumCode: null,
        splitBar: false,
        expectedBeatsMs: [],
        pitchRangeHz: bp ? bp.pitchRangeHz : { minHz: 60, maxHz: 1800 },
        capoFret: 0,
        tuning: undefined,
        notationMode: id === 'harmonium' ? (ctx.notationMode || d.notationMode || 'sargam_western') : undefined,
        rubric: null,
        rubricKey: null,
        nonAudioRubric: isSupported ? nonAudioRubric : null,
        qualifiesForMastery: false, // Non-audio NEVER qualifies for audio_independent mastery
        qualifiesForNonAudioOutcome: isSupported
      };
    }

    // M3.3A (A2 / DEC-M3-02): Fail closed for uncleared song milestones (never fabricate M3 mastery eligibility)
    const isSongMilestone = Boolean(
      (d.id && String(d.id).startsWith('mile-') && d.assessmentSource !== 'qcoach_original_exercise') ||
      d.isUnclearedSongMilestone === true ||
      (d.songKey && d.assessmentSource !== 'qcoach_original_exercise')
    );
    if (isSongMilestone) {
      const resolvedTaskId = d.id || d.taskId || `${id}-milestone`;
      const origAlternative = d.id ? getOriginalMilestoneTask(id, d.id) : null;
      return {
        taskId: resolvedTaskId,
        title: d.title || d.id || 'Milestone Song Assessment',
        instrumentId: id,
        taskType: 'song_milestone_uncleared',
        assessmentSource: 'legacy_song_milestone',
        expectedChord: null,
        expectedChords: [],
        expectedProgression: null,
        expectedProgressionTarget: null,
        candidateChords: [],
        candidateVocabulary: buildCandidateChordVocabulary(id, [], { taskId: resolvedTaskId, taskType: 'song_milestone_uncleared' }),
        unsupportedChords: [],
        candidateCoverageComplete: false,
        expectedNote: null,
        expectedHz: null,
        expectedSequence: null,
        pitchMetadataAvailable: false,
        sequenceMetadataAvailable: false,
        durationMetadataAvailable: false,
        metadataNotes: [
          'Uncleared or unarranged song milestone fails closed for M3 independent mastery (DEC-M3-02); legacy scorecard unaffected.',
          origAlternative ? `Original QCoach exercise alternative available: ${origAlternative.id}` : 'No original QCoach exercise mapped.'
        ],
        nonQualifyingReason: 'uncleared_or_unarranged_song_milestone',
        originalExerciseAlternativeId: origAlternative ? origAlternative.id : null,
        bpm: Number.isFinite(Number(d.bpm)) ? Number(d.bpm) : null,
        meter: null,
        strumCode: null,
        splitBar: false,
        expectedBeatsMs: [],
        pitchRangeHz: bp ? bp.pitchRangeHz : { minHz: 60, maxHz: 1800 },
        capoFret: id === 'guitar' ? (Number(ctx.capoFret || d.capoFret) || 0) : 0,
        tuning: id === 'guitar' ? (ctx.tuning || d.tuning || 'standard') : undefined,
        notationMode: id === 'harmonium' ? (ctx.notationMode || d.notationMode || 'sargam_western') : undefined,
        rubric: null,
        rubricKey: null,
        nonAudioRubric: null,
        qualifiesForMastery: false,
        qualifiesForNonAudioOutcome: false
      };
    }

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
    ADAPTIVE_DIFFICULTY_BANDS,
    ADAPTIVE_POOL_SIZING_POLICY,
    normalizeDifficultyBand,
    mapTaskTypeToPolicyClass,
    EQUIVALENCE_REJECTION_REASONS,
    REQUESTED_TASK_TYPE_COMPATIBILITY,
    isCandidateCompatibleWithRequestedTaskType,
    deriveItemEquivalenceSignature,
    resolveAdaptivePoolPolicy,
    INSTRUMENT_APPLICABILITY_STATUSES,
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
    SUPPORTED_SIGHT_READING_MODES,
    classifySightReadingMode,
    NON_AUDIO_TASK_ALLOWLIST,
    resolveNonAudioTaskRubric,
    ORIGINAL_MILESTONE_ASSESSMENT_TASKS,
    getOriginalMilestoneTask,
    FUTURE_SONG_CAPSTONE_ADAPTER_CONTRACT,
    getCompetencyDiversityPolicy,
    isTaskRelevantToCompetencyBundle,
    resolveDimensionReportingThresholds,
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
