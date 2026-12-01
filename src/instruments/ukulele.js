/**
 * QCoach Studio — Concert Ukulele Instrument Module (M1.3)
 * Standard Re-entrant Tuning (G4-C4-E4-A4, with optional Low-G G3 mode).
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const CHORD_LIBRARY = {
    'C':     { frets: [0, 0, 0, 3], fingers: [0, 0, 0, 3], notes: 'G4 · C4 · E4 · C5' },
    'Cmaj7': { frets: [0, 0, 0, 2], fingers: [0, 0, 0, 2], notes: 'G4 · C4 · E4 · B4' },
    'C7':    { frets: [0, 0, 0, 1], fingers: [0, 0, 0, 1], notes: 'G4 · C4 · E4 · Bb4' },
    'G':     { frets: [0, 2, 3, 2], fingers: [0, 1, 3, 2], notes: 'G4 · D4 · G4 · B4' },
    'G6':    { frets: [0, 2, 0, 2], fingers: [0, 1, 0, 2], notes: 'G4 · D4 · E4 · B4' },
    'G7':    { frets: [0, 2, 1, 2], fingers: [0, 2, 1, 3], notes: 'G4 · D4 · F4 · B4' },
    'Am':    { frets: [2, 0, 0, 0], fingers: [2, 0, 0, 0], notes: 'A4 · C4 · E4 · A4' },
    'Am7':   { frets: [0, 0, 0, 0], fingers: [0, 0, 0, 0], notes: 'G4 · C4 · E4 · A4' },
    'F':     { frets: [2, 0, 1, 0], fingers: [2, 0, 1, 0], notes: 'A4 · C4 · F4 · A4' },
    'Fmaj7': { frets: [2, 4, 1, 3], fingers: [2, 4, 1, 3], notes: 'A4 · E4 · F4 · C5' },
    'Dm':    { frets: [2, 2, 1, 0], fingers: [2, 3, 1, 0], notes: 'A4 · D4 · F4 · A4' },
    'Dm7':   { frets: [2, 2, 1, 3], fingers: [2, 3, 1, 4], notes: 'A4 · D4 · F4 · C5' },
    'Em':    { frets: [0, 4, 3, 2], fingers: [0, 3, 2, 1], notes: 'G4 · E4 · G4 · B4' },
    'Em7':   { frets: [0, 2, 0, 2], fingers: [0, 1, 0, 2], notes: 'G4 · D4 · E4 · B4' },
    'D':     { frets: [2, 2, 2, 0], fingers: [1, 2, 3, 0], notes: 'A4 · D4 · F#4 · A4' },
    'D7':    { frets: [2, 2, 2, 3], fingers: [1, 1, 1, 2], notes: 'A4 · D4 · F#4 · C5' },
    'A':     { frets: [2, 1, 0, 0], fingers: [2, 1, 0, 0], notes: 'A4 · C#4 · E4 · A4' },
    'A7':    { frets: [0, 1, 0, 0], fingers: [0, 1, 0, 0], notes: 'G4 · C#4 · E4 · A4' },
    'E7':    { frets: [1, 2, 0, 2], fingers: [1, 2, 0, 3], notes: 'G#4 · D4 · E4 · B4' },
    'Bm':    { frets: [4, 2, 2, 2], fingers: [3, 1, 1, 1], notes: 'B4 · D4 · F#4 · B4' },
    'Bb':    { frets: [3, 2, 1, 1], fingers: [3, 2, 1, 1], notes: 'Bb4 · D4 · F4 · Bb4' }
  };

  const HIGH_CHORD_LIBRARY = {
    'C':     { frets: [5, 4, 3, 3], fingers: [3, 2, 1, 1], notes: 'C5 · E4 · G4 · C5 (High)' },
    'Cmaj7': { frets: [5, 4, 3, 2], fingers: [4, 3, 2, 1], notes: 'C5 · E4 · G4 · B4 (High)' },
    'C7':    { frets: [3, 4, 3, 3], fingers: [1, 2, 1, 1], notes: 'Bb4 · E4 · G4 · C5 (High)' },
    'G':     { frets: [4, 2, 3, 5], fingers: [3, 1, 2, 4], notes: 'B4 · D4 · G4 · D5 (High)' },
    'G6':    { frets: [4, 2, 3, 2], fingers: [3, 1, 2, 1], notes: 'B4 · D4 · G4 · B4 (High)' },
    'G7':    { frets: [4, 5, 3, 5], fingers: [2, 3, 1, 4], notes: 'B4 · F4 · G4 · D5 (High)' },
    'Am':    { frets: [2, 4, 5, 3], fingers: [1, 3, 4, 2], notes: 'A4 · E4 · A4 · C5 (High)' },
    'Am7':   { frets: [2, 4, 3, 3], fingers: [1, 3, 2, 2], notes: 'A4 · E4 · G4 · C5 (High)' },
    'F':     { frets: [5, 5, 5, 8], fingers: [1, 1, 1, 4], notes: 'C5 · F4 · A4 · F5 (High)' },
    'Fmaj7': { frets: [5, 5, 5, 7], fingers: [1, 1, 1, 3], notes: 'C5 · F4 · A4 · E5 (High)' },
    'Dm':    { frets: [2, 2, 5, 5], fingers: [1, 1, 3, 4], notes: 'A4 · D4 · A4 · D5 (High)' },
    'Em':    { frets: [4, 4, 3, 7], fingers: [2, 2, 1, 4], notes: 'B4 · E4 · G4 · E5 (High)' },
    'D':     { frets: [2, 2, 2, 5], fingers: [1, 1, 1, 4], notes: 'A4 · D4 · F#4 · D5 (High)' },
    'A':     { frets: [2, 1, 0, 4], fingers: [2, 1, 0, 4], notes: 'A4 · C#4 · E4 · C#5 (High)' }
  };

  const SCALE_WIRE_STEPS = [
    { note: 'C4', stringIdx: 1, stringName: 'C', stringLabel: 'String C (3rd)', fret: 0, finger: 0 },
    { note: 'D4', stringIdx: 1, stringName: 'C', stringLabel: 'String C (3rd)', fret: 2, finger: 2 },
    { note: 'E4', stringIdx: 2, stringName: 'E', stringLabel: 'String E (2nd)', fret: 0, finger: 0 },
    { note: 'F4', stringIdx: 2, stringName: 'E', stringLabel: 'String E (2nd)', fret: 1, finger: 1 },
    { note: 'G4', stringIdx: 2, stringName: 'E', stringLabel: 'String E (2nd)', fret: 3, finger: 3 },
    { note: 'A4', stringIdx: 3, stringName: 'A', stringLabel: 'String A (1st)', fret: 0, finger: 0 },
    { note: 'B4', stringIdx: 3, stringName: 'A', stringLabel: 'String A (1st)', fret: 2, finger: 2 },
    { note: 'C5', stringIdx: 3, stringName: 'A', stringLabel: 'String A (1st)', fret: 3, finger: 3 }
  ];

  const TAB_SCALE_PATTERNS = {
    'drill-sc-cmaj': {
      label: 'C Major Scale (Do–Re–Mi–Fa–So–La–Ti–Do)',
      notes: [
        { s: 1, f: 0, note: 'C4', hz: 261.63 }, { s: 1, f: 2, note: 'D4', hz: 293.66 },
        { s: 2, f: 0, note: 'E4', hz: 329.63 }, { s: 2, f: 1, note: 'F4', hz: 349.23 },
        { s: 2, f: 3, note: 'G4', hz: 392.00 }, { s: 3, f: 0, note: 'A4', hz: 440.00 },
        { s: 3, f: 2, note: 'B4', hz: 493.88 }, { s: 3, f: 3, note: 'C5', hz: 523.25 }
      ]
    },
    'drill-sc-pent': {
      label: 'Worship Pentatonic (C–D–E–G–A–C–A–G)',
      notes: [
        { s: 1, f: 0, note: 'C4', hz: 261.63 }, { s: 1, f: 2, note: 'D4', hz: 293.66 },
        { s: 2, f: 0, note: 'E4', hz: 329.63 }, { s: 2, f: 3, note: 'G4', hz: 392.00 },
        { s: 3, f: 0, note: 'A4', hz: 440.00 }, { s: 3, f: 3, note: 'C5', hz: 523.25 },
        { s: 3, f: 0, note: 'A4', hz: 440.00 }, { s: 2, f: 3, note: 'G4', hz: 392.00 }
      ]
    }
  };

  const PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · Open Basics (C & Am)', desc: 'Play C Major and A Minor cleanly with zero buzz.', chords: ['C', 'Am'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · Worship Core (F & G)', desc: 'Play F Major and the 3-finger G triangle smoothly.', chords: ['F', 'G'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Intermediate Keys (Dm & D)', desc: 'Play D Minor and stacked D Major cleanly.', chords: ['Dm', 'D'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Barre Readiness (Bb & Bm)', desc: 'Play partial-barre Bb and full-barre Bm cleanly.', chords: ['Bb', 'Bm'], unlockUnits: [1, 2, 3, 4] }
  ];

  const ukuleleModule = {
    id: 'ukulele',
    label: 'Concert Ukulele',
    shortLabel: 'Ukulele',
    channelLabel: '🎸 Ukulele',
    status: 'active',
    family: 'fretted',
    playingModel: 'strum_pick_reentrant',
    notationModel: 'chord_diagram_and_tab',
    tuning: ['G4', 'C4', 'E4', 'A4'],
    openStringHz: [392.00, 261.63, 329.63, 440.00],
    tunerTargets: [
      { name: 'G4', hz: 392.00 },
      { name: 'C4', hz: 261.63 },
      { name: 'E4', hz: 329.63 },
      { name: 'A4', hz: 440.00 }
    ],
    minHz: 185,
    maxHz: 1050,
    syllabusUrl: './packs/syllabus.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    chordLibrary: CHORD_LIBRARY,
    highChordLibrary: HIGH_CHORD_LIBRARY,
    scaleWireSteps: SCALE_WIRE_STEPS,
    tabScalePatterns: TAB_SCALE_PATTERNS,
    placementStages: PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['This Little Light of Mine', 'Kumbaya, My Lord', 'I Have Decided to Follow Jesus', 'Lead Me, Guide Me', 'I Am the Bread of Life'],
      'mile-2': ['Holy God, We Praise Thy Name', 'Be Not Afraid', "On Eagle's Wings", 'Take and Receive (Suscipe)', 'Table of Plenty'],
      'mile-3': ['Here I Am, Lord', 'The Lord Is My Hope', 'Silent Night', 'Hail Mary: Gentle Woman', 'Away in a Manger'],
      'mile-4': ['Khrist Guru Mauli', 'Prabhu Tu Maza Rakshanhar', 'Yeshu Maza Raja (Yeshu Maza Prabhu)', 'Dhanyavad Prabhu (Kiti Karu Tujhe)', 'Aaradhana Karu Ya (Prabhuchi)'],
      'mile-hindi-bonus': ['Aradhana (Yeshu Tera Naam)', 'Tu Hi Mera (Yeshu Tu Hai Mahan)', 'Aa Pavitra Aatma (Pavitra Aatma Aa)', 'Stuti Aradhana Upar Jaati Hai', 'Dhanyavaad Ke Saath Stuti Gaoonga'],
      'mile-5': ['In Christ Alone', 'Seek Ye First', 'Christ Be Our Light', 'Mary, Did You Know?', 'Abide With Me'],
      'mile-6': ['Days of Elijah', 'Forever (Give Thanks to the Lord)', 'Your Grace Is Enough', 'What Child Is This', 'Ave Maria (Schubert)'],
      'mile-7': ['How Great Thou Art', 'Prayer of St. Francis (Make Me)', 'I Could Sing of Your Love Forever', 'Change My Heart, O God', 'When the Saints Go Marching In'],
      'mile-8': ['Be Thou My Vision', 'Emmanuel (His Name Is Called)', "He's Got the Whole World in His Hands", 'How Great Thou Art', 'Prayer of St. Francis (Make Me)']
    },
    capabilities: {
      supportsTuner: true,
      supportsHighLowG: true,
      supportsCapo: false,
      supportsSargam: false,
      supportsTabHighway: true,
      supportsStrumPick: true
    },
    getChordData(chordName, useHighVoicing) {
      const base = String(chordName || 'C').replace(/(maj7|m7|7|6)$/, '');
      if (useHighVoicing && HIGH_CHORD_LIBRARY[chordName]) return HIGH_CHORD_LIBRARY[chordName];
      if (useHighVoicing && HIGH_CHORD_LIBRARY[base]) return HIGH_CHORD_LIBRARY[base];
      return CHORD_LIBRARY[chordName] || CHORD_LIBRARY[base] || CHORD_LIBRARY['C'];
    },
    getStageSyncProfile() {
      return null; // Uses standard strumming/picking stage engine
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.ukulele = ukuleleModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ukuleleModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
