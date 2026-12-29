/**
 * QCoach Studio — M3.2.1.1 Chord Progression Duration & Repetition Integrity Test Suite
 *
 * Covers acceptance requirements C03–C27 and all 12 required test scenarios from
 * M3_2_1_1_DEVELOPER_BRIEF.md §5 via direct unit tests, synthetic audio simulations,
 * and real-path integration tests against actual six-instrument packs/syllabus*.json records.
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const contracts = require(path.join(ROOT, 'src/core/assessment-contracts.js'));
const audio = require(path.join(ROOT, 'src/core/assessment-audio.js'));
const engine = require(path.join(ROOT, 'src/core/assessment-engine.js'));
const runtime = require(path.join(ROOT, 'src/core/assessment-runtime.js'));
require('./_helpers/register_w1_1_traceability_fixture.js').registerAuthoritativeWave1Fixtures(globalThis);
const store = require(path.join(ROOT, 'src/core/assessment-store.js'));
const config = require(path.join(ROOT, 'src/core/config.js'));

const CHORD_FREQS = {
  C: [261.63, 329.63, 392.00, 523.25],
  F: [349.23, 440.00, 523.25, 698.46],
  G: [392.00, 493.88, 587.33, 783.99],
  G7: [392.00, 493.88, 587.33, 698.46],
  Am: [220.00, 261.63, 329.63, 440.00],
  Dm: [293.66, 349.23, 440.00, 587.33],
  Em: [329.63, 392.00, 493.88, 659.25],
  D: [293.66, 369.99, 440.00, 587.33],
  A: [220.00, 277.18, 329.63, 440.00],
  E7: [329.63, 415.30, 493.88, 587.33]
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

function genNoisePcm(len, amp = 0.25) {
  const buf = new Float32Array(len);
  let seed = 1337;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    buf[i] = ((seed / 2147483647) * 2 - 1) * amp;
  }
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

console.log('=== QCoach Studio M3.2.1.1 Chord Progression Duration & Repetition Integrity Tests ===');

// ---------------------------------------------------------------------------
// 1. Expected-task contract & provenance (C03, C04, C05, C06, C20)
// ---------------------------------------------------------------------------
test('T01 (C03/C04/C06): Expected progression preserves adjacent duplicates and derives bar/timing provenance from real syllabus metadata', () => {
  const ukeSyl = loadSyllabus('syllabus.json');
  const dmDrill = findDrill(ukeSyl, 'drill-ch-dm');
  assert(dmDrill, 'Real drill-ch-dm must exist in packs/syllabus.json');
  assert.deepStrictEqual(dmDrill.chords, ['Dm', 'Dm', 'Em', 'Em', 'Dm', 'Dm', 'Em', 'Em']);

  const spec = contracts.normalizeDrillToTaskSpec('ukulele', dmDrill);
  assert.strictEqual(spec.taskType, 'chord_progression');
  assert.deepStrictEqual(spec.expectedProgression, ['Dm', 'Dm', 'Em', 'Em', 'Dm', 'Dm', 'Em', 'Em']);
  assert(spec.expectedProgressionTarget, 'expectedProgressionTarget must be populated');
  assert.strictEqual(spec.expectedProgressionTarget.totalOccurrences, 8);
  assert.strictEqual(spec.expectedProgressionTarget.hasAdjacentRepeats, true);
  assert.strictEqual(spec.expectedProgressionTarget.durationEnforced, true);
  assert.strictEqual(spec.expectedProgressionTarget.durationMetadataAvailable, true);
  assert.strictEqual(spec.expectedProgressionTarget.bpm, 70);
  assert.strictEqual(spec.expectedProgressionTarget.meter, '4/4');
  assert.strictEqual(spec.expectedProgressionTarget.beatsPerSegment, 4);

  const expectedBarMs = Math.round(4 * (60000 / 70)); // 3429ms
  spec.expectedProgressionTarget.occurrences.forEach((occ, idx) => {
    assert.strictEqual(occ.occurrenceIndex, idx);
    assert.strictEqual(occ.barIndex, idx);
    assert.strictEqual(occ.segmentId, `bar_${idx + 1}`);
    assert.strictEqual(occ.chord, dmDrill.chords[idx]);
    assert.strictEqual(occ.expectedDurationMs, expectedBarMs);
    assert.strictEqual(occ.isRepeatedFromPrevious, idx % 2 === 1);
  });

  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.meter, 'drill_metadata');
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.bpm, 'drill_metadata');
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.barStructure, 'drill_metadata');
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.segmentDuration, 'derived_from_drill_metadata');
  assert.strictEqual(spec.expectedProgressionTarget.tolerances.calibrationStatus, 'provisional_heuristic');
  assert.strictEqual(spec.qualifiesForMastery, true);

  // Also verify 3/4 waltz and 6/8 dadra real syllabus drills
  const waltzDrill = findDrill(ukeSyl, 'drill-st-waltz');
  const waltzSpec = contracts.normalizeDrillToTaskSpec('ukulele', waltzDrill);
  assert.strictEqual(waltzSpec.expectedProgressionTarget.meter, '3/4');
  assert.strictEqual(waltzSpec.expectedProgressionTarget.beatsPerSegment, 3);
  assert.strictEqual(waltzSpec.expectedProgressionTarget.occurrences[0].expectedDurationMs, Math.round(3 * (60000 / waltzDrill.bpm)));

  const dadraDrill = findDrill(ukeSyl, 'drill-st-dadra');
  const dadraSpec = contracts.normalizeDrillToTaskSpec('ukulele', dadraDrill);
  assert.strictEqual(dadraSpec.expectedProgressionTarget.meter, '6/8');
  assert.strictEqual(dadraSpec.expectedProgressionTarget.beatsPerSegment, 6);
  assert.strictEqual(dadraSpec.expectedProgressionTarget.subdivision, 1);
});

test('T02 (C05/C20): Target without authoritative meter/tempo/duration metadata invents NO timing target and yields formative/unassessable', () => {
  const noMetaDrill = {
    id: 'drill-no-timing',
    title: 'Play 2 bars of C then F then G',
    chords: ['C', 'C', 'F', 'G']
    // No bpm, no meter, no bars, no expectedSegmentDurationMs
  };
  const spec = contracts.normalizeDrillToTaskSpec('ukulele', noMetaDrill);
  assert.strictEqual(spec.taskType, 'chord_progression');
  assert.deepStrictEqual(spec.expectedProgression, ['C', 'C', 'F', 'G']);
  assert.strictEqual(spec.bpm, null, 'Must not invent BPM');
  assert.strictEqual(spec.meter, null, 'Must not invent 4/4 meter');
  assert.strictEqual(spec.expectedProgressionTarget.durationEnforced, true);
  assert.strictEqual(spec.expectedProgressionTarget.durationMetadataAvailable, false);
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.meter, 'unavailable');
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.bpm, 'unavailable');
  assert.strictEqual(spec.expectedProgressionTarget.timingProvenance.segmentDuration, 'unavailable');
  assert.strictEqual(spec.expectedProgressionTarget.occurrences[0].expectedDurationMs, null);
  assert.strictEqual(spec.qualifiesForMastery, false);

  // Even with clean observed chord events, evaluator MUST return formative/unassessable (never Independent mastery)
  const obs = [
    { windowId: 'w1', detectedChord: 'C', chordScore: 98, confidence: 'high', startMs: 0, endMs: 3000, rearticulationDetected: true },
    { windowId: 'w2', detectedChord: 'C', chordScore: 98, confidence: 'high', startMs: 3000, endMs: 6000, rearticulationDetected: true },
    { windowId: 'w3', detectedChord: 'F', chordScore: 98, confidence: 'high', startMs: 6000, endMs: 9000, rearticulationDetected: true },
    { windowId: 'w4', detectedChord: 'G', chordScore: 98, confidence: 'high', startMs: 9000, endMs: 12000, rearticulationDetected: true }
  ];
  const res = audio.assessChordProgression('ukulele', spec.expectedProgressionTarget, obs);
  assert.strictEqual(res.passed, false);
  assert.strictEqual(res.confidence, 'unassessable');
  assert.strictEqual(res.evidenceClass, 'unassessable');
  assert.strictEqual(res.musicalOutcome, 'unassessable');
  assert.strictEqual(res.reason, 'missing_authoritative_duration_metadata');
  assert.strictEqual(res.score, null);
});

// ---------------------------------------------------------------------------
// 2. Direct unit tests for C,C,F,G repeated-chord & duration scenarios
// ---------------------------------------------------------------------------
test('T03 (C03/C11/C12): Expected C,C,F,G vs observed C,F,G CANNOT pass Independent mastery', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  });
  assert.strictEqual(target.totalOccurrences, 4);
  assert.strictEqual(target.occurrences[0].expectedDurationMs, 3000);

  const shortenedObs = [
    { windowId: 's1', detectedChord: 'C', chordScore: 96, confidence: 'high', startMs: 0, endMs: 3000, rearticulationDetected: true },
    { windowId: 's2', detectedChord: 'F', chordScore: 96, confidence: 'high', startMs: 3000, endMs: 6000, rearticulationDetected: true },
    { windowId: 's3', detectedChord: 'G', chordScore: 96, confidence: 'high', startMs: 6000, endMs: 9000, rearticulationDetected: true }
  ];
  const res = audio.assessChordProgression('ukulele', target, shortenedObs);
  assert.strictEqual(res.passed, false, 'Observed C,F,G must NOT pass C,C,F,G');
  assert.strictEqual(res.metrics.totalExpected, 4);
  assert.strictEqual(res.reason, 'missing_repeated_occurrence');
});

test('T04 (C03/C07/C08/C11): Expected C,C,F,G with distinct re-articulated segments & intra-bar strums PASSES', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  }); // 3000ms per bar, 750ms per beat

  // Simulate realistic 4-beat strumming inside Bar 1 C and Bar 2 C (intra-bar strums MUST NOT split into 8 bars!)
  const fullObs = [
    // Bar 1: C (beats 1..4 at 0, 750, 1500, 2250ms)
    { windowId: 'b1_1', detectedChord: 'C', chordScore: 94, confidence: 'high', startMs: 0, endMs: 750, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b1_2', detectedChord: 'C', chordScore: 93, confidence: 'high', startMs: 750, endMs: 1500, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b1_3', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 1500, endMs: 2250, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b1_4', detectedChord: 'C', chordScore: 94, confidence: 'high', startMs: 2250, endMs: 3000, isNewOnset: true, rearticulationDetected: true },
    // Bar 2: C (re-articulated at 3000ms, beats 1..4)
    { windowId: 'b2_1', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 3000, endMs: 3750, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b2_2', detectedChord: 'C', chordScore: 92, confidence: 'high', startMs: 3750, endMs: 4500, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b2_3', detectedChord: 'C', chordScore: 94, confidence: 'high', startMs: 4500, endMs: 5250, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'b2_4', detectedChord: 'C', chordScore: 93, confidence: 'high', startMs: 5250, endMs: 6000, isNewOnset: true, rearticulationDetected: true },
    // Bar 3: F (6000..9000ms)
    { windowId: 'b3_1', detectedChord: 'F', chordScore: 91, confidence: 'high', startMs: 6000, endMs: 9000, isNewOnset: true, rearticulationDetected: true },
    // Bar 4: G (9000..12000ms)
    { windowId: 'b4_1', detectedChord: 'G', chordScore: 92, confidence: 'high', startMs: 9000, endMs: 12000, isNewOnset: true, rearticulationDetected: true }
  ];
  const res = audio.assessChordProgression('ukulele', target, fullObs);
  assert.strictEqual(res.passed, true, 'Distinct re-articulated C,C,F,G with valid timing must pass');
  assert.strictEqual(res.metrics.matchedCount, 4);
  assert.strictEqual(res.metrics.totalExpected, 4);
  assert.strictEqual(res.metrics.observedSegments, 4);
  assert.strictEqual(res.metrics.durationAccuracy, 100);
  assert.strictEqual(res.metrics.extraEvents, 0);
});

test('T05 (C09/C15/C19): One sustained C segment covering 2 bars OR missing re-articulation evidence yields formative/unassessable (never passes)', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  });

  // Case A: Single sustained C (0..6000ms) with continuous frames and NO re-articulation boundary
  const sustainedObs = [
    { windowId: 'u1', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 0, endMs: 1500, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'u2', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 1500, endMs: 3000, isNewOnset: false, rearticulationDetected: false },
    { windowId: 'u3', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 3000, endMs: 4500, isNewOnset: false, rearticulationDetected: false },
    { windowId: 'u4', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 4500, endMs: 6000, isNewOnset: false, rearticulationDetected: false },
    { windowId: 'u5', detectedChord: 'F', chordScore: 100, confidence: 'high', startMs: 6000, endMs: 9000, isNewOnset: true, rearticulationDetected: true },
    { windowId: 'u6', detectedChord: 'G', chordScore: 100, confidence: 'high', startMs: 9000, endMs: 12000, isNewOnset: true, rearticulationDetected: true }
  ];
  const resSustained = audio.assessChordProgression('guitar', target, sustainedObs);
  assert.strictEqual(resSustained.passed, false);
  assert.strictEqual(resSustained.confidence, 'unassessable');
  assert.strictEqual(resSustained.evidenceClass, 'unassessable');
  assert.strictEqual(resSustained.musicalOutcome, 'unassessable');
  assert.strictEqual(resSustained.reason, 'missing_rearticulation_evidence');
  assert.strictEqual(resSustained.score, null, 'High chord score (100) must NOT override missing re-articulation evidence');

  // Case B: Missing timing timestamps altogether on duration-enforced progression -> formative/unassessable
  const noTimingObs = [
    { windowId: 'nt1', detectedChord: 'C', chordScore: 100, confidence: 'high', isNewSegment: true },
    { windowId: 'nt2', detectedChord: 'C', chordScore: 100, confidence: 'high', isNewSegment: true },
    { windowId: 'nt3', detectedChord: 'F', chordScore: 100, confidence: 'high', isNewSegment: true },
    { windowId: 'nt4', detectedChord: 'G', chordScore: 100, confidence: 'high', isNewSegment: true }
  ];
  const resNoTiming = audio.assessChordProgression('guitar', target, noTimingObs);
  assert.strictEqual(resNoTiming.passed, false);
  assert.strictEqual(resNoTiming.confidence, 'unassessable');
  assert.strictEqual(resNoTiming.evidenceClass, 'unassessable');
  assert.strictEqual(resNoTiming.reason, 'missing_timing_evidence');
});

test('T06 (C14/C19): Correct chord labels with shortened segment duration CANNOT pass duration-dependent mastery', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  }); // expected 3000ms per bar; min tolerance 0.65 -> 1950ms

  // Played at 1000ms per bar (33% of expected) with 100% chord scores
  const shortObs = [
    { windowId: 'sh1', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 0, endMs: 1000, explicitBarBoundary: true, rearticulationDetected: true },
    { windowId: 'sh2', detectedChord: 'C', chordScore: 100, confidence: 'high', startMs: 1000, endMs: 2000, explicitBarBoundary: true, rearticulationDetected: true },
    { windowId: 'sh3', detectedChord: 'F', chordScore: 100, confidence: 'high', startMs: 2000, endMs: 3000, rearticulationDetected: true },
    { windowId: 'sh4', detectedChord: 'G', chordScore: 100, confidence: 'high', startMs: 3000, endMs: 4000, rearticulationDetected: true }
  ];
  const res = audio.assessChordProgression('piano', target, shortObs);
  assert.strictEqual(res.passed, false, 'Shortened duration must fail Independent mastery even with 100% chord score');
  assert.strictEqual(res.reason, 'shortened_segment_duration');
  assert.strictEqual(res.metrics.shortenedSegments, 4);
});

test('T07 (C10): Duplicate analyser frames with identical windowId are deduplicated and never double-counted', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  });
  const dupObs = [
    { windowId: 'dup_1', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 0, endMs: 3000, explicitBarBoundary: true, rearticulationDetected: true },
    // Same windowId repeated — MUST be ignored, NOT counted as 2nd C bar!
    { windowId: 'dup_1', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 3000, endMs: 6000, explicitBarBoundary: true, rearticulationDetected: true },
    { windowId: 'dup_2', detectedChord: 'F', chordScore: 95, confidence: 'high', startMs: 3000, endMs: 6000, rearticulationDetected: true },
    { windowId: 'dup_3', detectedChord: 'G', chordScore: 95, confidence: 'high', startMs: 6000, endMs: 9000, rearticulationDetected: true }
  ];
  const res = audio.assessChordProgression('ukulele', target, dupObs);
  assert.strictEqual(res.passed, false);
  assert.strictEqual(res.metrics.duplicateWindowsIgnored, 1);
  assert.strictEqual(res.metrics.observedSegments, 3);
});

test('T08 (C16/C17): Extra/unmatched events, wrong order, omitted occurrence, ambiguous, silence, clipping all FAIL mastery', () => {
  const target = contracts.buildExpectedProgressionTarget({
    chords: ['C', 'C', 'F', 'G'],
    meter: '4/4',
    bpm: 80,
    strumCode: 'dn4'
  });

  // Extra chord inserted in middle (C, C, Am, F, G) -> MUST FAIL (never silently ignored)
  const extraMid = [
    { windowId: 'e1', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 0, endMs: 3000, rearticulationDetected: true },
    { windowId: 'e2', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 3000, endMs: 6000, rearticulationDetected: true },
    { windowId: 'e3', detectedChord: 'Am', chordScore: 95, confidence: 'high', startMs: 6000, endMs: 9000, rearticulationDetected: true },
    { windowId: 'e4', detectedChord: 'F', chordScore: 95, confidence: 'high', startMs: 9000, endMs: 12000, rearticulationDetected: true },
    { windowId: 'e5', detectedChord: 'G', chordScore: 95, confidence: 'high', startMs: 12000, endMs: 15000, rearticulationDetected: true }
  ];
  const resExtra = audio.assessChordProgression('ukulele', target, extraMid);
  assert.strictEqual(resExtra.passed, false);
  assert.strictEqual(resExtra.reason, 'extra_or_unmatched_events');
  assert.strictEqual(resExtra.metrics.extraEvents, 1);

  // Wrong order (C, F, C, G) -> MUST FAIL
  const wrongOrder = [
    { windowId: 'w1', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 0, endMs: 3000, rearticulationDetected: true },
    { windowId: 'w2', detectedChord: 'F', chordScore: 95, confidence: 'high', startMs: 3000, endMs: 6000, rearticulationDetected: true },
    { windowId: 'w3', detectedChord: 'C', chordScore: 95, confidence: 'high', startMs: 6000, endMs: 9000, rearticulationDetected: true },
    { windowId: 'w4', detectedChord: 'G', chordScore: 95, confidence: 'high', startMs: 9000, endMs: 12000, rearticulationDetected: true }
  ];
  assert.strictEqual(audio.assessChordProgression('ukulele', target, wrongOrder).passed, false);

  // Ambiguous chord events -> inconclusive_signal, passed=false
  const ambigRes = audio.assessChordProgression('ukulele', target, [
    { windowId: 'a1', detectedChord: 'C', confidence: 'medium', ambiguous: true, startMs: 0, endMs: 3000 }
  ]);
  assert.strictEqual(ambigRes.passed, false);
  assert.strictEqual(ambigRes.confidence, 'low');

  // Clipping -> inconclusive_signal, passed=false
  const clipRes = audio.assessChordProgression('ukulele', target, [
    { windowId: 'cl1', detectedChord: 'C', confidence: 'low', clipping: true, signalReasons: ['clipping'], startMs: 0, endMs: 3000 }
  ]);
  assert.strictEqual(clipRes.passed, false);
  assert.strictEqual(clipRes.reason, 'clipping_detected');

  // Silence / empty -> unassessable, passed=false
  const silRes = audio.assessChordProgression('ukulele', target, []);
  assert.strictEqual(silRes.passed, false);
  assert.strictEqual(silRes.confidence, 'unassessable');
});

// ---------------------------------------------------------------------------
// 3. Real-path integration tests across real syllabus drills & all 6 instruments
// ---------------------------------------------------------------------------
test('T09 (C04/C13/C24/C25): Real drill-ch-dm (Dm,Dm,Em,Em,Dm,Dm,Em,Em) across Ukulele, Guitar, Piano, Harmonium via full runtime path', () => {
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
    const dmDrill = findDrill(syl, 'drill-ch-dm');
    assert(dmDrill, `${inst} must have drill-ch-dm`);
    const barMs = Math.round(4 * (60000 / dmDrill.bpm)); // 3429ms at 70 BPM

    // A. Compressed Dm,Em,Dm,Em (4 bars instead of 8) -> CANNOT PASS!
    runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: dmDrill, attemptId: `dm-comp-${inst}` });
    ['Dm', 'Em', 'Dm', 'Em'].forEach((ch, idx) => {
      const t = idx * barMs;
      runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, t, {
        windowId: `${inst}_comp_${idx}`,
        frameTimeMs: t,
        durationMs: barMs,
        rearticulationDetected: true
      });
    });
    const compDone = runtime.finishPracticeAttempt({});
    assert.strictEqual(compDone.attempt.qualifiesAsIndependentDemo, false, `${inst} compressed Dm,Em,Dm,Em MUST NOT qualify`);
    assert.strictEqual(compDone.attempt.rawAudioRetained, false);
    assert.strictEqual(compDone.attempt.rawAudioUploaded, false);

    // B. Full 8-bar Dm,Dm,Em,Em,Dm,Dm,Em,Em with distinct re-articulation and valid bar durations -> PASSES!
    runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: dmDrill, attemptId: `dm-full-${inst}` });
    dmDrill.chords.forEach((ch, idx) => {
      const t = idx * barMs;
      runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, t, {
        windowId: `${inst}_full_${idx}`,
        frameTimeMs: t,
        durationMs: barMs,
        rearticulationDetected: true
      });
    });
    const fullDone = runtime.finishPracticeAttempt({});
    assert.strictEqual(fullDone.attempt.qualifiesAsIndependentDemo, true, `${inst} full 8-bar drill-ch-dm MUST qualify`);
    assert.strictEqual(fullDone.attempt.evidenceClass, 'audio_independent');
    assert.strictEqual(fullDone.attempt.metrics.matchedCount, 8);
    assert.strictEqual(fullDone.attempt.metrics.totalExpected, 8);
    assert.strictEqual(fullDone.attempt.metrics.durationAccuracy, 100);
    assert.strictEqual(fullDone.attempt.rawAudioRetained, false);
    assert.strictEqual(fullDone.attempt.rawAudioUploaded, false);

    // C. Clipped and noise PCM on real drill -> NEVER qualifies
    runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: dmDrill, attemptId: `dm-clip-${inst}` });
    runtime.feedLivePcmFrame(genClippedPcm(8192), sr, 0, { windowId: `${inst}_clip_0`, frameTimeMs: 0, durationMs: barMs });
    assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, false);

    runtime.beginPracticeAttempt({ storage: mem, instrumentId: inst, drillMeta: dmDrill, attemptId: `dm-noise-${inst}` });
    runtime.feedLivePcmFrame(genNoisePcm(8192), sr, 0, { windowId: `${inst}_noise_0`, frameTimeMs: 0, durationMs: barMs });
    assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, false);
  });

  runtime.setIndependentModeRequested(false);
});

test('T10 (C21/C22/C23/C24): Non-repeated progressions, one-chord tasks, Bass exclusion, and Harmonica real drills', () => {
  const sr = 44100;
  const mem = createMemoryStorage();

  // 1. Non-repeated real syllabus progression with valid bar durations passes, shortened fails
  const ukeSyl = loadSyllabus('syllabus.json');
  const nonRepDrill = Object.values(ukeSyl.drillLibrary).flat().find((d) =>
    Array.isArray(d.chords) && d.chords.length >= 4 &&
    new Set(d.chords).size >= 3 &&
    !d.chords.some((ch, i) => i > 0 && ch === d.chords[i - 1]) &&
    d.chords.every((ch) => CHORD_FREQS[ch])
  );
  assert(nonRepDrill, 'Should find a real non-repeated multi-chord drill in syllabus.json');
  const barMs = Math.round((nonRepDrill.splitBar ? 2 : 4) * (60000 / nonRepDrill.bpm));

  runtime.setIndependentModeRequested(true);
  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'ukulele', drillMeta: nonRepDrill, attemptId: 'nonrep-ok' });
  nonRepDrill.chords.forEach((ch, idx) => {
    runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, idx * barMs, {
      windowId: `nr_ok_${idx}`, frameTimeMs: idx * barMs, durationMs: barMs, rearticulationDetected: true
    });
  });
  assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, true, 'Valid non-repeated real drill must pass');

  // Same real drill played too briefly (400ms per bar) -> fails duration tolerance
  runtime.beginPracticeAttempt({ storage: mem, instrumentId: 'ukulele', drillMeta: nonRepDrill, attemptId: 'nonrep-short' });
  nonRepDrill.chords.forEach((ch, idx) => {
    runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS[ch], sr, 8192), sr, idx * 400, {
      windowId: `nr_sh_${idx}`, frameTimeMs: idx * 400, durationMs: 400, rearticulationDetected: true
    });
  });
  assert.strictEqual(runtime.finishPracticeAttempt({}).attempt.qualifiesAsIndependentDemo, false, 'Shortened real non-repeated drill must fail');

  // 2. One-chord drill retains single-chord behavior (C22)
  const oneChord = findDrill(ukeSyl, 'drill-ch-c');
  const oneSpec = contracts.normalizeDrillToTaskSpec('ukulele', oneChord);
  assert.strictEqual(oneSpec.taskType, 'chord_and_rhythm');
  assert.strictEqual(oneSpec.expectedProgression, null);

  // 3. Bass remains excluded from generic polyphonic chord progression assessment (C23)
  const bassSyl = loadSyllabus('syllabus_bass.json');
  const bassDm = findDrill(bassSyl, 'drill-ch-dm');
  const bassSpec = contracts.normalizeDrillToTaskSpec('bass', bassDm);
  assert(['monophonic_note', 'melody_sequence'].includes(bassSpec.taskType), 'Bass must stay monophonic');
  assert.strictEqual(bassSpec.expectedProgression, null);
  const bassEval = audio.assessChordProgression('bass', ['C', 'C', 'F', 'G'], [
    { windowId: 'b1', detectedChord: 'C', confidence: 'high', startMs: 0, endMs: 3000 }
  ]);
  assert.strictEqual(bassEval.passed, false);
  assert.strictEqual(bassEval.reason, 'bass_not_polyphonic_chord_instrument');

  // 4. Harmonica real multi-chord blow-chord drill vs single-note drill (C24)
  const harmSyl = loadSyllabus('syllabus_harmonica.json');
  const harmSingle = findDrill(harmSyl, 'drill-ch-dm');
  const harmSingleSpec = contracts.normalizeDrillToTaskSpec('harmonica', harmSingle);
  assert(['monophonic_note', 'melody_sequence'].includes(harmSingleSpec.taskType), 'Harmonica single-note drill must stay monophonic');
  const harmChordSpec = contracts.normalizeDrillToTaskSpec('harmonica', {
    id: 'harm-blow-prog', title: 'Blow Chord Progression (+4+5+6)', chords: ['C', 'C', 'G', 'C'], meter: '4/4', bpm: 80, strumCode: 'dn4'
  });
  assert.strictEqual(harmChordSpec.taskType, 'chord_progression');
  assert.strictEqual(harmChordSpec.expectedProgressionTarget.totalOccurrences, 4);

  runtime.setIndependentModeRequested(false);
});

test('T11 (C18/C25/C26/C27): Distinct score/confidence/evidence/mastery, account/instrument/session isolation, no raw audio persistence, non-blocking Guided Path, and index.html wiring', () => {
  const sr = 44100;
  const mem = createMemoryStorage();
  const ukeSyl = loadSyllabus('syllabus.json');
  const dmDrill = findDrill(ukeSyl, 'drill-ch-dm');
  const barMs = Math.round(4 * (60000 / dmDrill.bpm));

  runtime.setIndependentModeRequested(true);

  // Account A runs sustained un-rearticulated C,C,F,G -> unassessable, does NOT block Guided Path, does NOT leak to Account B
  const userA = { id: 'acct_a_m3211' };
  const userB = { id: 'acct_b_m3211' };
  const repDrill = { id: 'drill-ccfg', title: 'C-C-F-G', chords: ['C', 'C', 'F', 'G'], meter: '4/4', bpm: 80, strumCode: 'dn4' };

  runtime.beginPracticeAttempt({ storage: mem, user: userA, instrumentId: 'ukulele', drillMeta: repDrill, attemptId: 'acctA-sust' });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.C, sr, 8192), sr, 0, { windowId: 'a_1', frameTimeMs: 0, durationMs: 3000, rearticulationDetected: true });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.C, sr, 8192), sr, null, { windowId: 'a_2', frameTimeMs: 3000, durationMs: 3000, rearticulationDetected: false });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.F, sr, 8192), sr, 6000, { windowId: 'a_3', frameTimeMs: 6000, durationMs: 3000, rearticulationDetected: true });
  runtime.feedLivePcmFrame(genChordPcm(CHORD_FREQS.G, sr, 8192), sr, 9000, { windowId: 'a_4', frameTimeMs: 9000, durationMs: 3000, rearticulationDetected: true });
  const doneA = runtime.finishPracticeAttempt({});

  assert.strictEqual(doneA.attempt.confidence, 'unassessable');
  assert.strictEqual(doneA.attempt.evidenceClass, 'unassessable');
  assert.strictEqual(doneA.attempt.musicalOutcome, 'unassessable');
  assert.strictEqual(doneA.attempt.qualifiesAsIndependentDemo, false);
  assert.strictEqual(engine.isGuidedPathBlockedByMastery(), false);

  // Verify Account B has zero leakage and raw PCM is nowhere in storage
  const stA = store.loadInstrumentAssessmentState({ storage: mem, user: userA, instrumentId: 'ukulele' });
  const stB = store.loadInstrumentAssessmentState({ storage: mem, user: userB, instrumentId: 'ukulele' });
  assert.strictEqual(stA.attempts.length, 1);
  assert.strictEqual(stB.attempts.length, 0);

  const dumped = JSON.stringify(mem._dump());
  assert(!dumped.includes('Float32Array'), 'No raw PCM typed array may ever be serialized');
  assert(!dumped.includes('"pcm"'), 'No raw PCM field may ever be persisted');

  // Verify index.html passes windowId & rearticulationDetected to feedLivePcmFrame and config version is 7.3.2.1-m3.2.1.1
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert(html.includes('rearticulationDetected: Boolean(isStrumOnset)'), 'index.html must pass rearticulationDetected to assessmentRuntime.feedLivePcmFrame');
  assert(html.includes('windowId: `live_${Math.round(nowMs)}`'), 'index.html must pass windowId for frame deduplication');
  assert.strictEqual(config.APP_META.releaseId, '7.5.5-m5');
  assert.strictEqual(config.APP_META.milestone, 'M5');

  runtime.setIndependentModeRequested(false);
});

console.log(`\nALL ${passed}/${passed} M3.2.1.1 PROGRESSION DURATION & REPETITION INTEGRITY TESTS PASSED!`);
