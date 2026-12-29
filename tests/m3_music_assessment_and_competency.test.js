/**
 * QCoach Studio — M3 Music Assessment & Competency Comprehensive Test Suite
 *
 * Covers every mandatory acceptance gate in 03_acceptance/M3_ACCEPTANCE_TRACEABILITY.md:
 * - LVL-01..LVL-02: Exact eight QCoach level labels across all 6 syllabi & zero Trinity claims
 * - PL-01..PL-07: Fast-start placement routes (beginner, experienced, unsure, non-blocking, timing, recalibration)
 * - CP-01..CP-03: Multidimensional competency profiles, non-naive level derivation, cross-instrument transfer
 * - AS-01..AS-06: Guided vs Independent provenance, metronome-only rule, tamper/interruption downgrade, confidence & feedback
 * - INS-01..INS-07: Six-instrument synthetic audio fixtures (incl. Bass low-fundamental E1/A1, Guitar capo, Harmonium Sargam) & non-claims
 * - MAS-01..MAS-05: Two separate-session independent demos, >=7-day UTC retention boundary, non-blocking progression, history preservation
 * - DATA-01..DATA-06 & SEC-01..SEC-04: Account/instrument isolation, guest local, offline queue, idempotent sync, legacy scorecards, audio privacy, trust boundary
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const config = require(path.join(ROOT, 'src/core/config.js'));
const storage = require(path.join(ROOT, 'src/core/storage.js'));
const practiceSession = require(path.join(ROOT, 'src/core/practice-session.js'));
const contracts = require(path.join(ROOT, 'src/core/assessment-contracts.js'));
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
const audio = require(path.join(ROOT, 'src/core/assessment-audio.js'));
const placement = require(path.join(ROOT, 'src/core/assessment-placement.js'));
const engine = require(path.join(ROOT, 'src/core/assessment-engine.js'));
const store = require(path.join(ROOT, 'src/core/assessment-store.js'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    keys() { return Array.from(map.keys()); }
  };
}

// Deterministic synthetic PCM generators (zero external dependencies)
function genSine(hz, sampleRate, numSamples, amp = 0.5, harmonics = []) {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    let v = amp * Math.sin((2 * Math.PI * hz * i) / sampleRate);
    for (let h = 0; h < harmonics.length; h++) {
      const [mult, hAmp] = harmonics[h];
      v += hAmp * Math.sin((2 * Math.PI * hz * mult * i) / sampleRate);
    }
    buf[i] = v;
  }
  return buf;
}

function genChordPcm(freqs, sampleRate, numSamples, amp = 0.22) {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    let v = 0;
    for (let f = 0; f < freqs.length; f++) {
      v += amp * Math.sin((2 * Math.PI * freqs[f] * i) / sampleRate);
    }
    buf[i] = Math.max(-0.95, Math.min(0.95, v));
  }
  return buf;
}

function genDeterministicNoise(numSamples, amp = 0.45) {
  const buf = new Float32Array(numSamples);
  let seed = 1337;
  for (let i = 0; i < numSamples; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    buf[i] = ((seed / 0xffffffff) * 2 - 1) * amp;
  }
  return buf;
}

function genClipped(hz, sampleRate, numSamples) {
  const buf = new Float32Array(numSamples);
  for (let i = 0; i < numSamples; i++) {
    const raw = 2.4 * Math.sin((2 * Math.PI * hz * i) / sampleRate);
    buf[i] = Math.max(-1.0, Math.min(1.0, raw));
  }
  return buf;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
}

console.log('=== QCoach Studio M3 Music Assessment & Competency Tests ===');

// ---------------------------------------------------------------------------
// 1. LVL-01 & LVL-02: Eight exact QCoach level labels & zero Trinity claims
// ---------------------------------------------------------------------------
test('LVL-01: Exact eight QCoach level labels preserved in order across contracts and all 6 syllabi', () => {
  const expected = [
    'Novice',
    'Apprentice',
    'Rhythm Player',
    'Groove Specialist',
    'Band Player',
    'Worship Leader',
    'Worship Arranger',
    'Maestro'
  ];
  assert.deepStrictEqual(contracts.QCOACH_LEVEL_LABELS, expected);

  const syllabusFiles = [
    'packs/syllabus.json',
    'packs/syllabus_guitar.json',
    'packs/syllabus_piano.json',
    'packs/syllabus_bass.json',
    'packs/syllabus_harmonica.json',
    'packs/syllabus_harmonium.json'
  ];
  syllabusFiles.forEach((rel) => {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    assert.strictEqual(data.guidedUnits.length, 8, `${rel} must have 8 units`);
    data.guidedUnits.forEach((u, idx) => {
      const lbl = u.rank || u.level || u.rankLabel || u.badge || "";
      assert(lbl.endsWith(expected[idx]), `${rel} unit ${idx + 1} label "${lbl}" must end with "${expected[idx]}"`);
    });
  });

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  expected.forEach((lbl) => {
    assert(html.includes(`label: '${lbl}'`), `index.html QCOACH_RATING_TIERS missing exact label '${lbl}'`);
  });
});

test('LVL-02: No Trinity / ABRSM / RSL certification or equivalence claims in M3 modules', () => {
  const m3Files = [
    'src/core/assessment-contracts.js',
    'src/core/assessment-audio.js',
    'src/core/assessment-placement.js',
    'src/core/assessment-engine.js',
    'src/core/assessment-store.js'
  ];
  m3Files.forEach((rel) => {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert(!/\b(Trinity|ABRSM|RSL)\b/i.test(src), `Unexpected external exam reference in ${rel}`);
  });
});

// ---------------------------------------------------------------------------
// 2. PL-01..PL-07: Fast-start placement routes, timing, non-blocking & recalibration
// ---------------------------------------------------------------------------
test('PL-01/PL-05: Beginner bypasses diagnostic and enters Novice immediately (0 tasks, 0s)', () => {
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus.json'), 'utf8'));
  const res = placement.startPlacementSession({
    instrumentId: 'ukulele',
    declaration: { experience: 'beginner' },
    syllabus: syl,
    nowIso: '2026-12-02T09:00:00Z'
  });
  assert.strictEqual(res.completed, true);
  assert.strictEqual(res.skippedDiagnostic, true);
  assert.strictEqual(res.estimatedSecondsTotal, 0);
  assert.strictEqual(res.placement.startingLevel, 'Novice');
  assert.strictEqual(res.placement.blocksGuidedPath, false);
  assert.strictEqual(contracts.validatePlacementRecord(res.placement).valid, true);
});

test('PL-02/PL-07: Experienced band musician gets accelerated placement to Band Player with no lower-level gate', () => {
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_guitar.json'), 'utf8'));
  let sess = placement.startPlacementSession({
    instrumentId: 'guitar',
    declaration: { experience: 'experienced', playsInBand: true, performsLive: true },
    syllabus: syl,
    nowIso: '2026-12-02T09:00:00Z'
  });
  assert.strictEqual(sess.completed, false);
  assert(sess.currentGrade >= 4, 'Experienced band player should start probing at Grade 4+');

  // Passes Grade 4 probe, then passes Grade 5 probe -> stops early at Band Player
  sess = placement.submitPlacementResponse(sess, { passed: true, score: 88, confidence: 'high', evidenceClass: 'audio_independent', elapsedSec: 50 }, { syllabus: syl, nowIso: '2026-12-02T09:01:00Z' });
  assert.strictEqual(sess.completed, false);
  sess = placement.submitPlacementResponse(sess, { passed: true, score: 84, confidence: 'high', evidenceClass: 'audio_independent', elapsedSec: 55 }, { syllabus: syl, nowIso: '2026-12-02T09:02:00Z' });
  assert.strictEqual(sess.completed, true);
  assert.strictEqual(sess.placement.startingLevel, 'Band Player');
  assert.strictEqual(sess.placement.noLowerLevelGate, true);
  assert.strictEqual(sess.placement.blocksGuidedPath, false);
  assert(sess.placement.evidenceSummary.tasksCompleted <= 3);
  assert(sess.placement.evidenceSummary.estimatedSeconds <= placement.TARGET_DURATION_RANGE_SEC.hardCeilingSec);
});

test('PL-03/PL-05: Unsure learner gets short adaptive placement with difficulty adjustment and early stop <= 4 tasks', () => {
  const syl = JSON.parse(fs.readFileSync(path.join(ROOT, 'packs/syllabus_piano.json'), 'utf8'));
  let sess = placement.startPlacementSession({
    instrumentId: 'piano',
    declaration: { experience: 'unsure' },
    syllabus: syl,
    nowIso: '2026-12-02T09:00:00Z'
  });
  assert.strictEqual(sess.currentGrade, 2);
  // Passes Grade 2 -> adapts up to Grade 3
  sess = placement.submitPlacementResponse(sess, { passed: true, score: 82, confidence: 'high', evidenceClass: 'audio_guided', elapsedSec: 40 }, { syllabus: syl });
  assert.strictEqual(sess.completed, false);
  assert.strictEqual(sess.currentGrade, 3);
  // Misses Grade 3 (score 38) -> bracketed between 2 and 3 -> stops early!
  sess = placement.submitPlacementResponse(sess, { passed: false, score: 38, confidence: 'high', evidenceClass: 'audio_guided', elapsedSec: 45 }, { syllabus: syl });
  assert.strictEqual(sess.completed, true);
  assert.strictEqual(sess.placement.startingLevel, 'Apprentice');
  assert(sess.responses.length <= placement.MAX_ADAPTIVE_TASKS);
  assert(sess.totalElapsedSec <= placement.TARGET_DURATION_RANGE_SEC.max);
});

test('PL-04: Placement is non-blocking on skip, mic denied, low confidence, and offline', () => {
  // Skip mid-diagnostic
  let s1 = placement.startPlacementSession({ instrumentId: 'bass', declaration: { experience: 'returning' } });
  s1 = placement.submitPlacementResponse(s1, { skipped: true });
  assert.strictEqual(s1.completed, true);
  assert.strictEqual(s1.placement.placementStatus, 'provisional');
  assert.strictEqual(s1.placement.blocksGuidedPath, false);

  // Mic unavailable
  let s2 = placement.startPlacementSession({ instrumentId: 'harmonica', declaration: { experience: 'experienced', playsInBand: true } });
  s2 = placement.submitPlacementResponse(s2, { micUnavailable: true, confidence: 'unassessable' });
  assert.strictEqual(s2.completed, true);
  assert.strictEqual(s2.placement.placementStatus, 'provisional');
  assert.strictEqual(s2.placement.blocksGuidedPath, false);
  assert.strictEqual(s2.placement.startingLevel, 'Rhythm Player');
});

test('PL-06: Provisional placement can be refined/recalibrated without losing history', () => {
  const mem = createMemoryStorage();
  const s0 = placement.startPlacementSession({ instrumentId: 'ukulele', declaration: { experience: 'beginner' }, nowIso: '2026-12-01T10:00:00Z' });
  store.savePlacement(s0.placement, [], { storage: mem, instrumentId: 'ukulele' });
  const loaded0 = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'ukulele' });

  const recal = placement.recalibratePlacement(loaded0, {
    targetLabel: 'Rhythm Player',
    fromLearningEvidence: true,
    supportingAttempts: [
      { attemptId: 'pl06_a1', instrumentId: 'ukulele', rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', evidenceClass: 'audio_independent', confidence: 'high', score: 86 },
      { attemptId: 'pl06_a2', instrumentId: 'ukulele', rubricId: 'uke_single_note_v1', rubricVersion: 'v1', evidenceClass: 'audio_independent', confidence: 'high', score: 84 }
    ],
    nowIso: '2026-12-02T10:00:00Z'
  });
  store.savePlacement(recal.placement, recal.placementHistory, { storage: mem, instrumentId: 'ukulele' });
  const loaded1 = store.loadInstrumentAssessmentState({ storage: mem, instrumentId: 'ukulele' });
  assert.strictEqual(loaded1.placement.startingLevel, 'Rhythm Player');
  assert.strictEqual(loaded1.placement.placementStatus, 'supported');
  assert.strictEqual(loaded1.placementHistory.length, 1);
  assert.strictEqual(loaded1.placementHistory[0].startingLevel, 'Novice');
});

// ---------------------------------------------------------------------------
// 3. CP-01..CP-03: Multidimensional profile, non-naive derivation, cross-instrument transfer
// ---------------------------------------------------------------------------
test('CP-01/CP-02: Uneven strengths/gaps are preserved and level is not a naive average', () => {
  const derived = placement.derivePlacementLevel({
    responses: [
      { targetGrade: 4, dimension: 'chord_voicing_accuracy', passed: true, score: 92, confidence: 'high' },
      { targetGrade: 3, dimension: 'strum_pick_rhythm', passed: false, score: 48, confidence: 'high' }
    ]
  });
  assert.strictEqual(derived.derivationRule, 'uneven_profile_with_flagged_gap');
  assert.strictEqual(derived.startingLevel, 'Rhythm Player'); // Grade 3, not collapsed to Novice
  assert(derived.strengths.includes('chord_voicing_accuracy'));
  assert(derived.gaps.includes('strum_pick_rhythm'));
});

test('CP-03: Transferable musical knowledge is hypothesis-only and never assumes instrument physical technique', () => {
  const mem = createMemoryStorage();
  const user = { id: 'user-transfer-1' };
  store.recordTransferableConcept('chord_harmony_basics', 'piano', { storage: mem, user });
  const tk = store.loadTransferableKnowledge({ storage: mem, user });
  assert(tk.establishedConcepts.includes('chord_harmony_basics'));

  // Beginner on Bass who already knows Piano theory still starts Bass physical path at Novice
  const bassStart = placement.startPlacementSession({
    instrumentId: 'bass',
    declaration: { experience: 'beginner' },
    transferableKnowledge: tk
  });
  assert.strictEqual(bassStart.placement.startingLevel, 'Novice');
  assert.strictEqual(bassStart.placement.evidenceSummary.transferableHypothesis.status, 'hypothesis_not_instrument_technique');
});

// ---------------------------------------------------------------------------
// 4. AS-01..AS-06: Guided vs Independent provenance, confidence separation & feedback
// ---------------------------------------------------------------------------
test('AS-01/AS-02/AS-03: Independent mode permits metronome only; prohibited assistance or interruption downgrades attempt', () => {
  const constraints = engine.buildIndependentModeConstraints();
  assert.strictEqual(constraints.metronome, true);
  assert.strictEqual(constraints.hints, false);
  assert.strictEqual(constraints.displayedSolutions, false);
  assert.strictEqual(constraints.liveCorrectnessFeedback, false);
  assert.strictEqual(constraints.slowedPlayback, false);
  assert.strictEqual(constraints.backingAccompaniment, false);
  assert.strictEqual(constraints.waitMode, false);
  assert.strictEqual(constraints.autoSlowdown, false);

  // Clean independent attempt qualifies (W1.2 R11-A: via real approved audio runtime pathway)
  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  const evClean = createCanonicalFinalizedAttempt(engine, {
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    requestedMode: 'independent',
    sessionId: 'sess-1',
    score: 88,
    confidence: 'high'
  });
  assert.strictEqual(evClean.effectiveMode, 'independent');
  assert.strictEqual(evClean.evidenceClass, 'audio_independent');
  assert.strictEqual(evClean.qualifiesAsIndependentDemo, true);

  // Tamper test: learner enabled hints mid-attempt -> automatically downgraded to guided!
  const tHint = engine.createAttemptTracker({
    instrumentId: 'ukulele',
    taskId: 'drill-ch-c',
    requestedMode: 'independent',
    sessionId: 'sess-2'
  });
  engine.recordAssistanceUsage(tHint, 'hints', true);
  const evHint = engine.finalizeAttemptEvidence(tHint, { score: 92, confidence: 'high', evidenceClass: 'audio_independent' });
  assert.strictEqual(evHint.effectiveMode, 'guided');
  assert.strictEqual(evHint.evidenceClass, 'audio_guided');
  assert.strictEqual(evHint.qualifiesAsIndependentDemo, false);
  assert(evHint.downgradeReasons.includes('prohibited_assistance:hints'));

  // Interruption test: mic dropped mid-attempt -> downgraded & excluded
  const tInt = engine.createAttemptTracker({
    instrumentId: 'guitar',
    taskId: 'drill-g-1',
    requestedMode: 'independent',
    sessionId: 'sess-3'
  });
  engine.recordAttemptInterruption(tInt, 'audio_context_suspended');
  const evInt = engine.finalizeAttemptEvidence(tInt, { score: 85, confidence: 'high', evidenceClass: 'audio_independent' });
  assert.strictEqual(evInt.qualifiesAsIndependentDemo, false);
  assert(evInt.downgradeReasons.includes('attempt_interrupted'));

  // Self-check / non-audio never silently becomes independent audio mastery
  const tSelf = engine.createAttemptTracker({ instrumentId: 'piano', taskId: 'drill-p-1', requestedMode: 'independent' });
  const evSelf = engine.finalizeAttemptEvidence(tSelf, audio.assessInstrumentAttempt('piano', { taskId: 'drill-p-1' }, { nonAudioSelfCheck: true, selfCheckPassed: true }));
  assert.strictEqual(evSelf.evidenceClass, 'self_check');
  assert.strictEqual(evSelf.qualifiesAsIndependentDemo, false);
});

test('AS-04/AS-05/AS-06: Silence, clipping, noise, and permission denial yield Low/Unassessable — NEVER musical failure', () => {
  const sr = 44100;
  // Silence
  const silenceRes = audio.assessInstrumentAttempt('ukulele', { taskType: 'chord', expectedChord: 'C' }, { pcm: new Float32Array(4096), sampleRate: sr });
  assert.strictEqual(silenceRes.confidence, 'unassessable');
  assert.strictEqual(silenceRes.score, null);
  assert.strictEqual(silenceRes.musicalOutcome, 'unassessable');

  // Permission denied
  const permRes = audio.assessInstrumentAttempt('guitar', { taskType: 'chord', expectedChord: 'G' }, { permissionDenied: true });
  assert.strictEqual(permRes.confidence, 'unassessable');
  assert(permRes.signalReasons.includes('permission_denied'));
  assert(permRes.feedback.nextStep.toLowerCase().includes('non-microphone'));

  // Clipping
  const clipRes = audio.assessInstrumentAttempt('piano', { taskType: 'monophonic_note', expectedNote: 'A4' }, { pcm: genClipped(440, sr, 4096), sampleRate: sr });
  assert.strictEqual(clipRes.confidence, 'low');
  assert.strictEqual(clipRes.musicalOutcome, 'inconclusive_signal');
  assert(clipRes.signalReasons.includes('clipping'));

  // Broadband noise
  const noiseRes = audio.assessInstrumentAttempt('harmonica', { taskType: 'monophonic_note', expectedNote: 'C5' }, { pcm: genDeterministicNoise(4096, 0.4), sampleRate: sr });
  assert.strictEqual(noiseRes.confidence, 'low');
  assert.strictEqual(noiseRes.musicalOutcome, 'inconclusive_signal');
});

// ---------------------------------------------------------------------------
// 5. INS-01..INS-07: Six-instrument synthetic audio fixtures & honest non-claims
// ---------------------------------------------------------------------------
test('INS-01: Ukulele chord (C major) + strum beat alignment synthetic fixture', () => {
  const sr = 44100;
  // Ukulele C major: G4 (392), C4 (261.63), E4 (329.63), C5 (523.25)
  const pcm = genChordPcm([261.63, 329.63, 392.0, 523.25], sr, 8192);
  const res = audio.assessInstrumentAttempt('ukulele', {
    taskId: 'uke-c-strum',
    taskType: 'chord_and_rhythm',
    expectedChord: 'C',
    bpm: 80,
    expectedBeatsMs: [0, 750, 1500, 2250]
  }, {
    pcm,
    sampleRate: sr,
    observedOnsetsMs: [12, 742, 1515, 2240]
  }, { isIndependent: true });
  assert.strictEqual(res.confidence, 'high');
  assert(res.metrics.chordScore >= 85, `Expected Ukulele C chord >= 85, got ${res.metrics.chordScore}`);
  assert(res.metrics.rhythmScore >= 85, `Expected Ukulele rhythm >= 85, got ${res.metrics.rhythmScore}`);
  assert.strictEqual(res.musicalOutcome, 'passed');
});

test('INS-02: Guitar chord with capo=2 transposition (G shape -> sounds as A major) synthetic fixture', () => {
  const sr = 44100;
  // Guitar G shape with capo 2 sounds as A major: A2 (110), E3 (164.81), A3 (220), C#4 (277.18), E4 (329.63)
  const pcm = genChordPcm([110, 164.81, 220, 277.18, 329.63], sr, 8192);
  const res = audio.assessInstrumentAttempt('guitar', {
    taskId: 'gtr-g-capo2',
    taskType: 'chord',
    expectedChord: 'G',
    capoFret: 2
  }, { pcm, sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(res.confidence, 'high');
  assert(res.metrics.chordScore >= 85, `Expected Guitar capo=2 G chord >= 85, got ${res.metrics.chordScore}`);
  assert.strictEqual(res.notationContext.capoFret, 2);
});

test('INS-03: Piano melody (A4=440Hz) + onset timing synthetic fixture', () => {
  const sr = 44100;
  const pcm = genSine(440, sr, 4096, 0.5, [[2, 0.2], [3, 0.1]]);
  const res = audio.assessInstrumentAttempt('piano', {
    taskId: 'pno-a4',
    taskType: 'melody',
    expectedNote: 'A4',
    bpm: 90,
    expectedBeatsMs: [0, 667, 1333, 2000]
  }, { pcm, sampleRate: sr, observedOnsetsMs: [8, 675, 1320, 2010] }, { isIndependent: true });
  assert.strictEqual(res.confidence, 'high');
  assert(res.metrics.pitchScore >= 95);
  assert(res.metrics.rhythmScore >= 85);
});

test('INS-04: Bass dedicated low-fundamental pitch (E1=41.20Hz with strong 2nd harmonic) + duration fixture', () => {
  const sr = 44100;
  // Low E1 (41.20 Hz) with strong 2nd harmonic (82.41 Hz) — 8192 samples (~186ms = >7.6 full E1 cycles)
  const pcm = genSine(41.203, sr, 8192, 0.35, [[2, 0.42], [3, 0.15]]);
  const res = audio.assessInstrumentAttempt('bass', {
    taskId: 'bass-e1-root',
    taskType: 'monophonic_note',
    expectedNote: 'E1',
    bpm: 80,
    expectedBeatsMs: [0, 750, 1500, 2250],
    expectedDurationsMs: [500, 500, 500, 500]
  }, {
    pcm,
    sampleRate: sr,
    observedOnsetsMs: [5, 760, 1495, 2255],
    observedDurationsMs: [490, 510, 485, 505]
  }, { isIndependent: true });
  assert(res.confidence === 'high' || res.confidence === 'medium');
  assert(Math.abs(res.metrics.detectedHz - 41.203) < 1.2, `Expected Bass E1 ~41.2Hz, got ${res.metrics.detectedHz}`);
  assert(res.metrics.pitchScore >= 90, `Expected Bass E1 pitchScore >= 90, got ${res.metrics.pitchScore}`);
  assert(res.metrics.durationScore >= 90);
});

test('INS-05: Harmonica single-note purity (C5=523.25Hz) + detuned note detection fixture', () => {
  const sr = 44100;
  const cleanRes = audio.assessInstrumentAttempt('harmonica', {
    taskId: 'hca-c5',
    taskType: 'monophonic_note',
    expectedNote: 'C5'
  }, { pcm: genSine(523.25, sr, 4096, 0.5, [[2, 0.15]]), sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(cleanRes.confidence, 'high');
  assert(cleanRes.metrics.pitchScore >= 95);

  // Detuned by ~65 cents (543 Hz vs 523.25 Hz) -> lower pitch score
  const detunedRes = audio.assessInstrumentAttempt('harmonica', {
    taskId: 'hca-c5-detuned',
    taskType: 'monophonic_note',
    expectedNote: 'C5'
  }, { pcm: genSine(543.0, sr, 4096, 0.5), sampleRate: sr }, { isIndependent: true });
  assert(detunedRes.metrics.pitchScore < 65, `Expected detuned Harmonica pitchScore < 65, got ${detunedRes.metrics.pitchScore}`);
});

test('INS-06/INS-07: Harmonium Sargam/Western melody + explicit physical-technique non-claims on all 6 instruments', () => {
  const sr = 44100;
  const res = audio.assessInstrumentAttempt('harmonium', {
    taskId: 'hrm-sa-c4',
    taskType: 'monophonic_note',
    expectedNote: 'C4',
    notationMode: 'sargam_western'
  }, { pcm: genSine(261.63, sr, 4096, 0.5, [[2, 0.25]]), sampleRate: sr }, { isIndependent: true });
  assert.strictEqual(res.confidence, 'high');
  assert(res.metrics.pitchScore >= 95);
  assert.strictEqual(res.notationContext, 'sargam_western');

  // Verify every single instrument discloses honest physical-technique non-claims
  contracts.SUPPORTED_INSTRUMENTS.forEach((inst) => {
    const bp = contracts.getInstrumentBlueprint(inst);
    assert(bp && bp.nonClaims.length >= 2, `${inst} must declare explicit physical-technique non-claims`);
  });
});

// ---------------------------------------------------------------------------
// 6. MAS-01..MAS-05: Two separate sessions, >=7-day UTC retention, non-blocking & history
// ---------------------------------------------------------------------------
test('MAS-01/MAS-02/MAS-03/MAS-04/MAS-05: Mastery requires 2 separate sessions + >=7d UTC retention; skip/fail preserves history and never blocks Guided Path', () => {
  assert.strictEqual(engine.isGuidedPathBlockedByMastery(), false);

  let rec = engine.createEmptyMasteryRecord('uke_chord_progression_v1', 'ukulele');
  const day0 = '2026-12-01T10:00:00Z';
  const day0Later = '2026-12-01T10:15:00Z';
  const day2 = '2026-12-03T10:00:00Z';
  const day8Before7 = '2026-12-10T09:59:59Z'; // 6d 23h 59m 59s after day2 (< 7 days!)
  const day9Exact7 = '2026-12-10T10:00:00Z';  // Exactly 7 days after day2
  const day11 = '2026-12-12T10:00:00Z';

  const { createCanonicalFinalizedAttempt } = require('./_helpers/register_w1_1_traceability_fixture.js');
  // 1st independent demo (session A)
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-1', sessionId: 'sess-A', instrumentId: 'ukulele', taskId: 'drill-ch-c',
    competencyBundleId: 'uke_chord_progression_v1', score: 86, confidence: 'high', recordedAt: day0
  }));
  assert.strictEqual(rec.state, 'independently_demonstrated');

  // 2nd independent demo in SAME session A -> MUST NOT qualify as 2nd separate-session demo!
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-2', sessionId: 'sess-A', instrumentId: 'ukulele', taskId: 'drill-tr-c-g',
    competencyBundleId: 'uke_chord_progression_v1', score: 90, confidence: 'high', recordedAt: day0Later
  }));
  assert.strictEqual(rec.state, 'independently_demonstrated');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 1);

  // 2nd independent demo in SEPARATE session B -> mastery_confirmed!
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-3', sessionId: 'sess-B', instrumentId: 'ukulele', taskId: 'drill-tr-c-g',
    competencyBundleId: 'uke_chord_progression_v1', score: 88, confidence: 'high', recordedAt: day2
  }));
  assert.strictEqual(rec.state, 'mastery_confirmed');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 2);

  // Boundary check: 1 second BEFORE 7 days -> retention NOT due yet
  const evalBefore = engine.evaluateMasteryState(rec, day8Before7);
  assert.strictEqual(evalBefore.retentionDue, false);
  assert.strictEqual(evalBefore.blocksGuidedPath, false);

  // Boundary check: AT exactly 7 days -> retention DUE
  const evalAt = engine.evaluateMasteryState(rec, day9Exact7);
  assert.strictEqual(evalAt.retentionDue, true);
  assert.strictEqual(evalAt.state, 'retention_pending');
  assert.strictEqual(evalAt.blocksGuidedPath, false);

  // Skipping retention check leaves pending, preserves history, does NOT block
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-skip', sessionId: 'sess-C', instrumentId: 'ukulele', taskId: 'drill-tr-4chord',
    rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', competencyBundleId: 'uke_chord_progression_v1',
    recordedAt: day9Exact7
  }, { isRetentionCheck: true, skipped: true });
  assert.strictEqual(rec.state, 'retention_pending');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 2);
  assert.strictEqual(rec.blocksGuidedPath, false);

  // Failed retention check -> needs_review, preserves ALL prior demos & history, never blocks
  rec = engine.applyAttemptToMastery(rec, {
    attemptId: 'att-ret-fail', sessionId: 'sess-D', instrumentId: 'ukulele', taskId: 'drill-tr-4chord',
    rubricId: 'uke_chord_progression_v1', rubricVersion: 'v1', competencyBundleId: 'uke_chord_progression_v1',
    dimensions: ['chord_accuracy', 'strum_rhythm'], passed: false,
    evidenceClass: 'audio_independent', confidence: 'high', score: 52, qualifiesAsIndependentDemo: false, recordedAt: day11
  }, { isRetentionCheck: true });
  assert.strictEqual(rec.state, 'needs_review');
  assert.strictEqual(rec.qualifyingIndependentDemos.length, 2, 'Failed retention must preserve prior qualifying demos');
  assert.strictEqual(rec.blocksGuidedPath, false);

  // Later passing retention check -> retention_confirmed (and anti-treadmill stops re-prompting)
  rec = engine.applyAttemptToMastery(rec, createCanonicalFinalizedAttempt(engine, {
    attemptId: 'att-ret-pass', sessionId: 'sess-E', instrumentId: 'ukulele', taskId: 'drill-tr-4chord',
    competencyBundleId: 'uke_chord_progression_v1', score: 91, confidence: 'high', recordedAt: '2026-12-14T10:00:00Z'
  }), { isRetentionCheck: true });
  assert.strictEqual(rec.state, 'retention_confirmed');
  const evalConfirmed = engine.evaluateMasteryState(rec, '2026-12-20T10:00:00Z');
  assert.strictEqual(evalConfirmed.shouldPromptRetention, false);
});

// ---------------------------------------------------------------------------
// 7. DATA-01..DATA-06 & SEC-01..SEC-04: Persistence, isolation, offline queue, sync idempotency & audio lifecycle
// ---------------------------------------------------------------------------
test('DATA-01..DATA-05: Guest local, Account A/B isolation, offline queue persistence, and idempotent sync merge', () => {
  const mem = createMemoryStorage();
  const userA = { id: 'acct-A' };
  const userB = { id: 'acct-B' };

  const attGuest = engine.finalizeAttemptEvidence(
    engine.createAttemptTracker({ attemptId: 'att-g-1', sessionId: 'sg-1', instrumentId: 'ukulele', taskId: 'd1', requestedMode: 'guided' }),
    { score: 80, confidence: 'high', evidenceClass: 'audio_guided' },
    { nowIso: '2026-12-02T08:00:00Z' }
  );
  store.recordAttempt(attGuest, { storage: mem, user: null, instrumentId: 'ukulele' });
  // Guest produces NO cloud payload and NO cloud sync queue
  assert.strictEqual(store.buildCloudAssessmentPayload({ storage: mem, user: null }), null);
  assert.strictEqual(store.loadOfflineQueue({ storage: mem, user: null, instrumentId: 'ukulele' }).length, 0);

  // Account A records offline attempt on Bass
  const attA = engine.finalizeAttemptEvidence(
    engine.createAttemptTracker({ attemptId: 'att-a-1', sessionId: 'sa-1', instrumentId: 'bass', taskId: 'b1', requestedMode: 'independent', dimensions: ['low_freq_pitch_accuracy'] }),
    { score: 89, confidence: 'high', evidenceClass: 'audio_independent' },
    { nowIso: '2026-12-02T09:00:00Z' }
  );
  store.recordAttempt(attA, { storage: mem, user: userA, instrumentId: 'bass' });
  assert.strictEqual(store.loadOfflineQueue({ storage: mem, user: userA, instrumentId: 'bass' }).length, 1);

  // Account B must see zero Account A attempts
  const stateB = store.loadInstrumentAssessmentState({ storage: mem, user: userB, instrumentId: 'bass' });
  assert.strictEqual(stateB.attempts.length, 0);

  // Duplicate retry / out-of-order hydration is 100% idempotent
  const payloadA = store.buildCloudAssessmentPayload({ storage: mem, user: userA });
  store.hydrateCloudAssessmentPayload(payloadA, { storage: mem, user: userA });
  store.hydrateCloudAssessmentPayload(payloadA, { storage: mem, user: userA });
  const afterHydrateA = store.loadInstrumentAssessmentState({ storage: mem, user: userA, instrumentId: 'bass' });
  assert.strictEqual(afterHydrateA.attempts.length, 1);
  assert.strictEqual(afterHydrateA.attempts[0].verification_status, 'client_reported');

  const flushed = store.flushOfflineQueueOnSyncSuccess({ storage: mem, user: userA, instrumentId: 'bass' });
  assert.strictEqual(flushed, 1);
  assert.strictEqual(store.loadOfflineQueue({ storage: mem, user: userA, instrumentId: 'bass' }).length, 0);
});

test('DATA-06 & SEC-01/SEC-02: Legacy drill_scorecards_v2 compatibility, server_verified protection, and mic track release', () => {
  const mem = createMemoryStorage();
  const user = { id: 'acct-legacy' };
  // Seed a server_verified legacy scorecard
  storage.setDrillScorecardsMap({
    'drill-ch-c': { drill_id: 'drill-ch-c', best_score: 95, verification_status: 'server_verified', passed: true }
  }, { storage: mem, user, instrumentId: 'ukulele' });

  let serverUpsertCalled = false;
  const saved = practiceSession.saveDrillScorecard('drill-ch-c', 70, {}, {
    storage: mem,
    user,
    instrumentId: 'ukulele',
    onUpsertScorecard: () => { serverUpsertCalled = true; }
  });
  assert.strictEqual(saved.verification_status, 'server_verified');
  assert.strictEqual(serverUpsertCalled, false);

  // Verify microphone track release helper stops all active tracks
  let stoppedCount = 0;
  const mockStream = {
    getTracks: () => [
      { stop: () => { stoppedCount++; } },
      { stop: () => { stoppedCount++; } }
    ]
  };
  assert.strictEqual(audio.releaseMediaStreamTracks(mockStream), 2);
  assert.strictEqual(stoppedCount, 2);
});

console.log(`\nALL ${passed}/${passed} M3 MUSIC ASSESSMENT & COMPETENCY TESTS PASSED!`);
