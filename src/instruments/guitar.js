/**
 * QCoach Studio — Acoustic Guitar Instrument Module (M1.3)
 * Standard 6-string tuning (E2-A2-D3-G3-B3-E4) with Capo support.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const GUITAR_CHORD_LIBRARY = {
    'C':     { frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0], notes: 'C3 · E3 · G3 · C4 · E4' },
    'Cmaj7': { frets: [-1, 3, 2, 0, 0, 0], fingers: [0, 3, 2, 0, 0, 0], notes: 'C3 · E3 · G3 · B3 · E4' },
    'C7':    { frets: [-1, 3, 2, 3, 1, 0], fingers: [0, 3, 2, 4, 1, 0], notes: 'C3 · E3 · Bb3 · C4 · E4' },
    'Cadd9': { frets: [-1, 3, 2, 0, 3, 3], fingers: [0, 2, 1, 0, 3, 4], notes: 'C3 · E3 · G3 · D4 · G4' },
    'G':     { frets: [3, 2, 0, 0, 0, 3],  fingers: [2, 1, 0, 0, 0, 3], notes: 'G2 · B2 · D3 · G3 · B3 · G4' },
    'G6':    { frets: [3, 2, 0, 0, 0, 0],  fingers: [2, 1, 0, 0, 0, 0], notes: 'G2 · B2 · D3 · G3 · B3 · E4' },
    'G7':    { frets: [3, 2, 0, 0, 0, 1],  fingers: [3, 2, 0, 0, 0, 1], notes: 'G2 · B2 · D3 · G3 · B3 · F4' },
    'Am':    { frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0], notes: 'A2 · E3 · A3 · C4 · E4' },
    'Am7':   { frets: [-1, 0, 2, 0, 1, 0], fingers: [0, 0, 2, 0, 1, 0], notes: 'A2 · E3 · G3 · C4 · E4' },
    'F':     { frets: [1, 3, 3, 2, 1, 1],  fingers: [1, 3, 4, 2, 1, 1], notes: 'F2 · C3 · F3 · A3 · C4 · F4' },
    'Fmaj7': { frets: [-1, -1, 3, 2, 1, 0], fingers: [0, 0, 3, 2, 1, 0], notes: 'F3 · A3 · C4 · E4' },
    'Dm':    { frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1], notes: 'D3 · A3 · D4 · F4' },
    'Dm7':   { frets: [-1, -1, 0, 2, 1, 1], fingers: [0, 0, 0, 2, 1, 1], notes: 'D3 · A3 · C4 · F4' },
    'Em':    { frets: [0, 2, 2, 0, 0, 0],  fingers: [0, 2, 3, 0, 0, 0], notes: 'E2 · B2 · E3 · G3 · B3 · E4' },
    'Em7':   { frets: [0, 2, 2, 0, 3, 0],  fingers: [0, 1, 2, 0, 3, 0], notes: 'E2 · B2 · E3 · G3 · D4 · E4' },
    'D':     { frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2], notes: 'D3 · A3 · D4 · F#4' },
    'D7':    { frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3], notes: 'D3 · A3 · C4 · F#4' },
    'Dsus4': { frets: [-1, -1, 0, 2, 3, 3], fingers: [0, 0, 0, 1, 2, 3], notes: 'D3 · A3 · D4 · G4' },
    'A':     { frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0], notes: 'A2 · E3 · A3 · C#4 · E4' },
    'A7':    { frets: [-1, 0, 2, 0, 2, 0], fingers: [0, 0, 1, 0, 2, 0], notes: 'A2 · E3 · G3 · C#4 · E4' },
    'E':     { frets: [0, 2, 2, 1, 0, 0],  fingers: [0, 2, 3, 1, 0, 0], notes: 'E2 · B2 · E3 · G#3 · B3 · E4' },
    'E7':    { frets: [0, 2, 0, 1, 0, 0],  fingers: [0, 2, 0, 1, 0, 0], notes: 'E2 · B2 · D3 · G#3 · B3 · E4' },
    'Bm':    { frets: [-1, 2, 4, 4, 3, 2], fingers: [0, 1, 3, 4, 2, 1], notes: 'B2 · F#3 · B3 · D4 · F#4' },
    'Bb':    { frets: [-1, 1, 3, 3, 3, 1], fingers: [0, 1, 2, 3, 4, 1], notes: 'Bb2 · F3 · Bb3 · D4 · F4' },
    'F#m':   { frets: [2, 4, 4, 2, 2, 2],  fingers: [1, 3, 4, 1, 1, 1], notes: 'F#2 · C#3 · F#3 · A3 · C#4 · F#4' }
  };

  const GUITAR_SCALE_WIRE_STEPS = [
    { note: 'C3', stringIdx: 1, stringName: 'A', stringLabel: 'String A (5th)', fret: 3, finger: 3 },
    { note: 'D3', stringIdx: 2, stringName: 'D', stringLabel: 'String D (4th)', fret: 0, finger: 0 },
    { note: 'E3', stringIdx: 2, stringName: 'D', stringLabel: 'String D (4th)', fret: 2, finger: 2 },
    { note: 'F3', stringIdx: 2, stringName: 'D', stringLabel: 'String D (4th)', fret: 3, finger: 3 },
    { note: 'G3', stringIdx: 3, stringName: 'G', stringLabel: 'String G (3rd)', fret: 0, finger: 0 },
    { note: 'A3', stringIdx: 3, stringName: 'G', stringLabel: 'String G (3rd)', fret: 2, finger: 2 },
    { note: 'B3', stringIdx: 4, stringName: 'B', stringLabel: 'String B (2nd)', fret: 0, finger: 0 },
    { note: 'C4', stringIdx: 4, stringName: 'B', stringLabel: 'String B (2nd)', fret: 1, finger: 1 }
  ];

  const GUITAR_TAB_SCALE_PATTERNS = {
    'drill-sc-cmaj': {
      label: 'Guitar C Major Scale (Open Position · A–D–G–B)',
      notes: [
        { s: 1, f: 3, note: 'C3', hz: 130.81 }, { s: 2, f: 0, note: 'D3', hz: 146.83 },
        { s: 2, f: 2, note: 'E3', hz: 164.81 }, { s: 2, f: 3, note: 'F3', hz: 174.61 },
        { s: 3, f: 0, note: 'G3', hz: 196.00 }, { s: 3, f: 2, note: 'A3', hz: 220.00 },
        { s: 4, f: 0, note: 'B3', hz: 246.94 }, { s: 4, f: 1, note: 'C4', hz: 261.63 }
      ]
    },
    'drill-sc-pent': {
      label: 'Guitar Worship Pentatonic (C–D–E–G–A–C–A–G)',
      notes: [
        { s: 1, f: 3, note: 'C3', hz: 130.81 }, { s: 2, f: 0, note: 'D3', hz: 146.83 },
        { s: 2, f: 2, note: 'E3', hz: 164.81 }, { s: 3, f: 0, note: 'G3', hz: 196.00 },
        { s: 3, f: 2, note: 'A3', hz: 220.00 }, { s: 4, f: 1, note: 'C4', hz: 261.63 },
        { s: 3, f: 2, note: 'A3', hz: 220.00 }, { s: 3, f: 0, note: 'G3', hz: 196.00 }
      ]
    }
  };

  const GUITAR_PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · Open Basics (Em & G)', desc: 'Play open E Minor and G Major cleanly across all 6 strings.', chords: ['Em', 'G'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · Worship Core (C & D)', desc: 'Play open C Major (mute Low E) and D Major (top 4 strings) cleanly.', chords: ['C', 'D'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Intermediate Keys (Am & Dm)', desc: 'Play open A Minor and D Minor cleanly with crisp bass notes.', chords: ['Am', 'Dm'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Barre Readiness (F & Bm)', desc: 'Play 6-string F Major barre and 5-string Bm barre cleanly.', chords: ['F', 'Bm'], unlockUnits: [1, 2, 3, 4] }
  ];

  const guitarModule = {
    id: 'guitar',
    label: 'Acoustic Guitar',
    shortLabel: 'Guitar',
    channelLabel: '🎸 Guitar',
    status: 'active',
    family: 'fretted',
    playingModel: 'strum_pick_6string',
    notationModel: 'chord_diagram_capo_and_tab',
    tuning: ['E2', 'A2', 'D3', 'G3', 'B3', 'E4'],
    openStringHz: [82.41, 110.00, 146.83, 196.00, 246.94, 329.63],
    tunerTargets: [
      { name: 'E2', hz: 82.41 },
      { name: 'A2', hz: 110.00 },
      { name: 'D3', hz: 146.83 },
      { name: 'G3', hz: 196.00 },
      { name: 'B3', hz: 246.94 },
      { name: 'E4', hz: 329.63 }
    ],
    minHz: 70,
    maxHz: 1200,
    syllabusUrl: './packs/syllabus_guitar.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    chordLibrary: GUITAR_CHORD_LIBRARY,
    scaleWireSteps: GUITAR_SCALE_WIRE_STEPS,
    tabScalePatterns: GUITAR_TAB_SCALE_PATTERNS,
    placementStages: GUITAR_PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['This Little Light of Mine', 'Jesus Loves Me', 'Bind Us Together', 'Kumbaya, My Lord', 'I Have Decided to Follow Jesus'],
      'mile-2': ['Amazing Grace (3/4 Waltz)', 'Table of Plenty', 'Abba, Father', 'Great Is Thy Faithfulness', 'Holy God, We Praise Thy Name'],
      'mile-3': ['Here I Am, Lord', 'What a Friend We Have in Jesus', 'Come, Thou Fount of Every Blessing', 'The Lord Is My Hope', 'Away in a Manger'],
      'mile-4': ['In Christ Alone', 'Khrist Guru Mauli', 'Prabhu Tu Maza Rakshanhar', 'Yeshu Maza Raja (Yeshu Maza Prabhu)', 'Dhanyavad Prabhu (Kiti Karu Tujhe)'],
      'mile-5': ['Seek Ye First', 'Christ Be Our Light', 'Mary, Did You Know?', 'Abide With Me', 'Shout to the Lord']
    },
    capabilities: {
      supportsTuner: true,
      supportsHighLowG: false,
      supportsCapo: true,
      supportsSargam: false,
      supportsTabHighway: true,
      supportsStrumPick: true
    },
    getChordData(chordName) {
      const base = String(chordName || 'C').replace(/(maj7|m7|7|6)$/, '');
      return GUITAR_CHORD_LIBRARY[chordName] || GUITAR_CHORD_LIBRARY[base] || GUITAR_CHORD_LIBRARY['C'];
    },
    getStageSyncProfile() {
      return null; // Uses standard strumming/picking stage engine
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.guitar = guitarModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = guitarModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
