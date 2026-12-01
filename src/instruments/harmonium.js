/**
 * QCoach Studio — Worship Harmonium Instrument Module (M1.3)
 * Free-reed bellows keyboard (C3-C6) with movable-Sa Indian Sargam (Sa-Re-Ga-Ma-Pa-Dha-Ni)
 * + Western notation modes, bellows sustain pad vs Bhajan/Worship comping.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const HARMONIUM_SARGAM_NAMES = ['Sa', 're', 'Re', 'ga', 'Ga', 'Ma', 'MA', 'Pa', 'dha', 'Dha', 'ni', 'Ni'];

  function getSargamForPitchClass(pc, saPc) {
    const baseSa = Number.isFinite(Number(saPc)) ? Number(saPc) : 0;
    const rel = (((pc - baseSa) % 12) + 12) % 12;
    return HARMONIUM_SARGAM_NAMES[rel];
  }

  const HARMONIUM_PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · Bellows & White Keys (C & Am)', desc: 'Play C Major (Sa–Ga–Pa) and A Minor (Dha–Sa–Ga) cleanly with steady left-hand bellows.', chords: ['C', 'Am'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · Worship Core (F & G)', desc: 'Play F Major (Ma–Dha–Sa) and G Major (Pa–Ni–Re) smoothly with clean finger lifts.', chords: ['F', 'G'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Black-Key Triads (D & A)', desc: 'Play D Major (D–F#–A) and A Major (A–C#–E) cleanly with even bellows airflow.', chords: ['D', 'A'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Flat/Sharp Readiness (Bb & Bm)', desc: 'Play Bb Major (Bb–D–F) and B Minor (B–D–F#) cleanly without reed blur.', chords: ['Bb', 'Bm'], unlockUnits: [1, 2, 3, 4] }
  ];

  const harmoniumModule = {
    id: 'harmonium',
    label: 'Worship Harmonium',
    shortLabel: 'Harmonium',
    channelLabel: '🎹 Harmonium',
    status: 'active',
    family: 'keyboard',
    playingModel: 'bellows_sargam_keyboard',
    notationModel: 'keyboard_sargam_western',
    tuning: ['C3', 'C6'],
    minHz: 110,
    maxHz: 1800,
    syllabusUrl: './packs/syllabus_harmonium.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    sargamNames: HARMONIUM_SARGAM_NAMES,
    getSargamForPitchClass,
    placementStages: HARMONIUM_PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['This Little Light of Mine', 'Kumbaya, My Lord', 'I Have Decided to Follow Jesus', 'Lead Me, Guide Me', 'I Am the Bread of Life'],
      'mile-2': ['Holy God, We Praise Thy Name', 'Be Not Afraid', "On Eagle's Wings", 'Take and Receive (Suscipe)', 'Table of Plenty'],
      'mile-3': ['Here I Am, Lord', 'The Lord Is My Hope', 'Silent Night', 'Hail Mary: Gentle Woman', 'Away in a Manger'],
      'mile-4': ['Khrist Guru Mauli', 'Prabhu Tu Maza Rakshanhar', 'Yeshu Maza Raja (Yeshu Maza Prabhu)', 'Dhanyavad Prabhu (Kiti Karu Tujhe)', 'Aaradhana Karu Ya (Prabhuchi)'],
      'mile-hindi-bonus': ['Aradhana (Yeshu Tera Naam)', 'Tu Hi Mera (Yeshu Tu Hai Mahan)', 'Aa Pavitra Aatma (Pavitra Aatma Aa)', 'Stuti Aradhana Upar Jaati Hai', 'Dhanyavaad Ke Saath Stuti Gaoonga']
    },
    capabilities: {
      supportsTuner: false,
      supportsHighLowG: false,
      supportsCapo: false,
      supportsSargam: true,
      supportsTabHighway: false,
      supportsStrumPick: false,
      supportsBellowsSustain: true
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
        inst: 'harmonium',
        role: isBallad ? 'pad' : 'comp',
        vocalActive: Boolean(vocalActive),
        slots,
        landLabel: isBallad ? '1 · REED' : '1 · COMP',
        prepLabel: '4& · SHIFT',
        prepShort: 'SHIFT',
        prepPillPrefix: 'SHIFT →',
        holdPillPrefix: isBallad ? 'SUSTAIN' : 'BELLOWS',
        badgeText: isBallad
          ? '🎹 Worship Harmonium: Steady LH Bellows + RH Sustain Chord'
          : '🎹 Worship Harmonium: Rhythmic Bhajan / Worship Comping'
      };
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.harmonium = harmoniumModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = harmoniumModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
