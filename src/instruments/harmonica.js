/**
 * QCoach Studio — Diatonic Harmonica Instrument Module (M1.3)
 * 10-Hole Diatonic Harmonica (Key of C — Blow '+' / Draw '-') with breath-aware
 * vocal listen/fill stage coordination.
 */
(function (root) {
  'use strict';

  const QCoach = (root.QCoach = root.QCoach || {});

  const HARMONICA_SCALE_MAP = [
    { hole: 4, dir: 'B', tab: '+4', note: 'C4', hz: 261.63 },
    { hole: 4, dir: 'D', tab: '-4', note: 'D4', hz: 293.66 },
    { hole: 5, dir: 'B', tab: '+5', note: 'E4', hz: 329.63 },
    { hole: 5, dir: 'D', tab: '-5', note: 'F4', hz: 349.23 },
    { hole: 6, dir: 'B', tab: '+6', note: 'G4', hz: 392.00 },
    { hole: 6, dir: 'D', tab: '-6', note: 'A4', hz: 440.00 },
    { hole: 7, dir: 'D', tab: '-7', note: 'B4', hz: 493.88 },
    { hole: 7, dir: 'B', tab: '+7', note: 'C5', hz: 523.25 }
  ];

  const HARMONICA_CHORD_MAP = {
    'C':     { holes: [4, 5, 6], dir: 'B', tab: 'Blow 4-5-6', notes: 'C4 · E4 · G4 (Blow +)' },
    'G':     { holes: [2, 3, 4], dir: 'D', tab: 'Draw 2-3-4', notes: 'G3 · B3 · D4 (Draw -)' },
    'G7':    { holes: [2, 3, 4, 5], dir: 'D', tab: 'Draw 2-3-4-5', notes: 'G3 · B3 · D4 · F4 (Draw -)' },
    'Dm':    { holes: [4, 5, 6], dir: 'D', tab: 'Draw 4-5-6', notes: 'D4 · F4 · A4 (Draw -)' },
    'F':     { holes: [5, 6], dir: 'D', tab: 'Draw 5-6', notes: 'F4 · A4 (Draw -)' },
    'Am':    { holes: [6, 7], dir: 'D', tab: 'Draw 6 (A) · Blow 5 (E)', notes: 'A4 · C5 · E5' },
    'Em':    { holes: [5, 6], dir: 'B', tab: 'Blow 5-6', notes: 'E4 · G4 (Blow +)' },
    'D':     { holes: [4, 6], dir: 'D', tab: 'Draw 4-6', notes: 'D4 · A4 (Draw -)' },
    'Dsus4': { holes: [4, 6], dir: 'D', tab: 'Draw 4-6', notes: 'D4 · G4 · A4 (Draw -)' },
    'A':     { holes: [6], dir: 'D', tab: 'Draw 6', notes: 'A4 Root (Draw -)' },
    'E':     { holes: [5, 7], dir: 'B', tab: 'Blow 5 (E) · Draw 7 (B)', notes: 'E4 · B4' },
    'E7':    { holes: [5, 4], dir: 'B', tab: 'Blow 5 (E) · Draw 4 (D)', notes: 'E4 · D4 (Turnaround)' },
    'Bb':    { holes: [4, 5], dir: 'D', tab: 'Draw 4-5 (D · F)', notes: 'D4 · F4 (Bb Guide Tones)' },
    'Bm':    { holes: [3, 4], dir: 'D', tab: 'Draw 3-4 (B · D)', notes: 'B3 · D4 (Draw -)' },
    'F#m':   { holes: [6, 5], dir: 'D', tab: 'Draw 6 (A) · Blow 5 (E)', notes: 'A4 · E4 (Guide Tones)' },
    'Cadd9': { holes: [4, 5, 6], dir: 'B', tab: 'Blow 4-5-6', notes: 'C4 · E4 · G4 (Blow +)' }
  };

  function getHarmonicaChordData(chordName) {
    const raw = String(chordName || 'C').split('/')[0].trim();
    const base = raw.replace(/(maj7|m7|7|6)$/, '');
    return HARMONICA_CHORD_MAP[raw] || HARMONICA_CHORD_MAP[base] || HARMONICA_CHORD_MAP['C'];
  }

  const HARMONICA_PLACEMENT_STAGES = [
    { stage: 1, title: 'Stage 1 of 4 · Breath Core (C & Am)', desc: 'Play Blow C (+4+5+6) and Draw -6 (A) cleanly with relaxed breathing.', chords: ['C', 'Am'], unlockUnits: [] },
    { stage: 2, title: 'Stage 2 of 4 · Draw Chords (F & G)', desc: 'Play Draw F (-5-6) and Draw G (-2-3-4) smoothly without choking low reeds.', chords: ['F', 'G'], unlockUnits: [1] },
    { stage: 3, title: 'Stage 3 of 4 · Middle-Octave Control (D & A)', desc: 'Isolate Draw -4 (D) and Draw -6 (A) cleanly in rhythm.', chords: ['D', 'A'], unlockUnits: [1, 2] },
    { stage: 4, title: 'Stage 4 of 4 · Expressive Control (Dm & G7)', desc: 'Play Draw Dm (-4-5-6) and Draw G7 (-2-3-4-5) with clean breath balance.', chords: ['Dm', 'G7'], unlockUnits: [1, 2, 3, 4] }
  ];

  const harmonicaModule = {
    id: 'harmonica',
    label: 'Diatonic Harmonica',
    shortLabel: 'Harmonica',
    channelLabel: '🎵 Harmonica',
    status: 'active',
    family: 'wind',
    playingModel: 'diatonic_blow_draw_reed',
    notationModel: 'blow_draw_hole_tab',
    tuning: ['C4', 'C7'],
    minHz: 240,
    maxHz: 2200,
    syllabusUrl: './packs/syllabus_harmonica.json',
    packRefs: [
      './packs/catholic_and_hymns.json',
      './packs/christmas_and_worship.json',
      './packs/hindi_gospel.json',
      './packs/marathi_gospel.json',
      './packs/sword_of_the_spirit.json',
      './packs/community_catalog.json'
    ],
    scaleMap: HARMONICA_SCALE_MAP,
    chordMap: HARMONICA_CHORD_MAP,
    getChordData: getHarmonicaChordData,
    placementStages: HARMONICA_PLACEMENT_STAGES,
    examPools: {
      'mile-1': ['Kumbaya, My Lord', 'This Little Light of Mine', 'Jesus Loves Me', 'I Have Decided to Follow Jesus', 'I Am the Bread of Life'],
      'mile-2': ['Amazing Grace (3/4 Waltz)', 'Silent Night', 'Away in a Manger', 'Holy God, We Praise Thy Name', 'Abba, Father'],
      'mile-3': ['What a Friend We Have in Jesus', 'Here I Am, Lord', 'Hail Mary: Gentle Woman', 'Come, Thou Fount of Every Blessing', 'The Lord Is My Hope']
    },
    capabilities: {
      supportsTuner: false,
      supportsHighLowG: false,
      supportsCapo: false,
      supportsSargam: false,
      supportsTabHighway: false,
      supportsStrumPick: false,
      supportsBlowDrawTab: true
    },
    getStageSyncProfile(ctx) {
      const { chordName, totalSubs, vocalActive, roleOverride } = ctx || {};
      const subs = totalSubs || 8;
      const hChord = getHarmonicaChordData(chordName || 'C');
      const dirShort = hChord.dir === 'B' ? '+BLOW' : '-DRAW';
      const harpAlwaysPlay = roleOverride === 'play';
      const effVocalListen = Boolean(vocalActive) && !harpAlwaysPlay;
      const slots = effVocalListen
        ? Array.from({ length: subs }, (_, i) => (i === 0 ? '🤫' : '·'))
        : (subs === 6
          ? [dirShort, '-', dirShort, '-', dirShort, '·']
          : [dirShort, '-', dirShort, '·', dirShort, '-', dirShort, '·']);
      return {
        inst: 'harmonica',
        role: effVocalListen ? 'breathe_listen' : 'harmonica_fill',
        vocalActive: effVocalListen,
        slots,
        landLabel: effVocalListen ? '1 · LISTEN' : (hChord.dir === 'B' ? '1 · BLOW (+)' : '1 · DRAW (-)'),
        prepLabel: effVocalListen ? 'FILL NEXT!' : 'BREATHE!',
        prepShort: effVocalListen ? 'FILL!' : 'BREATHE',
        prepPillPrefix: effVocalListen ? 'FILL →' : 'NEXT →',
        holdPillPrefix: effVocalListen ? 'LISTEN (VOCAL)' : 'PLAY FILL',
        badgeText: effVocalListen
          ? '🤫 Harmonica: Breathe & Listen (Tap pill to switch to Play Along)'
          : `🎵 Harmonica Play: ${hChord.tab}`
      };
    }
  };

  QCoach.instrumentModules = QCoach.instrumentModules || {};
  QCoach.instrumentModules.harmonica = harmonicaModule;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = harmonicaModule;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this));
