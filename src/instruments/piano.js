/**
 * QCoach Studio — Worship Piano Instrument Module (M1.3)
 * Two-hand keyboard layout (C2-C6) with LH root/fifth and RH triad/pad voicing,
 * sustain-pedal lift cues, and ballad pad vs rhythmic comping modes.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const PIANO_NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  const PIANO_NOTE_SEMITONE = {
    'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5,
    'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11
  };

  function midiToHz(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function midiToNoteLabel(midi) {
    const oct = Math.floor(midi / 12) - 1;
    return `${PIANO_NOTE_NAMES[((midi % 12) + 12) % 12]}${oct}`;
  }

  function getPianoChordData(chordName) {
    const raw = String(chordName || 'C').trim();
    const parts = raw.split('/');
    const main = parts[0] || 'C';
    const slashBass = parts[1] || '';
    const m = main.match(/^([A-G][b#]?)(.*)$/);
    const rootName = m ? m[1] : 'C';
    const qual = (m ? m[2] : '').trim();
    const rootPc = PIANO_NOTE_SEMITONE[rootName] !== undefined ? PIANO_NOTE_SEMITONE[rootName] : 0;

    let intervals = [0, 4, 7];
    if (/^m(?!aj)/i.test(qual)) intervals = [0, 3, 7];
    else if (/dim/i.test(qual)) intervals = [0, 3, 6];
    else if (/aug/i.test(qual)) intervals = [0, 4, 8];
    else if (/sus2/i.test(qual)) intervals = [0, 2, 7];
    else if (/sus4|sus/i.test(qual)) intervals = [0, 5, 7];

    if (/maj7/i.test(qual)) intervals.push(11);
    else if (/m7|7/i.test(qual)) intervals.push(10);
    else if (/6/i.test(qual)) intervals.push(9);
    if (/add9/i.test(qual)) intervals.push(14);

    let rhMidi = intervals.map((iv) => 60 + rootPc + iv);
    if (rhMidi[rhMidi.length - 1] > 76) {
      rhMidi = rhMidi.map((n) => n - 12);
    }
    const bassName = (slashBass && PIANO_NOTE_SEMITONE[slashBass] !== undefined) ? slashBass : rootName;
    const bassPc = PIANO_NOTE_SEMITONE[bassName] !== undefined ? PIANO_NOTE_SEMITONE[bassName] : rootPc;
    let lhBase = 48 + bassPc;
    if (lhBase > 57) lhBase -= 12;
    const lhMidi = [lhBase];
    if (lhBase + 7 <= 60) lhMidi.push(lhBase + 7);

    const rhLabels = rhMidi.map(midiToNoteLabel);
    const lhLabels = lhMidi.map(midiToNoteLabel);
    const allMidi = [...lhMidi, ...rhMidi];
    return {
      chordName: raw,
      lhMidi,
      rhMidi,
      allMidi,
      notes: `LH: ${lhLabels.join('·')}  |  RH: ${rhLabels.join('·')}`,
      shortCode: `${lhLabels[0]} + ${rhLabels.map((n) => n.replace(/\d+$/, '')).join('-')}`
    };
  }

  const PIANO_PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · White-Key Basics (C & Am)', desc: 'Play C Major (C-E-G) and A Minor (A-C-E) cleanly with steady left-hand roots.', chords: ['C', 'Am'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · Worship Core (F & G)', desc: 'Play F Major (F-A-C) and G Major (G-B-D) smoothly with clean sustain pedal lifts.', chords: ['F', 'G'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Black-Key Triads (D & A)', desc: 'Play D Major (D-F#-A) and A Major (A-C#-E) cleanly.', chords: ['D', 'A'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Flat/Sharp Readiness (Bb & Bm)', desc: 'Play Bb Major (Bb-D-F) and B Minor (B-D-F#) cleanly across both hands.', chords: ['Bb', 'Bm'], unlockUnits: [1, 2, 3, 4] }
  ];

  const pianoModule = {
    id: 'piano',
    label: 'Worship Piano',
    shortLabel: 'Piano',
    channelLabel: '🎹 Piano',
    status: 'active',
    family: 'keyboard',
    playingModel: 'two_hand_keyboard_sustain',
    notationModel: 'keyboard_western_and_staff',
    tuning: ['C2', 'C6'],
    minHz: 60,
    maxHz: 2100,
    syllabusUrl: './packs/syllabus_piano.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    noteNames: PIANO_NOTE_NAMES,
    noteSemitone: PIANO_NOTE_SEMITONE,
    midiToHz,
    midiToNoteLabel,
    getChordData: getPianoChordData,
    placementStages: PIANO_PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['Jesus Loves Me', 'This Little Light of Mine', 'Kumbaya, My Lord', 'Bind Us Together', 'I Am the Bread of Life'],
      'mile-2': ['Amazing Grace (3/4 Waltz)', 'Great Is Thy Faithfulness', 'Holy God, We Praise Thy Name', 'Take and Receive (Suscipe)', 'Abba, Father'],
      'mile-3': ['Here I Am, Lord', 'Lord, I Need You', 'Silent Night', 'Hail Mary: Gentle Woman', 'What a Friend We Have in Jesus'],
      'mile-4': ['Khrist Guru Mauli', "On Eagle's Wings", 'Be Not Afraid', 'Dhanyavad Prabhu (Kiti Karu Tujhe)', 'Prabhu Tu Maza Rakshanhar']
    },
    capabilities: {
      supportsTuner: false,
      supportsHighLowG: false,
      supportsCapo: false,
      supportsSargam: false,
      supportsTabHighway: false,
      supportsStrumPick: false,
      supportsTwoHandVoicing: true
    },
    getStageSyncProfile(ctx) {
      const { bpm, totalSubs, vocalActive, roleOverride } = ctx || {};
      const isBallad = roleOverride ? (roleOverride === 'pad') : ((bpm || 76) < 78);
      const subs = totalSubs || 8;
      const slots = isBallad
        ? Array.from({ length: subs }, (_, i) => (i === 0 ? 'PAD' : '—'))
        : (subs === 6
          ? ['1·P', '-', '-', '2·C', '-', '-']
          : (subs === 8
            ? ['1·P', '-', '2·C', '-', '3·P', '-', '4·C', '-']
            : ['1·P', '2·C', '3·P', '4·C']));
      return {
        inst: 'piano',
        role: isBallad ? 'pad' : 'comp',
        vocalActive: Boolean(vocalActive),
        slots,
        landLabel: isBallad ? '1 · PAD' : '1 · COMP',
        prepLabel: '4& · PEDAL',
        prepShort: 'PEDAL',
        prepPillPrefix: 'PEDAL →',
        holdPillPrefix: isBallad ? 'SUSTAIN' : 'COMP',
        badgeText: isBallad
          ? '🎹 Worship Piano: LH Root + RH Sustain Pad (Lift Pedal on Change)'
          : '🎹 Worship Piano: LH + RH Rhythmic Comping'
      };
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.piano = pianoModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = pianoModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
