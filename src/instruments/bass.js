/**
 * QCoach Studio — 4-String Bass Instrument Module (M1.3)
 * Standard 4-string bass tuning (E1-A1-D2-G2) with Root-Fifth-Octave pocket
 * and walking bass stage sync modes, plus Bass Clef sight-reading support.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const BASS_OPEN_STRING_HZ = [41.20, 55.00, 73.42, 98.00];
  const BASS_TUNER_TARGETS = [
    { name: 'E1', hz: 41.20 },
    { name: 'A1', hz: 55.00 },
    { name: 'D2', hz: 73.42 },
    { name: 'G2', hz: 98.00 }
  ];

  const BASS_CHORD_POSITIONS = {
    'C':  { root: [1, 3], fifth: [2, 5], oct: [3, 5], rootNote: 'C2', fifthNote: 'G2' },
    'C#': { root: [1, 4], fifth: [2, 6], oct: [3, 6], rootNote: 'C#2', fifthNote: 'G#2' },
    'D':  { root: [2, 0], fifth: [1, 0], oct: [3, 7], rootNote: 'D2', fifthNote: 'A1' },
    'Eb': { root: [2, 1], fifth: [1, 1], oct: [3, 8], rootNote: 'Eb2', fifthNote: 'Bb1' },
    'E':  { root: [0, 0], fifth: [1, 2], oct: [2, 2], rootNote: 'E1', fifthNote: 'B1' },
    'F':  { root: [0, 1], fifth: [1, 3], oct: [2, 3], rootNote: 'F1', fifthNote: 'C2' },
    'F#': { root: [0, 2], fifth: [1, 4], oct: [2, 4], rootNote: 'F#1', fifthNote: 'C#2' },
    'G':  { root: [0, 3], fifth: [1, 5], oct: [2, 5], rootNote: 'G1', fifthNote: 'D2' },
    'Ab': { root: [0, 4], fifth: [1, 6], oct: [2, 6], rootNote: 'Ab1', fifthNote: 'Eb2' },
    'A':  { root: [1, 0], fifth: [0, 0], oct: [2, 7], rootNote: 'A1', fifthNote: 'E1' },
    'Bb': { root: [1, 1], fifth: [0, 1], oct: [3, 3], rootNote: 'Bb1', fifthNote: 'F1' },
    'B':  { root: [1, 2], fifth: [0, 2], oct: [3, 4], rootNote: 'B1', fifthNote: 'F#1' }
  };

  function getBassChordData(chordName) {
    const raw = String(chordName || 'C').split('/')[0].trim();
    const m = raw.match(/^([A-G][b#]?)/);
    const r = m ? m[1] : 'C';
    const norm = { 'Db': 'C#', 'D#': 'Eb', 'Gb': 'F#', 'G#': 'Ab', 'A#': 'Bb' }[r] || r;
    const b = BASS_CHORD_POSITIONS[norm] || BASS_CHORD_POSITIONS['C'];
    const strNames = ['E', 'A', 'D', 'G'];
    const rootHz = BASS_OPEN_STRING_HZ[b.root[0]] * Math.pow(2, b.root[1] / 12);
    const fifthHz = BASS_OPEN_STRING_HZ[b.fifth[0]] * Math.pow(2, b.fifth[1] / 12);
    return {
      chordName: raw,
      rootStr: b.root[0],
      rootFret: b.root[1],
      fifthStr: b.fifth[0],
      fifthFret: b.fifth[1],
      rootHz,
      fifthHz,
      rootTab: `${strNames[b.root[0]]}:${b.root[1]}`,
      fifthTab: `${strNames[b.fifth[0]]}:${b.fifth[1]}`,
      notes: `Root: ${b.rootNote} (${strNames[b.root[0]]}:${b.root[1]}) · 5th: ${b.fifthNote} (${strNames[b.fifth[0]]}:${b.fifth[1]})`,
      shortCode: `${strNames[b.root[0]]}:${b.root[1]} / ${strNames[b.fifth[0]]}:${b.fifth[1]}`
    };
  }

  const BASS_PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · Core Roots (C & Am)', desc: 'Pluck C (A:3) and A (Open A) cleanly with alternating index-middle fingers.', chords: ['C', 'Am'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · E-String Roots (F & G)', desc: 'Pluck F (E:1) and G (E:3) cleanly with steady Beat 1 pocket.', chords: ['F', 'G'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Keys of G & D (D & A)', desc: 'Play D (D:0 / A:5) and A (A:0 / E:5) roots with clean string muting.', chords: ['D', 'A'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Flat/Sharp Box Shapes (Bb & Bm)', desc: 'Play Bb (A:1) and Bm (A:2) cleanly with solid Root–Fifth control.', chords: ['Bb', 'Bm'], unlockUnits: [1, 2, 3, 4] }
  ];

  const bassModule = {
    id: 'bass',
    label: '4-String Bass',
    shortLabel: 'Bass',
    channelLabel: '🎸 Bass',
    status: 'active',
    family: 'fretted',
    playingModel: 'pocket_root_fifth_bass',
    notationModel: 'bass_clef_and_root_tab',
    tuning: ['E1', 'A1', 'D2', 'G2'],
    openStringHz: BASS_OPEN_STRING_HZ,
    tunerTargets: BASS_TUNER_TARGETS,
    minHz: 38,
    maxHz: 420,
    syllabusUrl: './packs/syllabus_bass.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    chordPositions: BASS_CHORD_POSITIONS,
    getChordData: getBassChordData,
    placementStages: BASS_PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['This Little Light of Mine', 'Bind Us Together', 'Kumbaya, My Lord', 'I Have Decided to Follow Jesus', 'Jesus Loves Me'],
      'mile-2': ['Amazing Grace (3/4 Waltz)', 'Table of Plenty', 'Holy God, We Praise Thy Name', 'Lead Me, Guide Me', 'Be Not Afraid'],
      'mile-3': ['Here I Am, Lord', 'Lord, I Need You', 'Amazing Love (You Are My King)', 'The Lord Is My Hope', 'Shout to the Lord']
    },
    capabilities: {
      supportsTuner: true,
      supportsHighLowG: false,
      supportsCapo: false,
      supportsSargam: false,
      supportsTabHighway: false,
      supportsStrumPick: false,
      supportsBassClef: true
    },
    getStageSyncProfile(ctx) {
      const { totalSubs, vocalActive, roleOverride } = ctx || {};
      const subs = totalSubs || 8;
      const slots = subs === 6
        ? ['R', '-', '-', '5', '-', '↗']
        : (subs === 8
          ? ['R', '-', 'R', '-', '5', '-', '8', '↗']
          : ['R', '5', 'R', '↗']);
      const bassMode = roleOverride || 'pocket';
      const bassSlots = bassMode === 'walk'
        ? (subs === 6 ? ['R', '3', '5', '6', '5', '↗'] : ['R', '-', '3', '-', '5', '-', '6', '↗'])
        : slots;
      return {
        inst: 'bass',
        role: bassMode,
        vocalActive: Boolean(vocalActive),
        slots: bassSlots,
        landLabel: bassMode === 'walk' ? '1 · WALK' : '1 · ROOT',
        prepLabel: '4& · WALK!',
        prepShort: 'WALK!',
        prepPillPrefix: 'WALK →',
        holdPillPrefix: 'POCKET',
        badgeText: '🎸 Bass Pocket (R · 5 · 8 · ↗ Walk-Up)'
      };
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.bass = bassModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = bassModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
