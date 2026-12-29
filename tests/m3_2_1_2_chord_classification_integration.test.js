/**
 * QCoach Studio — M3.2.1.2 Live Chord Classification & Progression Integration Test Suite
 *
 * Covers acceptance matrix items A02–A31 and all 15 mandatory scenarios from
 * M3_2_1_2_DEVELOPER_BRIEF.md §5 using real packs/syllabus*.json drill records,
 * synthetic PCM/chroma fixtures, and full live runtime integration paths.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const contracts = require(path.join(ROOT, 'src/core/assessment-contracts.js'));
const audio = require(path.join(ROOT, 'src/core/assessment-audio.js'));
const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
const store = require(path.join(ROOT, 'src/core/assessment-store.js'));
const config = require(path.join(ROOT, 'src/core/config.js'));

// Exact pitch-class tone frequencies (Hz) for synthetic PCM generation
const CHORD_FREQS = {
  C:     [261.63, 329.63, 392.00, 523.25],
  G:     [196.00, 246.94, 293.66, 392.00],
  Am:    [220.00, 261.63, 329.63, 440.00],
  F:     [174.61, 220.00, 261.63, 349.23],
  D:     [293.66, 369.99, 440.00, 587.33],
  Em:    [329.63, 392.00, 493.88, 659.25],
  Dm:    [293.66, 349.23, 440.00, 587.33],
  A:     [220.00, 277.18, 329.63, 440.00],
  E:     [164.81, 207.65, 246.94, 329.63],
  G7:    [196.00, 246.94, 293.66, 349.23],
  C7:    [261.63, 329.63, 392.00, 466.16],
  D7:    [293.66, 369.99, 440.00, 523.25],
  E7:    [164.81, 207.65, 246.94, 293.66],
  A7:    [220.00, 277.18, 329.63, 392.00],
  Bm:    [246.94, 293.66, 369.99, 493.88],
  Bb:    [233.08, 293.66, 349.23, 466.16],
  Cmaj7: [261.63, 329.63, 392.00, 493.88],
  Fmaj7: [174.61, 220.00, 261.63, 329.63],
  G6:    [196.00, 246.94, 293.66, 329.63],
  Am7:   [220.00, 261.63, 329.63, 392.00],
  Dm7:   [293.66, 349.23, 440.00, 523.25]
};

function genChordPcm(freqs, sr, len, amp = 0.28) {
  const buf = new Float32Array(len);
  const perNote = amp / freqs.length;
  for (let i = 0; i < len; i++) {
    let s = 0;
    for (let f = 0; f < freqs.length; f++) {
      s += perNote * Math.sin(2 * Math.PI * freqs[f] * (i / sr));
    }
    buf[i] = s;
  }
  return buf;
}

function genClippedPcm(len) {
  const buf = new Float32Array(len);
  for (let i = 0; i < len; i++) buf[i] = (i % 2 === 0 ? 1.0 : -1.0);
  return buf;
}

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
    _dump: () => Object.fromEntries(map.entries())
  };
}

function loadSyllabus(filename) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', filename), 'utf8'));
}

function findDrill(syl, id) {
  for (const pane of Object.values(syl.drillLibrary || {})) {
    if (Array.isArray(pane)) {
      const hit = pane.find((d) => d && d.id === id);
      if (hit) return hit;
    }
  }
  return null;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('=== QCoach Studio M3.2.1.2 Live Chord Classification & Progression Integration Tests ===');

// ---------------------------------------------------------------------------
// 1. Candidate vocabulary completeness across real syllabi (A02, A03, A16)
// ---------------------------------------------------------------------------
test('M3212-01 (A02/A03/A16): Every chord in Ukulele, Guitar, Piano, and Harmonium syllabi is covered by instrument candidate vocabulary and parses without silent coercion', () => {
  const polyFiles = [
    ['ukulele', 'syllabus.json'],
    ['guitar', 'syllabus_guitar.json'],
    ['piano', 'syllabus_piano.json'],
    ['harmonium', 'syllabus_harmonium.json']
  ];

  polyFiles.forEach(([inst, file]) => {
    const syl = loadSyllabus(file);
    const allSyllabusChords = new Set();
    Object.values(syl.drillLibrary || {}).forEach((pane) => {
      if (!Array.isArray(pane)) return;
      pane.forEach((drill) => {
        if (!drill || drill.playMode === 'scale' || drill.sightReadingMode || !Array.isArray(drill.chords) || drill.chords.length === 0) return;
        (drill.chords || []).forEach((ch) => { if (ch) allSyllabusChords.add(ch); });
        const spec = contracts.normalizeDrillToTaskSpec(inst, drill);
        if (spec.taskType === 'chord_progression' || spec.taskType === 'chord_and_rhythm') {
          assert(Array.isArray(spec.candidateChords) && spec.candidateChords.length >= 2, `${inst}/${drill.id} must have >=2 candidates`);
          assert.strictEqual(spec.candidateCoverageComplete, true, `${inst}/${drill.id} must have complete candidate coverage`);
          assert.deepStrictEqual(spec.unsupportedChords, [], `${inst}/${drill.id} must have zero unsupported chords`);
          (spec.expectedProgression || [spec.expectedChord]).filter(Boolean).forEach((ch) => {
            assert(spec.candidateChords.includes(ch), `${inst}/${drill.id} candidateChords must include expected chord ${ch}`);
          });
        }
      });
    });

    assert(allSyllabusChords.size >= 19, `${inst} syllabus should contain at least 19 unique chords`);
    const instVocab = contracts.INSTRUMENT_CHORD_VOCABULARIES[inst];
    allSyllabusChords.forEach((ch) => {
      assert(instVocab.includes(ch), `${inst} vocabulary missing syllabus chord ${ch}`);
      const pcs = audio.parseChordPitchClasses(ch);
      assert(Array.isArray(pcs) && pcs.length >= 3, `parseChordPitchClasses(${ch}) must return valid pitch classes`);
    });
  });
});

// ---------------------------------------------------------------------------
// 2. Non-default supported chords PCM classification & quality preservation (A05, A09–A15)
// ---------------------------------------------------------------------------
test('M3212-02 (A05/A09–A15): E7, A7, Cmaj7, Fmaj7, G6, Am7, Dm7 are accurately classified from synthetic PCM and distinguished from simpler triads', () => {
  const sr = 44100;
  const vocab = contracts.INSTRUMENT_CHORD_VOCABULARIES.ukulele;
  const nonDefaultPairs = [
    ['E7', 'E'],
    ['A7', 'A'],
    ['Cmaj7', 'C'],
    ['Fmaj7', 'F'],
    ['G6', 'G'],
    ['Am7', 'Am'],
    ['Dm7', 'Dm']
  ];

  // Verify pitch-class templates are strictly distinct (E7 != E, Cmaj7 != C, G6 != G, etc.)
  nonDefaultPairs.forEach(([ext, triad]) => {
    const extPcs = audio.parseChordPitchClasses(ext);
    const triPcs = audio.parseChordPitchClasses(triad);
    assert.strictEqual(extPcs.length, 4, `${ext} must have 4 pitch classes`);
    assert.strictEqual(triPcs.length, 3, `${triad} must have 3 pitch classes`);
    assert.notDeepStrictEqual(extPcs, triPcs, `${ext} must NOT collapse to ${triad}`);

    // Classify synthetic PCM for extended chord against full non-biased ukulele vocabulary
    const pcmExt = genChordPcm(CHORD_FREQS[ext], sr, 8192);
    const chromaExt = audio.computeChromaProfile(pcmExt, sr, { minHz: 150, maxHz: 1400 });
    const resExt = audio.matchChordFromChroma(chromaExt.chroma, ext, { candidateChords: vocab });
    assert.strictEqual(resExt.detectedChord, ext, `Expected ${ext} to be detected from PCM (got ${resExt.detectedChord})`);
    assert.strictEqual(resExt.ambiguous, false, `${ext} should be cleanly discriminated (margin=${resExt.margin})`);
    assert(resExt.margin >= 0.04, `${ext} margin should be >= 0.04 (got ${resExt.margin})`);

    // Also verify playing plain triad is NOT misclassified as the extended chord!
    const pcmTri = genChordPcm(CHORD_FREQS[triad], sr, 8192);
    const chromaTri = audio.computeChromaProfile(pcmTri, sr, { minHz: 150, maxHz: 1400 });
    const resTri = audio.matchChordFromChroma(chromaTri.chroma, ext, { candidateChords: vocab });
    assert.strictEqual(resTri.detectedChord, triad, `Plain ${triad} PCM must classify as ${triad}, not ${ext} (got ${resTri.detectedChord})`);
  });
});

// ---------------------------------------------------------------------------
// 3. Real drill-ch-g7 (G7 & E7 turnaround) full live app path (A07, A08, A09)
// ---------------------------------------------------------------------------
test('M3212-03 (A07/A08/A09): Real drill-ch-g7 (G7,G7,C,C,E7,E7,Am,Am) executes full live PCM->classifier->progression path across Ukulele, Guitar, Piano, Harmonium', () => {
  const sr = 44100;
  const mem = createMemoryStorage();
  const instFiles = [
    ['ukulele', 'syllabus.json'],
    ['guitar', 'syllabus_guitar.json'],
    ['piano', 'syllabus_piano.json'],
    ['harmonium', 'syllabus_harmonium.json']
  ];

  runtime.setIndependentModeRequested(true);

  instFiles.forEach(([inst, file]) => {
    const syl = loadSyllabus(file);
    const g7Drill = findDrill(syl, 'drill-ch-g7');
    assert(g7Drill, `${inst} must have drill-ch-g7`);
    assert.deepStrictEqual(g7Drill.chords, ['G7', 'G7', 'C', 'C', 'E7', 'E7', 'Am', 'Am']);
    const barMs = Math.round(4 * (60000 / g7Drill.bpm));

    // A. Correct 8-bar G7,G7,C,C,E7,E7,Am,Am via live PCM (candidates propagated automatically by runtime!)
    const active = runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: g7Drill, attemptId: `g7-ok-${inst}` });
    assert(active.taskSpec.candidateChords.includes('E7'), `${inst} active attempt must include E7 in candidateChords`);
    assert(active.taskSpec.candidateChords.includes('E'), `${inst} active attempt must include distractor E`);
    assert(active.taskSpec.candidateChords.includes('A7'), `${inst} active attempt must include distractor A7`);

    g7Drill.chords.forEach((ch, idx) => {
      const t = idx * barMs;
      runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, t, {
        windowId: `${inst}_g7_ok_${idx}`,
        frameTimeMs: t,
        durationMs: barMs,
        rearticulationDetected: true
      });
    });
    const okDone = runtime.finishPracticeAttempt({});
    assert.strictEqual(okDone.attempt.qualifiesAsIndependentDemo, true, `${inst} full drill-ch-g7 with E7 must qualify`);
    assert.strictEqual(okDone.attempt.metrics.matchedCount, 8);
    assert.strictEqual(okDone.attempt.metrics.totalExpected, 8);

    // B. Playing plain E major instead of E7 on bars 5-6 MUST FAIL mastery (E7 != E)
    runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: g7Drill, attemptId: `g7-wrongE-${inst}` });
    ['G7', 'G7', 'C', 'C', 'E', 'E', 'Am', 'Am'].forEach((ch, idx) => {
      const t = idx * barMs;
      runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, t, {
        windowId: `${inst}_g7_badE_${idx}`,
        frameTimeMs: t,
        durationMs: barMs,
        rearticulationDetected: true
      });
    });
    const badEDone = runtime.finishPracticeAttempt({});
    assert.strictEqual(badEDone.attempt.qualifiesAsIndependentDemo, false, `${inst} plain E instead of E7 must NOT pass drill-ch-g7`);
  });

  runtime.setIndependentModeRequested(false);
});

// ---------------------------------------------------------------------------
// 4. Reject target-only candidates & unsupported chord symbols (A04, A06)
// ---------------------------------------------------------------------------
test('M3212-04 (A04/A06): Target-only candidate list is rejected; unknown/unsupported chord symbols are NOT simplified and yield unassessable/formative', () => {
  const sr = 44100;
  const mem = createMemoryStorage();
  const chromaC = audio.computeChromaProfile(genChordPcm(CHORD_FREQS.C, sr, 8192), sr, { minHz: 150, maxHz: 1400 }).chroma;

  // Target-only candidate list ['C'] MUST be rejected by matchChordFromChroma
  const targetOnlyRes = audio.matchChordFromChroma(chromaC, 'C', { candidateChords: ['C'] });
  assert.strictEqual(targetOnlyRes.insufficientCandidates, true);
  assert.strictEqual(targetOnlyRes.detectedChord, null);
  assert.strictEqual(targetOnlyRes.targetMatched, false);
  assert.strictEqual(targetOnlyRes.ambiguous, true);
  assert.strictEqual(targetOnlyRes.reason, 'insufficient_candidate_vocabulary');

  // Unknown/unsupported chord symbols must return null from parseChordPitchClasses (no silent simplification)
  ['Caug11', 'G#alt9', 'C/G', 'F#foo', 'Xmaj7'].forEach((bad) => {
    assert.strictEqual(audio.parseChordPitchClasses(bad), null, `${bad} must not silently simplify`);
    assert.strictEqual(contracts.canonicalizeChordSymbol(bad), null, `${bad} must not canonicalize`);
  });

  // Unsupported chord drill through full runtime path -> formative/unassessable, never mastery
  runtime.setIndependentModeRequested(true);
  const badDrill = { id: 'drill-unsupported', title: 'Exotic Chord', chords: ['C', 'Caug11', 'G', 'C'], meter: '4/4', bpm: 80, strumCode: 'dn4' };
  const spec = contracts.normalizeDrillToTaskSpec('ukulele', badDrill);
  assert.strictEqual(spec.candidateCoverageComplete, false);
  assert.deepStrictEqual(spec.unsupportedChords, ['Caug11']);
  assert.strictEqual(spec.qualifiesForMastery, false);

  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'ukulele', drillMeta: badDrill, attemptId: 'unsup-1' });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.C, sr, 8192), sr, 0, { windowId: 'u_0', frameTimeMs: 0, durationMs: 3000, rearticulationDetected: true });
  const done = runtime.finishPracticeAttempt({});
  assert.strictEqual(done.attempt.confidence, 'unassessable');
  assert.strictEqual(done.attempt.evidenceClass, 'unassessable');
  assert.strictEqual(done.attempt.qualifiesAsIndependentDemo, false);
  runtime.setIndependentModeRequested(false);
});

// ---------------------------------------------------------------------------
// 5. Confusable chords & ambiguity/margin separation (A18, A19)
// ---------------------------------------------------------------------------
test('M3212-05 (A18/A19): Confusable pitch-class-equivalent chords and smeared clusters produce ambiguity/low confidence and cannot award mastery', () => {
  const sr = 44100;
  // Am7 ({A,C,E,G}) and C6 ({C,E,G,A}) share the exact same pitch classes -> margin = 0 -> MUST flag ambiguous!
  const chromaAm7 = audio.computeChromaProfile(genChordPcm(CHORD_FREQS.Am7, sr, 8192), sr, { minHz: 150, maxHz: 1400 }).chroma;
  const confRes = audio.matchChordFromChroma(chromaAm7, 'Am7', { candidateChords: ['Am7', 'C6', 'C', 'Am', 'F'] });
  assert.strictEqual(confRes.margin, 0, 'Am7 vs C6 must have 0 margin');
  assert.strictEqual(confRes.ambiguous, true, 'Equal-pitch-class confusable pair MUST be flagged ambiguous even when target is best');
  assert.strictEqual(confRes.targetMatched, false, 'Ambiguous match must NOT report targetMatched=true');
  assert(confRes.targetScore > 0.85, 'targetScore remains distinct from ambiguity');

  // High targetScore with ambiguous candidate pair through assessInstrumentAttempt -> low confidence, NOT mastery
  const winEval = audio.assessInstrumentAttempt('piano', {
    taskId: 'confusable-test',
    taskType: 'chord_and_rhythm',
    expectedChord: 'Am7',
    candidateChords: ['Am7', 'C6', 'C', 'Am']
  }, { pcm: genChordPcm(CHORD_FREQS.Am7, sr, 8192), sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(winEval.confidence, 'low');
  assert.strictEqual(winEval.musicalOutcome, 'inconclusive_signal');
  assert.strictEqual(winEval.metrics.chordAmbiguous, true);
  assert(winEval.metrics.targetChordScore >= 85 && winEval.metrics.bestChordScore >= 85);
  assert.strictEqual(winEval.metrics.chordMargin, 0);

  // Smeared 6-pitch-class cluster -> ambiguous, low confidence
  const clusterPcm = genChordPcm([261.63, 293.66, 329.63, 349.23, 392.00, 440.00], sr, 8192);
  const clusterEval = audio.assessInstrumentAttempt('ukulele', {
    taskId: 'cluster-test',
    taskType: 'chord_and_rhythm',
    expectedChord: 'C',
    candidateChords: contracts.INSTRUMENT_CHORD_VOCABULARIES.ukulele
  }, { pcm: clusterPcm, sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(clusterEval.confidence, 'low');
  assert.strictEqual(clusterEval.metrics.chordAmbiguous, true);
});

// ---------------------------------------------------------------------------
// 6. Guitar capo & voicing regressions (A20, A21)
// ---------------------------------------------------------------------------
test('M3212-06 (A20/A21): Guitar capo=2 transposition and spread voicings remain accurate with full candidate vocabulary', () => {
  const sr = 44100;
  // Guitar G shape with capo=2 sounds as A major (A, C#, E)
  const soundingA = genChordPcm([110.00, 220.00, 277.18, 329.63, 440.00], sr, 8192);
  const gCapoSpec = contracts.normalizeDrillToTaskSpec('guitar', {
    id: 'gtr-capo-test',
    chords: ['G'],
    bpm: 76,
    meter: '4/4',
    strumCode: 'dn4'
  }, { capoFret: 2 });
  assert.strictEqual(gCapoSpec.capoFret, 2);
  assert(gCapoSpec.candidateChords.length >= 19);

  const res = audio.assessInstrumentAttempt('guitar', gCapoSpec, { pcm: soundingA, sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(res.metrics.detectedChord, 'G', 'Capo=2 sounding A major must classify as written G shape');
  assert.strictEqual(res.confidence, 'high');
  assert(res.score >= 85);
});

// ---------------------------------------------------------------------------
// 7. Instrument capability boundaries: Bass & Harmonica (A17, A22, A23, A24)
// ---------------------------------------------------------------------------
test('M3212-07 (A17/A22/A23/A24): Bass and monophonic Harmonica never enter polyphonic chord path; Harmonica chord path enforces native blow/draw vocabulary', () => {
  const sr = 44100;
  const mem = createMemoryStorage();

  // Bass: empty candidateChords on every drill
  const bassSyl = loadSyllabus('syllabus_bass.json');
  const bassG7 = findDrill(bassSyl, 'drill-ch-g7');
  const bassSpec = contracts.normalizeDrillToTaskSpec('bass', bassG7);
  assert(['monophonic_note', 'melody_sequence'].includes(bassSpec.taskType), 'Bass must stay monophonic');
  assert.deepStrictEqual(bassSpec.candidateChords, []);

  // Harmonica monophonic drill: empty candidateChords, monophonic_note route
  const harmSyl = loadSyllabus('syllabus_harmonica.json');
  const harmMono = findDrill(harmSyl, 'drill-ch-d-a');
  const harmMonoSpec = contracts.normalizeDrillToTaskSpec('harmonica', harmMono);
  assert.strictEqual(harmMonoSpec.taskType, 'monophonic_note');
  assert.deepStrictEqual(harmMonoSpec.candidateChords, []);

  // Harmonica native blow/draw chord drill (C <-> G switch): supported with Harmonica-only vocabulary!
  const harmCG = findDrill(harmSyl, 'drill-tr-c-g');
  const harmCGSpec = contracts.normalizeDrillToTaskSpec('harmonica', harmCG);
  assert.strictEqual(harmCGSpec.taskType, 'chord_progression');
  assert.strictEqual(harmCGSpec.candidateCoverageComplete, true);
  assert(!harmCGSpec.candidateChords.includes('E7'), 'Harmonica vocabulary must NOT blindly union non-diatonic E7');
  assert(!harmCGSpec.candidateChords.includes('Cmaj7'), 'Harmonica vocabulary must NOT blindly union Cmaj7');

  // Harmonica chord drill containing unsupported E7 (drill-ch-g7): honestly flagged formative/unassessable!
  const harmG7 = findDrill(harmSyl, 'drill-ch-g7');
  const harmG7Spec = contracts.normalizeDrillToTaskSpec('harmonica', harmG7);
  assert(harmG7Spec.unsupportedChords.includes('E7'), 'Harmonica drill-ch-g7 must flag E7 as unsupported');
  assert.strictEqual(harmG7Spec.candidateCoverageComplete, false);
  assert.strictEqual(harmG7Spec.qualifiesForMastery, false);

  runtime.setIndependentModeRequested(true);
  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'harmonica', drillMeta: harmG7, attemptId: 'harm-g7-unsup' });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.G7, sr, 8192), sr, 0, { windowId: 'hg_0', frameTimeMs: 0, durationMs: 3000, rearticulationDetected: true });
  const hDone = runtime.finishPracticeAttempt({});
  assert.strictEqual(hDone.attempt.confidence, 'unassessable');
  assert.strictEqual(hDone.attempt.qualifiesAsIndependentDemo, false);
  runtime.setIndependentModeRequested(false);
});

// ---------------------------------------------------------------------------
// 8. Task/instrument/account/session isolation, M3.2.1.1 regressions & privacy (A25–A31)
// ---------------------------------------------------------------------------
test('M3212-08 (A25–A31): Switching drill/instrument/account never reuses candidates; M3.2.1.1 repetition/duration, signal-quality negatives, and zero raw audio hold', () => {
  const sr = 44100;
  const mem = createMemoryStorage();
  const userA = { id: 'acct_a_m3212' };
  const userB = { id: 'acct_b_m3212' };
  const ukeSyl = loadSyllabus('syllabus.json');
  const harmSyl = loadSyllabus('syllabus_harmonica.json');

  runtime.setIndependentModeRequested(true);

  // Start Ukulele drill-ch-g7 (21 candidates), cancel, then start Harmonica drill-tr-c-g (7 candidates) -> zero candidate reuse!
  const a1 = runtime.beginPracticeAttempt({ storage: mem, user: userA, instrumentId: 'ukulele', drillMeta: findDrill(ukeSyl, 'drill-ch-g7'), attemptId: 'iso-1' });
  assert.strictEqual(a1.taskSpec.candidateVocabulary.taskId, 'drill-ch-g7');
  assert(a1.taskSpec.candidateChords.includes('E7'));
  runtime.cancelOrInterruptAttempt('switch_instrument');

  const a2 = runtime.beginPracticeAttempt({ storage: mem, user: userB, instrumentId: 'harmonica', drillMeta: findDrill(harmSyl, 'drill-tr-c-g'), attemptId: 'iso-2' });
  assert.strictEqual(a2.taskSpec.candidateVocabulary.taskId, 'drill-tr-c-g');
  assert.strictEqual(a2.taskSpec.candidateVocabulary.instrumentId, 'harmonica');
  assert(!a2.taskSpec.candidateChords.includes('E7'), 'Previous Ukulele candidate list must NEVER leak into Harmonica');

  // Inject a stale window from another taskId -> aggregateWindowSummaries must ignore it (A25)
  a2.progressionWindowSummaries.push({
    windowId: 'stale_win',
    taskId: 'drill-ch-g7',
    instrumentId: 'ukulele',
    startMs: 0,
    endMs: 3000,
    durationMs: 3000,
    confidence: 'high',
    metrics: { detectedChord: 'E7', chordScore: 99 },
    isNewOnset: true,
    rearticulationDetected: true
  });
  const staleRes = runtime.finishPracticeAttempt({});
  assert.strictEqual(staleRes.attempt.qualifiesAsIndependentDemo, false, 'Stale window from another task must not award mastery');

  // M3.2.1.1 repeated-chord regression (C,C,F,G vs C,F,G) + clipping/silence negatives
  const ccfg = { id: 'drill-ccfg-reg', title: 'C-C-F-G', chords: ['C', 'C', 'F', 'G'], meter: '4/4', bpm: 80, strumCode: 'dn4' };
  runtime.beginPracticeAttempt({ storage: mem, user: userA, instrumentId: 'ukulele', drillMeta: ccfg, attemptId: 'reg-short' });
  ['C', 'F', 'G'].forEach((ch, idx) => {
    runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, idx * 3000, { windowId: `rs_${idx}`, frameTimeMs: idx * 3000, durationMs: 3000, rearticulationDetected: true });
  });
  assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, false, 'C,F,G must still fail C,C,F,G');

  runtime.beginPracticeAttempt({ storage: mem, user: userA, instrumentId: 'ukulele', drillMeta: ccfg, attemptId: 'reg-clip' });
  runtime.feedLivePcmFrame(genClippedPcm(8192), sr, 0, { windowId: 'rc_0', frameTimeMs: 0, durationMs: 3000, rearticulationDetected: true });
  assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, false, 'Clipped audio must fail mastery');

  // Verify zero raw PCM persisted & bounded summary only
  const dumped = JSON.stringify(mem._dump());
  assert(!dumped.includes('Float32Array') && !dumped.includes('"pcm"'), 'No raw audio may ever be persisted');
  assert.strictEqual(store.loadInstrumentAssessmentState({ storage: mem, user: userA, instrumentId: 'ukulele' }).attempts.length, 2);
  assert.strictEqual(store.loadInstrumentAssessmentState({ storage: mem, user: userB, instrumentId: 'ukulele' }).attempts.length, 0);
  assert.strictEqual(config.APP_META.releaseId, '7.5.5-m5');
  assert.strictEqual(config.APP_META.milestone, 'M5');

  runtime.setIndependentModeRequested(false);
});

console.log(`\nALL ${passed}/${passed} M3.2.1.2 LIVE CHORD CLASSIFICATION & PROGRESSION INTEGRATION TESTS PASSED!`);
